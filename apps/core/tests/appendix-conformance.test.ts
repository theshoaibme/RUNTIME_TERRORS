import { describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  decodeAppendixAFixture,
  encodeAppendixAFixture,
  FixtureFormatError,
  type AppendixAFixture,
} from '../src/adapters/fixtures/appendix-a-format';
import { generateScenario, loadOrGenerateScenario } from '../src/adapters/fixtures/fixture-generator';
import { exportPrometheusRulesYaml } from '../src/domain/slo/burn-rate';
import { buildRequestCounterSeries } from '../src/domain/slo/request-counters';
import {
  computeSliFromCounterWindow,
  computeSliFromMetrics,
  computeSliFromRequests,
} from '../src/domain/slo/sli-calculator';
import type { SliReport } from '../src/domain/types/incident';
import { loadAppConfig } from '../src/infrastructure/config/env';

const { sloConfig } = loadAppConfig();
const service = sloConfig.services.find((s) => s.id === sloConfig.defaultServiceId) ?? sloConfig.services[0];
const fixturesDir = join(import.meta.dir, '..', '..', '..', 'fixtures');
const BASELINE = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function bothPaths(scenarioId: string) {
  const bundle = loadOrGenerateScenario(scenarioId, fixturesDir);
  return {
    bundle,
    requests: computeSliFromRequests(bundle.requests, service, sloConfig),
    metrics: computeSliFromMetrics(bundle.metrics, service, sloConfig),
  };
}

function failed(report: SliReport): number {
  return report.userVisibleTotal - report.userVisibleSuccess;
}

function impact(report: SliReport, ruleName: string) {
  const found = report.exclusionsApplied.find((e) => e.ruleName === ruleName);
  if (!found) throw new Error(`exclusion ${ruleName} not applied`);
  return found;
}

