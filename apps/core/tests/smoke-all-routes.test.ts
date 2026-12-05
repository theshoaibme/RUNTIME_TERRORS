import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { computeSliMetricsNative, isRustEngineLoaded } from '../src/adapters/slo/rust-slo-bridge';
import type { PlatformPolicyConfig, SloSystemConfig } from '../src/domain/types/services';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';
import { createHttpApp } from '../src/infrastructure/http/server';

async function buildTestApp(strictLiveMode = false) {
  const sloConfigPath = resolve(import.meta.dir, '../../../config/slo.config.json');
  const platformConfigPath = resolve(import.meta.dir, '../../../config/platform.config.json');
  const sloConfig = JSON.parse(readFileSync(sloConfigPath, 'utf8')) as SloSystemConfig;
  const platformConfig = JSON.parse(readFileSync(platformConfigPath, 'utf8')) as PlatformPolicyConfig;
  const baseCfg = loadAppConfig();
  const container = createContainer(
    {
      ...baseCfg.env,
      port: 0,
      instanceId: 'smoke-test',
      databasePath: ':memory:',
      databaseUrl: undefined,
      sloConfigPath,
      platformConfigPath,
      fixturesDir: resolve(import.meta.dir, '../../../fixtures'),
      remediationExecutionMode: 'sync',
      strictLiveMode,
      adapters: {
        metrics: strictLiveMode ? 'live-otel' : 'fixture',
        remediation: 'simulated',
        reasoning: 'rules',
      },
    },
    sloConfig,
    platformConfig
  );
  await container.store.init?.();
  return { container, app: createHttpApp(container) };
}

describe('Production 44-route smoke, strict live mode, RBAC & Rust FFI', () => {
  test('Rust native FFI engine is loaded and computes SLI accurately', () => {
    expect(isRustEngineLoaded()).toBe(true);
    const res = computeSliMetricsNative({
      totalRaw: 1000,
      rawFailed: 50,
      canaryTotal: 100,
      canaryFailed: 20,
      rateLimited: 10,
      retries: 10,
      objective: 0.999,
    });
    expect(res.engine).toBe('rust-ffi');
    expect(res.userVisibleSli).toBeGreaterThan(0.98);
    expect(res.internalErrorRate).toBe(0.05);
    expect(res.singleWindowBurnRate5m).toBeGreaterThan(1);
  });

  test('Strict live mode returns 0 dummy incidents and supports custom POST /emulate', async () => {
    const { app } = await buildTestApp(true);

    const cfgRes = await app.request('/config/platform');
    expect(cfgRes.status).toBe(200);
    const cfgJson = (await cfgRes.json()) as { strictLiveMode: boolean };
    expect(cfgJson.strictLiveMode).toBe(true);

    const incRes = await app.request('/incidents');
    expect(incRes.status).toBe(200);
    const incJson = (await incRes.json()) as { incidents: unknown[] };
    expect(incJson.incidents.length).toBe(0);

    const revRes = await app.request('/revisions');
    expect(revRes.status).toBe(200);
    const revJson = (await revRes.json()) as { revisions: unknown[] };
    expect(revJson.revisions.length).toBe(0);

    const emulate = () =>
      app.request('/emulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: 'edge-gateway',
          errorRatePct: 12,
          latencyP99Ms: 850,
          changeObject: 'edge-gateway',
          changeField: 'spec.replicas',
        }),
      });
    const emuRes = await emulate();
    expect(emuRes.status).toBe(201);
    const emuJson = (await emuRes.json()) as { incidents: Array<{ id: string; scenarioId: string }> };
    expect(emuJson.incidents.length).toBe(1);
    expect(emuJson.incidents[0].scenarioId.startsWith('CUSTOM-')).toBe(true);

    const incAfter = await app.request('/incidents');
    const incAfterJson = (await incAfter.json()) as { incidents: unknown[] };
    expect(incAfterJson.incidents.length).toBe(1);

    // No telemetry stack runs in tests: the first live query trips both metrics paths and 14C read-only mode.
    for (let i = 0; i < 2; i++) {
      const obsRes = await app.request('/observations');
      expect(obsRes.status).toBe(200);
      const obsJson = (await obsRes.json()) as { requestsCount: number; logs: unknown[] };
      expect(obsJson.requestsCount).toBe(0);
      expect(obsJson.logs.length).toBe(0);
    }
    const blocked = await emulate();
    expect(blocked.status).toBe(503);
    expect(((await blocked.json()) as { error: string }).error).toBe('READ_ONLY_MODE');
  });

  test('All core HTTP routes respond cleanly with expected status codes', async () => {
    const { app } = await buildTestApp(false);

    // Replay Scenario A first so incident-scoped routes have a target
    const replayRes = await app.request('/scenarios/A/replay', { method: 'POST' });
    expect(replayRes.status).toBe(200);

    const getRoutes: Array<[string, number]> = [
      ['/openapi.json', 200],
      ['/docs', 200],
      ['/healthz', 200],
      ['/readyz', 200],
      ['/metrics', 200],
      ['/config/platform', 200],
      ['/services', 200],
      ['/slo', 200],
      ['/slo/counters', 200],
      ['/slo/export', 200],
      ['/observations', 200],
      ['/incidents', 200],
      ['/incidents/INC-A', 200],
      ['/incidents/INC-A/pir', 200],
      ['/incidents/INC-A/agent/trajectory', 200],
      ['/revisions', 200],
      ['/history/INC-A', 200],
      ['/scenarios', 200],
      ['/alerts', 200],
      ['/notifications', 200],
      ['/logs', 200],
      ['/workers/status', 200],
      ['/config/llm', 200],
      ['/config/github', 200],
      ['/adapter-switch', 200],
      ['/calibration', 200],
    ];

    for (const [path, expected] of getRoutes) {
      const res = await app.request(path);
      expect(res.status).toBe(expected);
    }

    // RBAC on POST /admin/reset
    const forbiddenReset = await app.request('/admin/reset', {
      method: 'POST',
      headers: { 'X-Actor-Role': 'engineering-manager' },
    });
    expect(forbiddenReset.status).toBe(403);

    const allowedReset = await app.request('/admin/reset', {
      method: 'POST',
      headers: { 'X-Actor-Role': 'platform-engineer' },
    });
    expect(allowedReset.status).toBe(200);

    // LLM base URL allows host.docker.internal and rejects remote http
    const dockerOllamaRes = await app.request('/config/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl: 'http://host.docker.internal:11434/v1', enabled: false }),
    });
    expect(dockerOllamaRes.status).toBe(200);

    const badLlmRes = await app.request('/config/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl: 'http://evil.example.com/v1', enabled: false }),
    });
    expect(badLlmRes.status).toBe(400);
  });
});
