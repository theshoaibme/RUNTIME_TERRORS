import { describe, expect, it } from 'bun:test';
import { SqliteAuditStore } from '../src/adapters/persistence/sqlite-audit-store';
import { LlmReasoningAdapter } from '../src/adapters/reasoning/llm-reasoning-adapter';
import { RulesReasoningAdapter } from '../src/adapters/reasoning/rules-reasoning-adapter';
import { FixtureTelemetryAdapter } from '../src/adapters/telemetry/fixture-telemetry-adapter';
import { CollectorExporterPath } from '../src/adapters/telemetry/collector-exporter-path';
import { createLokiFetcher, createTempoFetcher } from '../src/adapters/telemetry/log-trace-fetchers';
import { PrometheusQueryPath } from '../src/adapters/telemetry/prometheus-query-path';
import { FIXTURE_REPLAY_PATH, TelemetryPathRouter } from '../src/adapters/telemetry/telemetry-path-router';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';

const UNREACHABLE = 'http://127.0.0.1:59999';
const METRIC_NAMES = ['edge_requests_total'];

function unreachableRouter(strictLiveMode: boolean): TelemetryPathRouter {
  const store = new SqliteAuditStore(':memory:');
  return new TelemetryPathRouter({
    metricsPaths: [
      new PrometheusQueryPath(UNREACHABLE, METRIC_NAMES, 150),
      new CollectorExporterPath(UNREACHABLE, METRIC_NAMES, 150),
    ],
    fetchLogs: createLokiFetcher(UNREACHABLE, 150, 'payments-api'),
    fetchTraces: createTempoFetcher(UNREACHABLE, 150, 'payments-api'),
    fixture: new FixtureTelemetryAdapter(store),
    strictLiveMode,
    breakerThreshold: 2,
    breakerResetMs: 30000,
  });
}

describe('Chaos & Fault Resilience Tests (R7, R13, R17, 14B/14C)', () => {
  it('OTel/Prometheus outage opens circuit breaker and falls back in degraded mode without double-counting', async () => {
    const live = unreachableRouter(false);

    const r1 = await live.queryMetrics({ scenarioId: 'A' });
    expect(r1.degraded).toBe(true);
    expect(r1.pathUsed).toBe(FIXTURE_REPLAY_PATH);
    expect(r1.series.length).toBeGreaterThan(0);

    const r2 = await live.queryMetrics({ scenarioId: 'A' });
    expect(r2.degraded).toBe(true);
    expect(r2.series.length).toBe(r1.series.length); // No double-counting
    expect(live.getHealth().allLiveMetricsPathsDown).toBe(true);
  });

  it('STRICT_LIVE_MODE returns empty telemetry instead of dummy fixture data on outage', async () => {
    const strictLive = unreachableRouter(true);

    const metrics = await strictLive.queryMetrics({ scenarioId: 'A' });
    expect(metrics.degraded).toBe(true);
    expect(metrics.allPathsFailed).toBe(true);
    expect(metrics.series).toEqual([]);

    const logs = await strictLive.queryLogs({ scenarioId: 'A' });
    expect(logs.degraded).toBe(true);
    expect(logs.logs).toEqual([]);

    const spans = await strictLive.queryTraces({ scenarioId: 'A' });
    expect(spans.degraded).toBe(true);
    expect(spans.spans).toEqual([]);

    const reqs = await strictLive.queryRequests({ scenarioId: 'A' });
    expect(reqs.requests).toEqual([]);
  });

  it('LLM adapter outage opens circuit breaker and falls back to deterministic rules', async () => {
    const rules = new RulesReasoningAdapter();
    const llm = new LlmReasoningAdapter(
      {
        enabled: true,
        baseUrl: 'http://127.0.0.1:59998/v1',
        apiKey: 'test-key',
        model: 'test-model',
        timeoutMs: 150,
        circuitBreakerThreshold: 2,
        circuitBreakerResetMs: 30000,
      },
      rules
    );

    const res1 = await llm.analyze({
      incidentId: 'INC-CHAOS',
      serviceId: 'payments-api',
      summary: 'chaos test',
      metrics: [],
      logs: [],
      spans: [],
      changes: [],
      priorCorrections: [],
    });
    expect(res1.degraded).toBe(true);
    expect(res1.adapterUsed).toContain('fallback');

    await llm.analyze({
      incidentId: 'INC-CHAOS',
      serviceId: 'payments-api',
      summary: 'chaos test 2',
      metrics: [],
      logs: [],
      spans: [],
      changes: [],
      priorCorrections: [],
    });
    expect(llm.getCircuitState()).toBe('open');
  });

  it('Worker stall leaves API readable and queued outbox resumes cleanly when worker returns', async () => {
    const { env, sloConfig, platformConfig } = loadAppConfig();
    env.databasePath = ':memory:';
    const container = createContainer(env, sloConfig, platformConfig);

    const [inc] = await container.incidentService.replayScenario('A');
    const action = inc.plan!.actions[0];

    // Enqueue outbox item while worker is "stopped"
    const oldTime = new Date(Date.now() - 45000).toISOString();
    await container.store.enqueueOutbox({
      id: 'OUT-CHAOS-1',
      incidentId: inc.id,
      actionId: action.id,
      planId: inc.plan!.id,
      idempotencyKey: 'chaos-idem-1',
      payload: { action: action.action },
      status: 'queued',
      attempts: 0,
      createdAt: oldTime,
      updatedAt: oldTime,
    });

    // API remains readable & worker-stall alert fires
    const list = await container.incidentService.listIncidents();
    expect(list.length).toBe(1);

    container.selfTelemetry.evaluateWorkerHealth(30000, 45000, 15000);
    const stallAlert = container.selfTelemetry
      .getAlerts()
      .find((a) => a.id === 'alert-worker-stall');
    expect(stallAlert?.firing).toBe(true);

    // Worker comes back online and processes once
    const proc = await container.workerService.processOnce();
    expect(proc.processed).toBe(true);
    expect(proc.outboxId).toBe('OUT-CHAOS-1');

    // Alert clears
    const stallAlertAfter = container.selfTelemetry
      .getAlerts()
      .find((a) => a.id === 'alert-worker-stall');
    expect(stallAlertAfter?.firing).toBe(false);

    // Second poll finds nothing to duplicate
    const proc2 = await container.workerService.processOnce();
    expect(proc2.processed).toBe(false);
  });
});
