import { describe, expect, it } from 'bun:test';
import { BUDGET_LIMITED_PATH, QueryBudget } from '../src/adapters/telemetry/query-budget';
import { buildFakeRouter, buildTestApp } from './helpers/telemetry-fakes';

function budgeted(cfg: { cacheTtlMs: number; maxQueriesPerCycle: number }) {
  const fake = buildFakeRouter();
  return { ...fake, budget: new QueryBudget(fake.router, cfg) };
}

describe('14C bounded telemetry polling amplification', () => {
  it('serves repeated identical queries from the TTL cache', async () => {
    const { budget, primary } = budgeted({ cacheTtlMs: 60_000, maxQueriesPerCycle: 10 });
    for (let i = 0; i < 5; i++) await budget.queryMetrics({ service: 'payments-api' });
    expect(primary.calls).toBe(1);
    expect(budget.snapshot().cacheHits).toBe(4);
    expect(budget.snapshot().outboundQueriesTotal).toBe(1);
  });

  it('coalesces concurrent identical queries into one outbound request', async () => {
    const { budget, primary } = budgeted({ cacheTtlMs: 0, maxQueriesPerCycle: 10 });
    await Promise.all(Array.from({ length: 8 }, () => budget.queryMetrics({ service: 'payments-api' })));
    expect(primary.calls).toBe(1);
  });

  it('caps outbound queries per analysis cycle and records the cycle total', async () => {
    const { budget, primary } = budgeted({ cacheTtlMs: 0, maxQueriesPerCycle: 3 });
    budget.beginCycle('collect:test');
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await budget.queryMetrics({ metricName: `m_${i}` }));
    budget.endCycle();

    expect(primary.calls).toBe(3);
    expect(results.slice(3).every((r) => r.pathUsed === BUDGET_LIMITED_PATH && r.degraded)).toBe(true);
    const snap = budget.snapshot();
    expect(snap.lastCycle?.label).toBe('collect:test');
    expect(snap.lastCycle?.outboundQueries).toBe(3);
    expect(snap.budgetRejections).toBe(3);
  });

  it('nested cycles count once against the outer cycle', async () => {
    const { budget } = budgeted({ cacheTtlMs: 0, maxQueriesPerCycle: 10 });
    budget.beginCycle('agent:outer');
    await budget.queryMetrics({ metricName: 'a' });
    budget.beginCycle('collect:inner');
    await budget.queryMetrics({ metricName: 'b' });
    budget.endCycle();
    expect(budget.snapshot().currentCycle?.outboundQueries).toBe(2);
    budget.endCycle();
    expect(budget.snapshot().lastCycle?.label).toBe('agent:outer');
    expect(budget.snapshot().lastCycle?.outboundQueries).toBe(2);
  });

  it('does not cache degraded results so recovery is seen on the next query', async () => {
    const { budget, primary, backup } = budgeted({ cacheTtlMs: 60_000, maxQueriesPerCycle: 10 });
    primary.up = false;
    backup.up = false;
    await budget.queryMetrics({ service: 'payments-api' });
    expect(budget.snapshot().cacheHits).toBe(0);
  });

  it('demonstrates the per-cycle request rate on /metrics after a live analysis cycle', async () => {
    const { app } = await buildTestApp({ liveTelemetry: true });
    await app.request('/scenarios/A/replay', { method: 'POST' });
    const text = await (await app.request('/metrics')).text();
    expect(text).toContain('cha_bagan_telemetry_outbound_queries_total');
    expect(text).toContain('cha_bagan_telemetry_queries_last_cycle');
    const lastCycle = Number(/cha_bagan_telemetry_queries_last_cycle(?:\{[^}]*\})? (\d+)/.exec(text)?.[1]);
    const cap = Number(/cha_bagan_telemetry_max_queries_per_cycle(?:\{[^}]*\})? (\d+)/.exec(text)?.[1]);
    expect(lastCycle).toBeGreaterThan(0);
    expect(lastCycle).toBeLessThanOrEqual(cap);
  });
});