describe('Appendix A.2 — fixture format', () => {
  const fixture: AppendixAFixture = {
    scenario: 'T',
    window: { start: '2026-12-03T02:00:00+06:00', end: '2026-12-03T02:05:00+06:00' },
    request_observations: {
      columns: ['timestamp', 'route', 'service', 'outcome', 'attempt_number', 'is_canary', 'mesh_rejected', 'latency_ms'],
      rows: [
        [0, '/v1/payments/charge', 'payments-api', 'success', 1, false, false, 52],
        [7, '/v1/payments/charge', 'payments-api', 'error', 1, false, false, 12],
      ],
    },
    metric_series: [],
    log_lines: [],
    trace_spans: [],
    config_revisions: [],
  };

  it('derives ids from row position and timestamps from window offsets', () => {
    const bundle = decodeAppendixAFixture(fixture);
    expect(bundle.requests.map((r) => r.id)).toEqual(['REQ-00001', 'REQ-00002']);
    expect(bundle.requests[0].timestamp).toBe('2026-12-02T20:00:00.000Z');
    expect(bundle.requests[1].timestamp).toBe('2026-12-02T20:00:07.000Z');
    expect(bundle.requests.map((r) => r.outcome)).toEqual(['success', 'error']);
  });

  it('counts the coarse success / error outcome correctly', () => {
    const report = computeSliFromRequests(decodeAppendixAFixture(fixture).requests, service, sloConfig);
    expect(report.userVisibleTotal).toBe(2);
    expect(failed(report)).toBe(1);
  });

  it('rejects unknown outcomes and malformed rows at the boundary', () => {
    const badOutcome = structuredClone(fixture);
    badOutcome.request_observations.rows[0][3] = 'maybe';
    expect(() => decodeAppendixAFixture(badOutcome)).toThrow(FixtureFormatError);

    const shortRow = structuredClone(fixture);
    shortRow.request_observations.rows[0] = [0, '/v1/payments/charge'];
    expect(() => decodeAppendixAFixture(shortRow)).toThrow(FixtureFormatError);

    const missingColumn = structuredClone(fixture);
    missingColumn.request_observations.columns = missingColumn.request_observations.columns.slice(1);
    expect(() => decodeAppendixAFixture(missingColumn)).toThrow(FixtureFormatError);
  });

  it('round-trips a generated scenario through the columnar encoding', () => {
    const bundle = generateScenario('D', Date.parse('2026-12-03T02:05:00+06:00'));
    const decoded = decodeAppendixAFixture(encodeAppendixAFixture(bundle));
    expect(decoded.requests).toEqual(bundle.requests);
    expect(decoded.metrics).toEqual(bundle.metrics);
  });

  it('loads an Appendix A file from disk and keeps the stated window in metadata', () => {
    const dir = mkdtempSync(join(tmpdir(), 'appendix-a-'));
    try {
      writeFileSync(join(dir, 'scenario-T.compact.json'), JSON.stringify(fixture), 'utf-8');
      const bundle = loadOrGenerateScenario('T', dir);
      expect(bundle.requests).toHaveLength(2);
      expect(bundle.metadata?.fixtureWindow).toEqual({
        start: '2026-12-02T20:00:00.000Z',
        end: '2026-12-02T20:05:00.000Z',
      });
      const offsetSeconds =
        (new Date(bundle.requests[1].timestamp).getTime() - new Date(bundle.windowStart).getTime()) / 1000;
      expect(offsetSeconds).toBe(7);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Appendix A.3 / A.4 — both paths give the same answer', () => {
  for (const id of BASELINE) {
    it(`scenario ${id}: request path and metric path agree`, () => {
      const { requests, metrics } = bothPaths(id);
      expect(metrics.noDataAlert).toBe(false);
      expect(metrics.userVisibleTotal).toBe(requests.userVisibleTotal);
      expect(failed(metrics)).toBe(failed(requests));
      expect(metrics.singleWindowBurnRate5m).toBe(requests.singleWindowBurnRate5m);
      expect(metrics.internalErrorRate).toBe(requests.internalErrorRate);
      expect(metrics.retryAmplificationFactor).toBe(requests.retryAmplificationFactor);
    });
  }
});

describe('Appendix A.5 / Appendix C — scenario arithmetic', () => {
  it('A: 4,260 / 30,000 = 14.2%, 142× burn, 1.64% of a 259,200-request budget', () => {
    const { requests } = bothPaths('A');
    expect(failed(requests)).toBe(4260);
    expect(requests.userVisibleTotal).toBe(30000);
    expect(requests.userVisibleErrorRate).toBe(0.142);
    expect(requests.singleWindowBurnRate5m).toBe(142);
    expect(requests.errorBudgetTotalRequests).toBe(259200);
    expect(requests.errorBudgetConsumedPercent).toBe(1.64);
  });

  it('A: 1 h window with a clean prior 55 min is 11.8× and does not fire tier 1 alone (errata #5)', () => {
    const tier1 = bothPaths('A').requests.burnRateTiers.find((t) => t.tier === 1);
    expect(tier1?.shortBurnRate).toBe(142);
    expect(tier1?.longBurnRate).toBe(11.83);
    expect(tier1?.firing).toBe(false);
  });

  it('B: canary excluded gives 0.7× and no page; without the exclusion it is 14.2% (errata #1)', () => {
    const { requests, metrics } = bothPaths('B');
    expect(failed(requests)).toBe(18);
    expect(requests.userVisibleTotal).toBe(25758);
    expect(requests.singleWindowBurnRate5m).toBe(0.7);
    expect(requests.burnRateTiers.some((t) => t.severity === 'page' && t.firing)).toBe(false);
    for (const report of [requests, metrics]) {
      const canary = impact(report, 'canary_route');
      expect(canary.removedCount).toBe(4242);
      expect(canary.sliWithoutExclusion).toBe(0.858);
    }
  });

  it('C: 9,000 shed requests are excluded and counted separately', () => {
    const { requests, metrics } = bothPaths('C');
    expect(requests.userVisibleTotal).toBe(21000);
    expect(failed(requests)).toBe(0);
    expect(requests.internalErrorRate).toBe(0.3);
    expect(impact(requests, 'mesh_local_ratelimit').removedCount).toBe(9000);
    expect(impact(metrics, 'mesh_local_ratelimit').removedCount).toBe(9000);
  });

  it('D: user-visible 4%, failed attempts 3,600 / 32,400 = 11.1%, amplification 1.08× (errata #4)', () => {
    const { bundle, requests, metrics } = bothPaths('D');
    const attempts = new Set(bundle.requests.filter((r) => r.attempt_number > 1).map((r) => r.attempt_number));
    expect([...attempts].sort()).toEqual([2, 3]);
    expect(requests.userVisibleErrorRate).toBe(0.04);
    expect(requests.internalErrorCount).toBe(3600);
    expect(requests.internalTotal).toBe(32400);
    expect(requests.internalErrorRate).toBe(0.111111);
    expect(requests.retryAmplificationFactor).toBe(1.08);
    const retry = impact(metrics, 'retry_deduplication');
    expect(retry.removedCount).toBe(2400);
    expect(retry.sliWithoutExclusion).toBe(impact(requests, 'retry_deduplication').sliWithoutExclusion);
  });

  it('D: 72 h counter path charges the budget on the user-visible rate, not the attempt rate', () => {
    const { bundle } = bothPaths('D');
    const { cumulative, ...series } = buildRequestCounterSeries(bundle.requests);
    expect(cumulative.retryFailed).toBe(2400);
    const report = computeSliFromCounterWindow({ ...series, service, config: sloConfig });
    expect(report.userVisibleErrorRate).toBe(0.04);
  });
});

describe('Metric path details', () => {
  it('computes timeslices from the metric windows instead of a constant', () => {
    const { metrics } = bothPaths('A');
    expect(metrics.occurrencesVsTimeslices.timeslicesTotalMinutes).toBe(1);
    expect(metrics.occurrencesVsTimeslices.timeslicesBadMinutes).toBe(1);
    expect(bothPaths('B').metrics.occurrencesVsTimeslices.timeslicesBadMinutes).toBe(0);
  });

  it('omits the latency good ratio when only a p99 gauge is available', () => {
    const now = new Date().toISOString();
    const report = computeSliFromMetrics(
      [
        { id: 't', name: 'http_requests_total', labels: { service: service.id }, window_start: now, window_end: now, value: 1000 },
        { id: 'p', name: 'http_request_duration_ms_p99', labels: { service: service.id, route: '/r' }, window_start: now, window_end: now, value: service.latencyThresholdMs + 1 },
      ],
      service,
      sloConfig
    );
    expect(report.latencySli?.firing).toBe(true);
    expect(report.latencySli?.goodRatio).toBeUndefined();
  });

  it('exports Prometheus rules on the Appendix A metric names with exclusions applied', () => {
    const yaml = exportPrometheusRulesYaml(service, sloConfig);
    expect(yaml).toContain('http_requests_errors_total{');
    expect(yaml).toContain('rollout!="canary"');
    expect(yaml).toContain('status!="429"');
  });
});
