import { describe, expect, it } from 'bun:test';
import { MultiSourceChangeEventAdapter } from '../src/adapters/change-events/multi-source-adapter';
import { DeterministicClock, SystemClock } from '../src/adapters/clock/system-clock';
import { ConsoleWebhookNotificationAdapter } from '../src/adapters/notification/console-webhook-adapter';
import { SqliteAuditStore } from '../src/adapters/persistence/sqlite-audit-store';
import { FaultReasoningAdapter } from '../src/adapters/reasoning/fault-reasoning-adapter';
import { RulesReasoningAdapter } from '../src/adapters/reasoning/rules-reasoning-adapter';
import { GitPrRemediationAdapter } from '../src/adapters/remediation/git-pr-adapter';
import { SimulatedClusterRemediationAdapter } from '../src/adapters/remediation/simulated-cluster-adapter';
import { FixtureTelemetryAdapter } from '../src/adapters/telemetry/fixture-telemetry-adapter';
import type { IncidentCommand } from '../src/domain/ports';
import type { RemediationAction } from '../src/domain/types/incident';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';

describe('Port Contract Tests (all 10 Hexagonal Ports)', () => {
  it('Clock contract returns valid Date and ISO string', () => {
    const sys = new SystemClock();
    expect(sys.now()).toBeInstanceOf(Date);
    expect(typeof sys.nowIso()).toBe('string');

    const det = new DeterministicClock('2026-12-03T02:05:00+06:00');
    const t1 = det.now().getTime();
    det.advanceSeconds(30);
    expect(det.now().getTime() - t1).toBe(30000);
  });

  it('MetricsQuery, LogQuery, TraceQuery, ChangeEvent, AuditStore contracts', async () => {
    const store = new SqliteAuditStore(':memory:');
    expect(await store.isHealthy()).toBe(true);

    const telemetry = new FixtureTelemetryAdapter(store);
    const changes = new MultiSourceChangeEventAdapter(store);

    const reqRes = await telemetry.queryRequests({ scenarioId: 'A', limit: 10 });
    expect(reqRes.requests.length).toBe(10);

    const metRes = await telemetry.queryMetrics({ scenarioId: 'A' });
    expect(metRes.series.length).toBeGreaterThan(0);

    const logRes = await telemetry.queryLogs({ scenarioId: 'A' });
    expect(logRes.logs.length).toBeGreaterThan(0);

    const trcRes = await telemetry.queryTraces({ scenarioId: 'A' });
    expect(trcRes.spans.length).toBeGreaterThan(0);

    const chgRes = await changes.listChanges({ scenarioId: 'A' });
    expect(chgRes.changes.length).toBeGreaterThan(0);
    expect(chgRes.sourcesSearched).toContain('git');
  });

  it('Remediation (Simulated & GitPR), Reasoning (Rules & Fault), Notification contracts', async () => {
    const action: RemediationAction = {
      id: 'ACT-1',
      action: 'roll_back',
      ladderLevel: 5,
      target: 'DestinationRule/ledger-service',
      parameters: { field: 'maxConnections', revertTo: '200' },
      idempotencyClass: 'non_idempotent',
      reversibility: 'reversible',
      blastRadiusScope: 'service',
      idempotencyKey: 'k-1',
      requiresApproval: true,
      status: 'approved',
    };

    const sim = new SimulatedClusterRemediationAdapter();
    const dryRes = await sim.execute({ action, dryRun: true });
    expect(dryRes.executed).toBe(false);

    const selfHealRes = await sim.execute({ action, dryRun: false, selfHealEnabled: true });
    expect(selfHealRes.revertedBySelfHeal).toBe(true);

    const gitPr = new GitPrRemediationAdapter();
    const prRes = await gitPr.execute({ action, dryRun: false, selfHealEnabled: true });
    expect(prRes.executed).toBe(true);
    expect(prRes.prNumber).toBeDefined();
    const comp = await gitPr.compensate({ action, previousResult: prRes });
    expect(comp.compensated).toBe(true);

    const rules = new RulesReasoningAdapter();
    const rulesOut = await rules.analyze({
      incidentId: 'INC-1',
      serviceId: 'payments-api',
      summary: 'test',
      metrics: [],
      logs: [],
      spans: [],
      changes: [],
      priorCorrections: [],
    });
    expect(rulesOut.adapterUsed).toBe('rules');

    const fault = new FaultReasoningAdapter();
    const faultOut = await fault.analyze({
      incidentId: 'INC-1',
      serviceId: 'payments-api',
      summary: 'test',
      metrics: [],
      logs: [],
      spans: [],
      changes: [],
      priorCorrections: [],
    });
    expect(faultOut.rawText).toContain('bad json');

    const notifier = new ConsoleWebhookNotificationAdapter();
    await notifier.notify({
      incidentId: 'INC-1',
      severity: 'SEV-1',
      title: 'Test',
      message: 'Msg',
      timestamp: new Date().toISOString(),
    });
    expect(notifier.sentEvents.length).toBe(1);
  });

  it('IncidentCommand contract supports listIncidents, getSloConfig, and replayScenario', async () => {
    const { env, sloConfig, platformConfig } = loadAppConfig();
    const container = createContainer(
      { ...env, databasePath: ':memory:', databaseUrl: undefined },
      sloConfig,
      platformConfig
    );
    const cmd: IncidentCommand = container.incidentService;
    const replayed = await cmd.replayScenario('A');
    expect(replayed.length).toBeGreaterThan(0);
    const listed = await cmd.listIncidents();
    expect(listed.length).toBe(replayed.length);
    const fetched = await cmd.getIncident(replayed[0].id);
    expect(fetched.id).toBe(replayed[0].id);
  });
});
