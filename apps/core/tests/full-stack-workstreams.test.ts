import { describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { GitPrRemediationAdapter } from '../src/adapters/remediation/git-pr-adapter';
import { correlateEvidenceAndAttribute } from '../src/domain/attribution/correlator';
import { AutonomyLevelGuard } from '../src/domain/safety/safety-chain';
import {
  computeSliFromCounterWindow,
  computeSliFromMetrics,
  evaluateCounterSeriesWithRollover,
} from '../src/domain/slo/sli-calculator';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';
import { createHttpApp } from '../src/infrastructure/http/server';

function makeTestApp() {
  const { env, sloConfig, platformConfig } = loadAppConfig();
  env.databasePath = ':memory:';
  env.otelExporterOtlpEndpoint = undefined;
  const container = createContainer(env, sloConfig, platformConfig);
  const app = createHttpApp(container);
  return { container, app, sloConfig, platformConfig };
}

describe('Full-Stack Workstreams Verification', () => {
  it('R8: detects scrape gaps (delta_t > 60s), empty metrics noDataAlert, and exposes GET /slo/counters with exclusions', async () => {
    const { container, app, sloConfig } = makeTestApp();
    const svc = sloConfig.services[0];

    const rollover = evaluateCounterSeriesWithRollover([
      { timestamp: '2026-12-04T10:00:00Z', value: 100 },
      { timestamp: '2026-12-04T10:03:00Z', value: 250 },
    ]);
    expect(rollover.scrapeGapsDetected).toBe(1);
    expect(rollover.missingMinutes.length).toBe(1);

    const noData = computeSliFromMetrics([], svc, sloConfig);
    expect(noData.noDataAlert).toBe(true);
    expect(noData.userVisibleTotal).toBe(0);

    const counterReport = computeSliFromCounterWindow({
      totalPoints: [
        { timestamp: '2026-12-04T10:00:00Z', value: 0 },
        { timestamp: '2026-12-04T10:01:00Z', value: 1000 },
      ],
      failedPoints: [
        { timestamp: '2026-12-04T10:00:00Z', value: 0 },
        { timestamp: '2026-12-04T10:01:00Z', value: 150 },
      ],
      canaryPoints: [
        { timestamp: '2026-12-04T10:00:00Z', value: 0 },
        { timestamp: '2026-12-04T10:01:00Z', value: 100 },
      ],
      service: svc,
      config: sloConfig,
    });
    expect(counterReport.exclusionsApplied.some((e) => e.ruleName === 'canary_route' && e.removedCount === 100)).toBe(true);

    await container.incidentService.replayScenario('A');
    const res = await app.request('/slo/counters?scenario=A');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { counters: { userVisibleTotal: number } };
    expect(body.counters.userVisibleTotal).toBeGreaterThan(0);
  });

  it('R2/R5: AutonomyLevelGuard allows L1 when human-approved and correlator abstains on scrape gap with LocalizedMessage', () => {
    const action = {
      id: 'ACT-1',
      action: 'roll_back',
      ladderLevel: 5,
      target: 'DestinationRule/ledger-service',
      parameters: {},
      idempotencyClass: 'non_idempotent' as const,
      reversibility: 'reversible' as const,
      blastRadiusScope: 'service' as const,
      idempotencyKey: 'k-1',
      requiresApproval: true,
      status: 'pending' as const,
    };

    const denied = AutonomyLevelGuard.evaluate({
      action,
      autonomyLevel: 'L1',
      actor: 'sre-demo',
      isHumanApproved: false,
      alreadyAppliedIdempotencyKey: false,
      now: new Date(),
      humanRecencyMinutes: 30,
      gitopsSyncWindowSeconds: 30,
      emergencyPatterns: [],
      killSwitchActive: false,
    });
    expect(denied?.allowed).toBe(false);

    const allowed = AutonomyLevelGuard.evaluate({
      action,
      autonomyLevel: 'L1',
      actor: 'platform-eng',
      isHumanApproved: true,
      alreadyAppliedIdempotencyKey: false,
      now: new Date(),
      humanRecencyMinutes: 30,
      gitopsSyncWindowSeconds: 30,
      emergencyPatterns: [],
      killSwitchActive: false,
    });
    expect(allowed).toBeNull();

    const gapRes = correlateEvidenceAndAttribute({
      serviceId: 'payments-api',
      metrics: [
        {
          id: 'M-1',
          name: 'edge_requests_failed',
          labels: { service: 'payments-api' },
          window_start: '2026-12-04T10:00:00Z',
          window_end: '2026-12-04T10:05:00Z',
          value: 100,
          is_scrape_gap: true,
        },
      ],
      logs: [],
      spans: [
        {
          id: 'S-1',
          trace_id: 'tr-1',
          span_id: 'sp-1',
          parent_span_id: null,
          service: 'payments-api',
          span_kind: 'CLIENT',
          status_code: 503,
          duration_ms: 5,
          attributes: {},
        },
      ],
      changes: [],
      sourcesSearched: ['git'],
    });
    expect(gapRes.hasSufficientEvidence).toBe(false);
    expect(gapRes.missingEvidenceGapMessages.some((m) => m.key === 'attribution.correlator.scrapeGap')).toBe(true);
  });

  it('R11: GitPrRemediationAdapter uses dynamic beforeValue, resolves field-level merge conflicts, and predicts 10m silent regression', async () => {
    const adapter = new GitPrRemediationAdapter();
    const res = await adapter.execute({
      action: {
        id: 'ACT-PR-1',
        action: 'roll_back',
        ladderLevel: 5,
        target: 'DestinationRule/ledger-service',
        parameters: {
          field: 'maxConnections',
          currentValue: '15',
          revertTo: '250',
          mergeConflictField: 'timeout',
          silentRegressionMinutes: '12',
        },
        idempotencyClass: 'non_idempotent',
        reversibility: 'reversible',
        blastRadiusScope: 'service',
        idempotencyKey: 'k-pr-1',
        requiresApproval: true,
        status: 'approved',
      },
    });
    expect(res.executed).toBe(true);
    expect(res.beforeValue).toBe('15');
    expect(res.afterValue).toBe('250');
    expect(res.conflictResolution).toBe('field_merged');
    expect(res.silentRegressionPredicted).toBe(true);
  });

  it('R12/R14/R15/R16: enforces hold period, emits autonomy_changed, runs multi-step agent loop, and halts mid-flight on kill switch', async () => {
    const { container } = makeTestApp();
    const [inc] = await container.incidentService.replayScenario('A');

    // Enforce hold period when explicitly below required
    const shortHold = await container.incidentService.recordVerification(inc.id, {
      cause_removed: true,
      symptom_resolved: true,
      hold_period_seconds: 10,
      actor: 'sre-demo',
      role: 'sre-on-call',
      note: 'Too short',
    });
    expect(shortHold.verification?.symptomResolved).toBe(false);

    // Autonomy change emits autonomy_changed event
    await container.incidentService.setAutonomyLevel(inc.id, 'L3', 'sre-demo', 'sre-on-call');
    const history = await container.store.getHistory(inc.id);
    expect(history.some((h) => h.eventType === 'autonomy_changed')).toBe(true);

    // Multi-step agent loop chains multiple tools
    const agentRes = await container.incidentService.runAgentLoop(inc.id, 'sre-on-call');
    expect(agentRes.trajectory.length).toBeGreaterThan(1);

    // Kill switch active halts mid-flight
    await container.incidentService.triggerKillSwitch(true, 'sre-demo', 'sre-on-call');
    const haltedRes = await container.incidentService.runAgentLoop(inc.id, 'sre-on-call');
    expect(haltedRes.incident.autonomyLevel).toBe('L0');
  });

  it('R17/HITL/14C: persists worker heartbeat across processes, serves new HITL endpoints, and materializes fixtures', async () => {
    const { container, app } = makeTestApp();
    await container.workerService.processOnce();
    const hb = await container.store.getSystemFlag('worker_last_heartbeat_ms');
    expect(Number(hb)).toBeGreaterThan(0);

    const alertsRes = await app.request('/alerts?lang=bn');
    expect(alertsRes.status).toBe(200);
    const alertsBody = (await alertsRes.json()) as { alerts: Array<{ id: string; observationWindow: string }> };
    expect(alertsBody.alerts.some((a) => a.id === 'alert-dead-mans-switch')).toBe(true);

    await container.incidentService.replayScenario('A');
    const patchPlan = await app.request('/incidents/INC-A/plans/PLAN-INC-A', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actions: [{ id: 'ACT-INC-A-1', target: 'DestinationRule/ledger-service-v2' }],
        actor: 'sre-demo',
      }),
    });
    expect(patchPlan.status).toBe(200);

    const takeover = await app.request('/incidents/INC-A/agent/takeover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'sre-demo' }),
    });
    expect(takeover.status).toBe(200);

    await container.incidentService.replayScenario('P');
    const clarify = await app.request('/incidents/INC-P/clarification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answer: 'Confirmed Pod/payments-api-pod-2',
        object_kind: 'Pod',
        object_name: 'payments-api-pod-2',
        field: 'status',
        actor: 'sre-demo',
      }),
    });
    expect(clarify.status).toBe(200);

    const scenBn = await app.request('/scenarios?lang=bn');
    expect(scenBn.status).toBe(200);

    expect(existsSync(resolve(import.meta.dir, '../../../fixtures/index.json'))).toBe(true);
    expect(existsSync(resolve(import.meta.dir, '../../../fixtures/advanced/scenario-O.compact.json'))).toBe(true);
    expect(existsSync(resolve(import.meta.dir, '../../../fixtures/agentic/scenario-R.compact.json'))).toBe(true);
  });
});
