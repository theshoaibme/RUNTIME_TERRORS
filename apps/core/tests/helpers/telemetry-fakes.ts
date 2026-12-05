import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SqliteAuditStore } from '../../src/adapters/persistence/sqlite-audit-store';
import { FixtureTelemetryAdapter } from '../../src/adapters/telemetry/fixture-telemetry-adapter';
import type { MetricsPath } from '../../src/adapters/telemetry/metrics-path';
import { TelemetryPathRouter, type TelemetryHealth } from '../../src/adapters/telemetry/telemetry-path-router';
import type { MetricsPathId, PlatformPolicyConfig, SloSystemConfig } from '../../src/domain/types/services';
import type { MetricSeries } from '../../src/domain/types/telemetry';
import { loadAppConfig } from '../../src/infrastructure/config/env';
import { createContainer } from '../../src/infrastructure/container';
import { createHttpApp } from '../../src/infrastructure/http/server';

export const UNREACHABLE_ENDPOINT = 'http://127.0.0.1:59999';

export function sampleSeries(pathId: MetricsPathId): MetricSeries[] {
  const now = new Date().toISOString();
  return [
    {
      id: `${pathId}-0`,
      name: 'edge_requests_total',
      labels: { service: 'payments-api', source: pathId },
      window_start: now,
      window_end: now,
      value: 100,
    },
  ];
}

export class FakeMetricsPath implements MetricsPath {
  calls = 0;
  up = true;

  constructor(public readonly id: MetricsPathId) {}

  async fetchSeries(): Promise<MetricSeries[]> {
    this.calls++;
    if (!this.up) throw new Error(`${this.id} unreachable`);
    return sampleSeries(this.id);
  }
}

export interface FakeRouterOptions {
  strictLiveMode?: boolean;
  breakerThreshold?: number;
  breakerResetMs?: number;
  onHealthChange?: (health: TelemetryHealth) => void;
}

export function buildFakeRouter(opts: FakeRouterOptions = {}) {
  const primary = new FakeMetricsPath('prometheus');
  const backup = new FakeMetricsPath('collector-exporter');
  const router = new TelemetryPathRouter({
    metricsPaths: [primary, backup],
    fetchLogs: async () => [],
    fetchTraces: async () => [],
    fixture: new FixtureTelemetryAdapter(new SqliteAuditStore(':memory:')),
    strictLiveMode: opts.strictLiveMode ?? false,
    breakerThreshold: opts.breakerThreshold ?? 1,
    breakerResetMs: opts.breakerResetMs ?? 60_000,
    onHealthChange: opts.onHealthChange,
  });
  return { router, primary, backup };
}

export interface TestAppOptions {
  liveTelemetry?: boolean;
  strictLiveMode?: boolean;
}

/** Full container plus Hono app; live telemetry points every backend at a closed port. */
export async function buildTestApp(opts: TestAppOptions = {}) {
  const sloConfigPath = resolve(import.meta.dir, '../../../../config/slo.config.json');
  const platformConfigPath = resolve(import.meta.dir, '../../../../config/platform.config.json');
  const sloConfig = JSON.parse(readFileSync(sloConfigPath, 'utf8')) as SloSystemConfig;
  const platformConfig = JSON.parse(readFileSync(platformConfigPath, 'utf8')) as PlatformPolicyConfig;
  const base = loadAppConfig().env;
  const container = createContainer(
    {
      ...base,
      port: 0,
      instanceId: 'resilience-test',
      databasePath: ':memory:',
      databaseUrl: undefined,
      sloConfigPath,
      platformConfigPath,
      fixturesDir: resolve(import.meta.dir, '../../../../fixtures'),
      remediationExecutionMode: 'sync',
      strictLiveMode: opts.strictLiveMode ?? false,
      otelPrometheusEndpoint: UNREACHABLE_ENDPOINT,
      otelCollectorExporterEndpoint: UNREACHABLE_ENDPOINT,
      otelLokiEndpoint: UNREACHABLE_ENDPOINT,
      otelTempoEndpoint: UNREACHABLE_ENDPOINT,
      adapters: {
        metrics: opts.liveTelemetry ? 'live-otel' : 'fixture',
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

export function jsonPost(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
