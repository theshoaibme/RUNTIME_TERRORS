import { describe, expect, it } from 'bun:test';
import { parseExpositionText } from '../src/adapters/telemetry/collector-exporter-path';
import { buildPromQl } from '../src/adapters/telemetry/prometheus-query-path';
import { FIXTURE_REPLAY_PATH, NO_PATH, type TelemetryHealth } from '../src/adapters/telemetry/telemetry-path-router';
import { buildFakeRouter, buildTestApp } from './helpers/telemetry-fakes';

describe('14C independent telemetry paths with automatic failover', () => {
  it('uses the primary path and never touches the backup while the primary is healthy', async () => {
    const { router, primary, backup } = buildFakeRouter();
    const res = await router.queryMetrics({ service: 'payments-api' });
    expect(res.pathUsed).toBe('prometheus');
    expect(res.degraded).toBe(false);
    expect(res.series[0].labels.source).toBe('prometheus');
    expect(primary.calls).toBe(1);
    expect(backup.calls).toBe(0);
  });

  it('fails over to the collector exporter when Prometheus is down and records the primary error', async () => {
    const { router, primary, backup } = buildFakeRouter();
    primary.up = false;
    const res = await router.queryMetrics({ service: 'payments-api' });
    expect(res.pathUsed).toBe('collector-exporter');
    expect(res.degraded).toBe(true);
    expect(res.allPathsFailed).toBeUndefined();
    expect(res.pathErrors?.map((e) => e.path)).toEqual(['prometheus']);
    expect(backup.calls).toBe(1);
    expect(router.getHealth().activeMetricsPath).toBe('collector-exporter');
    expect(router.getHealth().allLiveMetricsPathsDown).toBe(false);
  });

  it('skips an open primary breaker instead of re-calling a dead backend every query', async () => {
    const { router, primary, backup } = buildFakeRouter({ breakerThreshold: 1 });
    primary.up = false;
    await router.queryMetrics({});
    await router.queryMetrics({});
    await router.queryMetrics({});
    expect(primary.calls).toBe(1);
    expect(backup.calls).toBe(3);
  });

  it('returns to the primary path after the breaker reset window once it recovers', async () => {
    const { router, primary } = buildFakeRouter({ breakerThreshold: 1, breakerResetMs: 20 });
    primary.up = false;
    expect((await router.queryMetrics({})).pathUsed).toBe('collector-exporter');
    primary.up = true;
    await Bun.sleep(30);
    const res = await router.queryMetrics({});
    expect(res.pathUsed).toBe('prometheus');
    expect(res.degraded).toBe(false);
  });

  it('strict mode: both paths down stops with no data and flags allPathsFailed', async () => {
    const health: TelemetryHealth[] = [];
    const { router, primary, backup } = buildFakeRouter({
      strictLiveMode: true,
      onHealthChange: (h) => health.push(h),
    });
    primary.up = false;
    backup.up = false;
    const res = await router.queryMetrics({});
    expect(res.series).toEqual([]);
    expect(res.allPathsFailed).toBe(true);
    expect(res.pathUsed).toBe(NO_PATH);
    expect(res.pathErrors?.map((e) => e.path)).toEqual(['prometheus', 'collector-exporter']);
    expect(health.at(-1)?.allLiveMetricsPathsDown).toBe(true);
  });

  it('non-strict mode: fixture replay is used only as a labelled last resort', async () => {
    const { router, primary, backup } = buildFakeRouter();
    primary.up = false;
    backup.up = false;
    const res = await router.queryMetrics({ scenarioId: 'A' });
    expect(res.pathUsed).toBe(FIXTURE_REPLAY_PATH);
    expect(res.degraded).toBe(true);
    expect(res.series.length).toBeGreaterThan(0);
    expect(router.getHealth().fixtureFallbackActive).toBe(true);
  });

  it('builds a PromQL selector from configured metric names and parses collector exposition text', () => {
    expect(buildPromQl({ service: 'payments-api' }, ['a_total', 'b_total'])).toBe(
      '{__name__=~"a_total|b_total",service="payments-api"}'
    );
    const parsed = parseExpositionText(
      [
        '# HELP edge_requests_total Requests',
        '# TYPE edge_requests_total counter',
        'edge_requests_total{service="payments-api",code="200"} 42',
        'edge_requests_failed 3',
      ].join('\n')
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0].name).toBe('edge_requests_total');
    expect(parsed[0].labels.service).toBe('payments-api');
    expect(parsed[0].value).toBe(42);
    expect(parsed[1].value).toBe(3);
  });

  it('strict live mode: analysis halts with 503 TELEMETRY_UNAVAILABLE and writes analysis_halted_degraded', async () => {
    const { container, app } = await buildTestApp({ liveTelemetry: true, strictLiveMode: true });
    const res = await app.request('/scenarios/A/replay', { method: 'POST' });
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('TELEMETRY_UNAVAILABLE');

    const history = await container.store.getHistory('INC-A');
    expect(history.some((h) => h.eventType === 'analysis_halted_degraded')).toBe(true);
    expect(await container.store.getIncident('INC-A')).toBeNull();
    expect(container.selfTelemetry.isReadOnly()).toBe(true);
  });
});
