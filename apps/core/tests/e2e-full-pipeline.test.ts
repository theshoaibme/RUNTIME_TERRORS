import { afterAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  aggregateRequestsNative,
  evalCounterSeriesNative,
  isRustEngineLoaded,
} from '../src/adapters/slo/rust-slo-bridge';
import { evaluateCounterSeriesWithRollover } from '../src/domain/slo/sli-calculator';
import type { PlatformPolicyConfig, SloSystemConfig } from '../src/domain/types/services';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';
import { createHttpApp } from '../src/infrastructure/http/server';

describe('End-to-End Production Pipeline & Rust FFI 100% Parity', () => {
  test('Rust evalCounterSeriesNative matches TypeScript evaluateCounterSeriesWithRollover with resets and scrape gaps', () => {
    expect(isRustEngineLoaded()).toBe(true);
    const baseMs = Date.parse('2026-12-05T00:00:00Z');
    const points = [
      { timestamp: new Date(baseMs).toISOString(), value: 100 },
      { timestamp: new Date(baseMs + 60_000).toISOString(), value: 250 },
      { timestamp: new Date(baseMs + 120_000).toISOString(), value: 40 }, // counter reset
      { timestamp: new Date(baseMs + 250_000).toISOString(), value: 190 }, // scrape gap (> 65s)
      { timestamp: new Date(baseMs + 310_000).toISOString(), value: 300 },
    ];

    const tsEval = evaluateCounterSeriesWithRollover(points, 4320);
    const tsArr = new Float64Array(points.map((p) => Date.parse(p.timestamp)));
    const valArr = new Float64Array(points.map((p) => p.value));
    const rustEval = evalCounterSeriesNative(tsArr, valArr, 4320);

    expect(rustEval.engine).toBe('rust-ffi');
    expect(rustEval.totalDelta).toBe(tsEval.totalDelta);
    expect(rustEval.resetsDetected).toBe(tsEval.resetsDetected);
    expect(rustEval.scrapeGapsDetected).toBe(tsEval.scrapeGapsDetected);

    const flags = new Uint8Array([0, 1, 2, 3, 4, 8, 0, 1, 0, 0]);
    const batch = aggregateRequestsNative(flags, 0.999);
    expect(batch.engine).toBe('rust-ffi');
    expect(batch.counts[0]).toBe(10); // total
    expect(batch.counts[1]).toBe(3); // failed (bits: 1, 3, 1)
    expect(batch.counts[2]).toBe(2); // canary (bits: 2, 3)
    expect(batch.counts[3]).toBe(1); // canary_failed (bit: 3)
    expect(batch.counts[4]).toBe(1); // ratelimit (bit: 4)
    expect(batch.counts[5]).toBe(1); // retry (bit: 8)
  });

  test('Full E2E strict-live lifecycle: Emulate -> Agent -> Approve -> Execute -> Worker -> Verify -> Close -> PIR -> Logs', async () => {
    // Strict live mode needs a reachable metrics path; otherwise 14C correctly turns the platform read-only.
    const prometheus = Bun.serve({
      port: 0,
      fetch: (req) => {
        const url = new URL(req.url);
        if (url.pathname.includes('/loki/')) {
          return Response.json({ status: 'success', data: { resultType: 'streams', result: [] } });
        }
        if (url.pathname.includes('/api/search') || url.pathname.includes('/api/traces')) {
          return Response.json({ traces: [], batches: [] });
        }
        return Response.json({
          status: 'success',
          data: {
            resultType: 'vector',
            result: [{ metric: { __name__: 'edge_requests_total', service: 'edge-gateway' }, value: [Date.now() / 1000, '1000'] }],
          },
        });
      },
    });
    afterAll(() => prometheus.stop(true));
    const baseCfg = loadAppConfig();
    const sloConfigPath = resolve(import.meta.dir, '../../../config/slo.config.json');
    const platformConfigPath = resolve(import.meta.dir, '../../../config/platform.config.json');
    const sloConfig = JSON.parse(readFileSync(sloConfigPath, 'utf8')) as SloSystemConfig;
    const platformConfig = JSON.parse(readFileSync(platformConfigPath, 'utf8')) as PlatformPolicyConfig;

    const container = createContainer(
      {
        ...baseCfg.env,
        port: 0,
        instanceId: 'e2e-test',
        databasePath: ':memory:',
        databaseUrl: undefined,
        sloConfigPath,
        platformConfigPath,
        fixturesDir: resolve(import.meta.dir, '../../../fixtures'),
        remediationExecutionMode: 'async',
        strictLiveMode: true,
        otelPrometheusEndpoint: prometheus.url.origin,
        otelLokiEndpoint: prometheus.url.origin,
        otelTempoEndpoint: prometheus.url.origin,
        adapters: {
          metrics: 'live-otel',
          remediation: 'simulated',
          reasoning: 'rules',
        },
      },
      sloConfig,
      platformConfig
    );
    await container.store.init?.();
    const app = createHttpApp(container);

    // 1. Strict live mode starts with 0 incidents
    const initInc = await app.request('/incidents');
    expect(initInc.status).toBe(200);
    expect(((await initInc.json()) as { incidents: unknown[] }).incidents.length).toBe(0);

    // 2. Emulate custom production incident
    const emuRes = await app.request('/emulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceId: 'edge-gateway',
        errorRatePct: 15,
        latencyP99Ms: 920,
        changeObject: 'edge-gateway',
        changeField: 'spec.replicas',
      }),
    });
    expect(emuRes.status).toBe(201);
    const emuJson = (await emuRes.json()) as {
      incidents: Array<{
        id: string;
        scenarioId: string;
        plan?: {
          id: string;
          actions: Array<{ id: string; action: string; target: string; requiresApproval: boolean }>;
        };
      }>;
    };
    const inc = emuJson.incidents[0]!;
    expect(inc.id.startsWith('INC-CUSTOM-')).toBe(true);
    expect(inc.plan?.actions.length).toBeGreaterThan(0);

    // 3. Run bounded AI agent loop
    const agentRes = await app.request(`/incidents/${inc.id}/agent/run`, {
      method: 'POST',
      headers: { 'X-Actor-Role': 'sre-on-call' },
    });
    expect(agentRes.status).toBe(200);
    const agentJson = (await agentRes.json()) as { trajectory: unknown[] };
    expect(agentJson.trajectory.length).toBeGreaterThan(0);

    // 4. Approve and execute first plan action (async outbox)
    const planId = inc.plan!.id;
    const action = inc.plan!.actions[0]!;
    if (action.requiresApproval) {
      const approveRole =
        platformConfig.roles.find((r) => r.permissions.includes('incident:approve'))?.id ??
        platformConfig.approvalRole;
      const appRes = await app.request(`/incidents/${inc.id}/approvals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': approveRole },
        body: JSON.stringify({
          plan_id: planId,
          action_id: action.id,
          decision: 'approve',
          actor: 'approver@chabagan.dev',
        }),
      });
      expect(appRes.status).toBe(200);
    }

    const execRes = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        plan_id: planId,
        action_id: action.id,
        action: action.action,
        target: action.target,
        idempotency_key: `e2e-exec-${inc.id}`,
        actor: 'sre@chabagan.dev',
      }),
    });
    expect(execRes.status).toBe(200);

    // 5. Worker tick processes the outbox job
    const tickRes = await app.request('/workers/tick', {
      method: 'POST',
      headers: { 'X-Actor-Role': 'platform-engineer' },
    });
    expect(tickRes.status).toBe(200);
    const tickJson = (await tickRes.json()) as { processed: boolean };
    expect(tickJson.processed).toBe(true);

    // 6. Verify recovery and close incident
    const verRes = await app.request(`/incidents/${inc.id}/verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        actor: 'sre@chabagan.dev',
        cause_removed: true,
        symptom_resolved: true,
        hold_period_seconds: 600,
        note: 'Verified E2E recovery',
      }),
    });
    expect(verRes.status).toBe(200);

    const closeRes = await app.request(`/incidents/${inc.id}/closure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({ actor: 'sre@chabagan.dev', recovery_summary: 'Verified E2E recovery' }),
    });
    expect(closeRes.status).toBe(200);
    const closedJson = (await closeRes.json()) as { incident: { status: string } };
    expect(closedJson.incident.status).toBe('RESOLVED');

    // 7. PIR, Counters, and Unified Logs reflect the full lifecycle
    const pirRes = await app.request(`/incidents/${inc.id}/pir`);
    expect(pirRes.status).toBe(200);

    const ctrRes = await app.request(`/slo/counters?scenario=${inc.scenarioId}&service=edge-gateway`);
    expect(ctrRes.status).toBe(200);
    const ctrJson = (await ctrRes.json()) as { nativeMetrics: { engine: string; userVisibleSli: number } };
    expect(ctrJson.nativeMetrics.engine).toBe('rust-ffi');

    const logsRes = await app.request(`/logs?incidentId=${inc.id}`);
    expect(logsRes.status).toBe(200);
    const logsJson = (await logsRes.json()) as { logs: Array<{ category: string }> };
    expect(logsJson.logs.length).toBeGreaterThan(0);
  });
});
