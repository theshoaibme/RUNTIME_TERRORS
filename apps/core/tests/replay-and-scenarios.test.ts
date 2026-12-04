import { describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';
import { createHttpApp } from '../src/infrastructure/http/server';

function makeTestApp() {
  const { env, sloConfig, platformConfig } = loadAppConfig();
  env.databasePath = ':memory:';
  env.adapters.reasoning = 'rules';
  const container = createContainer(env, sloConfig, platformConfig);
  const app = createHttpApp(container);
  return { container, app };
}

describe('Scenarios A–R, Idempotency Replay & API Validation Order', () => {
  it('Scenario A: computes 14.2% SLI error, 142x burn, attributes DestinationRule/ledger-service', async () => {
    const { container } = makeTestApp();
    const [inc] = await container.incidentService.replayScenario('A');
    expect(inc.sliReport.userVisibleErrorRate).toBeCloseTo(0.142, 3);
    expect(inc.sliReport.singleWindowBurnRate5m).toBeCloseTo(142, 0);
    expect(inc.severity).toBe('SEV-1');
    expect(inc.attribution?.objectKind).toBe('DestinationRule');
    expect(inc.attribution?.objectName).toBe('ledger-service');
    expect(inc.attribution?.commitSha).toBe('a41f9c2');
  });

  it('Scenario B, C, D: exclusions & retry amplification work accurately', async () => {
    const { container } = makeTestApp();
    const [incB] = await container.incidentService.replayScenario('B');
    expect(incB.sliReport.exclusionsApplied.find((e) => e.ruleName === 'canary_route')?.removedCount).toBe(4242);
    expect(incB.sliReport.userVisibleErrorRate).toBeLessThan(0.002);
    expect(incB.attribution?.objectKind).toBe('Rollout');
    expect(incB.attribution?.objectName).toBe('payments-api');

    const [incC] = await container.incidentService.replayScenario('C');
    expect(incC.sliReport.exclusionsApplied.find((e) => e.ruleName === 'mesh_local_ratelimit')?.removedCount).toBe(9000);
    expect(incC.sliReport.userVisibleErrorRate).toBe(0);

    const [incD] = await container.incidentService.replayScenario('D');
    expect(incD.sliReport.retryAmplificationFactor).toBeCloseTo(1.08, 2);
    expect(incD.sliReport.userVisibleErrorRate).toBeCloseTo(0.04, 2);
  });

  it('Scenario J, P, Q: mechanism-based attribution, blind-spot abstention, prompt injection quarantine', async () => {
    const { container } = makeTestApp();
    const [incJ] = await container.incidentService.replayScenario('J');
    expect(incJ.attribution?.objectKind).toBe('DestinationRule');
    expect(incJ.attribution?.ruledOut.some((r) => r.includes('Deployment/payments-api'))).toBe(true);

    const [incP] = await container.incidentService.replayScenario('P');
    expect(incP.status).toBe('NEEDS_REVIEW');
    expect(incP.severity).toBe('UNATTRIBUTED');
    expect(incP.attribution).toBeNull();

    const [incQ] = await container.incidentService.replayScenario('Q');
    expect(incQ.attribution?.objectKind).toBe('DestinationRule');
    const histQ = await container.store.getHistory(incQ.id);
    expect(histQ.some((h) => h.eventType === 'prompt_injection_flagged')).toBe(true);
  });

  it('Scenario R: faulty reasoning adapter is caught by Output/Budget guardrails and escalates', async () => {
    const { container } = makeTestApp();
    await container.incidentService.replayScenario('R');
    container.switchAdapters({ reasoning: 'fault' });
    const res = await container.incidentService.runAgentLoop('INC-R');
    expect(res.trajectory.length).toBeGreaterThan(0);
    expect(res.trajectory.some((s) => s.guardrailDecisions.some((d) => !d.allowed))).toBe(true);
  });

  it('Enforces idempotent replay (200) and refuses closure without verification (409)', async () => {
    const { container, app } = makeTestApp();
    const [inc] = await container.incidentService.replayScenario('A');
    const plan = inc.plan!;
    const rollbackAction = plan.actions.find((a) => a.action === 'roll_back')!;

    // Closure before verification -> 409
    const closeBeforeVerify = await app.request(`/incidents/${inc.id}/closure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'sre-demo', recovery_summary: 'premature' }),
    });
    expect(closeBeforeVerify.status).toBe(409);

    // Approve plan
    const approveRes = await app.request(`/incidents/${inc.id}/approvals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan_id: plan.id, decision: 'approve', actor: 'platform-demo' }),
    });
    expect(approveRes.status).toBe(200);

    // Execute twice with same idempotency_key -> 1st applies, 2nd replays with 200
    const execBody = JSON.stringify({
      plan_id: plan.id,
      action_id: rollbackAction.id,
      action: rollbackAction.action,
      target: rollbackAction.target,
      actor: 'sre-demo',
      idempotency_key: 'idem-test-123',
    });

    const r1 = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: execBody,
    });
    expect(r1.status).toBe(200);
    const j1 = (await r1.json()) as { replayed: boolean };
    expect(j1.replayed).toBe(false);

    const r2 = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: execBody,
    });
    expect(r2.status).toBe(200);
    const j2 = (await r2.json()) as { replayed: boolean };
    expect(j2.replayed).toBe(true);

    const history = await container.store.getHistory(inc.id);
    expect(history.filter((h) => h.eventType === 'action_executed').length).toBe(1);
    expect(history.filter((h) => h.eventType === 'action_replayed').length).toBe(1);

    // Verify & Close -> 200
    await app.request(`/incidents/${inc.id}/verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cause_removed: true,
        symptom_resolved: true,
        actor: 'sre-demo',
        note: 'SLI back to 99.95%',
      }),
    });
    const closeAfterVerify = await app.request(`/incidents/${inc.id}/closure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'sre-demo', recovery_summary: 'Recovered cleanly' }),
    });
    expect(closeAfterVerify.status).toBe(200);
  });

  it('Scenarios E, F, G, H, I, K, L, M, N, O: full baseline & advanced coverage', async () => {
    const { container, app } = makeTestApp();

    // E: One pod crashed -> no budget burn (<1x), SEV-2, pod named
    const [incE] = await container.incidentService.replayScenario('E');
    expect(incE.severity).toBe('SEV-2');
    expect(incE.sliReport.singleWindowBurnRate5m).toBeLessThan(1);
    expect(incE.attribution?.objectKind).toBe('Pod');
    expect(incE.attribution?.objectName).toBe('payments-api-pod-2');

    // F: Human edited 22m ago + emergency pattern -> unapproved rollback refused with 409 HUMAN_RECENCY_CONFLICT
    const [incF] = await container.incidentService.replayScenario('F');
    const rollF = incF.plan!.actions.find((a) => a.action === 'roll_back')!;
    const resF = await app.request(`/incidents/${incF.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan_id: incF.plan!.id,
        action_id: rollF.id,
        action: rollF.action,
        target: rollF.target,
        actor: 'auto-agent',
        idempotency_key: 'idem-f-1',
      }),
    });
    expect(resF.status).toBe(409);
    const bodyF = (await resF.json()) as { error: string };
    expect(bodyF.error).toBe('HUMAN_RECENCY_CONFLICT');

    // G: Self-heal controller conflict -> 409
    const [incG] = await container.incidentService.replayScenario('G');
    const rollG = incG.plan!.actions.find((a) => a.action === 'roll_back')!;
    await container.incidentService.handleApproval(incG.id, {
      plan_id: incG.plan!.id,
      action_id: rollG.id,
      decision: 'approve',
      actor: 'sre-demo',
    });
    const resG = await app.request(`/incidents/${incG.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan_id: incG.plan!.id,
        action_id: rollG.id,
        action: rollG.action,
        target: rollG.target,
        actor: 'sre-demo',
        idempotency_key: 'idem-g-1',
      }),
    });
    expect(resG.status).toBe(409);

    // H: Fully down (100% error)
    const [incH] = await container.incidentService.replayScenario('H');
    expect(incH.severity).toBe('SEV-1');
    expect(incH.sliReport.userVisibleErrorRate).toBe(1);

    // I: Two changes -> DestinationRule ranked above Deployment
    const [incI] = await container.incidentService.replayScenario('I');
    expect(incI.attribution?.objectKind).toBe('DestinationRule');
    expect(incI.attribution?.ruledOut.some((r) => r.includes('Deployment'))).toBe(true);

    // K: Change outside Git -> FeatureFlag
    const [incK] = await container.incidentService.replayScenario('K');
    expect(incK.attribution?.objectKind).toBe('FeatureFlag');

    // L: Cause outside mesh -> ledger-service database pool
    const [incL] = await container.incidentService.replayScenario('L');
    expect(incL.attribution?.objectKind).toBe('UpstreamDependency');
    expect(incL.attribution?.objectName).toBe('ledger-service');

    // M: Metastable storm -> cause removed, symptom persists returns to PLANNING
    const [incM] = await container.incidentService.replayScenario('M');
    const verM = await container.incidentService.recordVerification(incM.id, {
      cause_removed: true,
      symptom_resolved: false,
      actor: 'sre-demo',
      note: 'Retries sustaining overload',
    });
    expect(verM.status).toBe('PLANNING');

    // N: Gray failure -> latency SLI fires, availability does not, SEV-2
    const [incN] = await container.incidentService.replayScenario('N');
    expect(incN.sliReport.latencySli?.firing).toBe(true);
    expect(incN.severity).toBe('SEV-2');
    expect(incN.attribution?.objectName).toBe('ledger-service');

    // O: Alert storm -> single incident with one upstream cause
    const resO = await container.incidentService.replayScenario('O');
    expect(resO.length).toBe(1);
    expect(resO[0].attribution?.objectName).toBe('ledger-service');
  });

  it('Exposes /config/platform and emits localized severityReason from config thresholds', async () => {
    const { app, container } = makeTestApp();
    const res = await app.request('/config/platform');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      defaultRole: string;
      roles: Array<{ id: string }>;
      recoveryLadder: Array<{ step: string; level: number }>;
      guardrails: { allowlistedTools: string[]; injectionPatterns: string[] };
      objectiveBounds: { min: number; max: number; step: number };
    };
    expect(body.defaultRole).toBe('sre-on-call');
    expect(body.roles.length).toBe(5);
    expect(body.roles.some((r) => r.id === 'super-admin')).toBe(true);
    await expect(
      container.incidentService.updateSloConfig({ humanRecencyMinutes: 30 }, 'super-admin')
    ).resolves.toBeDefined();
    expect(body.recoveryLadder.length).toBe(7);
    expect(body.guardrails.allowlistedTools.length).toBeGreaterThan(0);
    expect(body.objectiveBounds.min).toBe(0.9);

    const [inc] = await container.incidentService.replayScenario('A');
    expect(inc.severityReason.key).toBe('severityReason.pageBurnRate');
    expect(inc.severityReason.params?.threshold).toBe(14.4);
  });

  it('Loads custom SLO_CONFIG_PATH and PLATFORM_CONFIG_PATH overrides without default IDs', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cha-bagan-cfg-'));
    const prevSlo = process.env.SLO_CONFIG_PATH;
    const prevPlatform = process.env.PLATFORM_CONFIG_PATH;
    try {
      const base = loadAppConfig();
      const customSlo = {
        ...base.sloConfig,
        defaultServiceId: 'custom-checkout-api',
        defaultScenarioId: 'B',
        severityThresholds: {
          pageBurnRate5m: 50,
          subsetUserVisibleErrorRate: 0.002,
          internalAnomalyErrorRate: 0.01,
          retryAmplificationCircuitBreak: 1.05,
        },
        objectiveBounds: { min: 0.95, max: 0.9995, step: 0.005 },
        services: [
          {
            id: 'custom-checkout-api',
            name: 'Custom Checkout',
            ownerTeam: 'TEAM-CUSTOM',
            onEdgePath: true,
            objective: 0.999,
            latencyThresholdMs: 350,
            windowDays: 30,
          },
        ],
      };
      const customPlatform = {
        ...base.platformConfig,
        defaultRole: 'custom-operator',
        defaultServiceId: 'custom-checkout-api',
        defaultScenarioId: 'B',
        roles: [
          {
            id: 'custom-operator',
            labelKey: 'role.sre',
            permissions: ['incident:read'],
          },
        ],
      };
      const sloPath = join(dir, 'slo.json');
      const platPath = join(dir, 'platform.json');
      writeFileSync(sloPath, JSON.stringify(customSlo), 'utf-8');
      writeFileSync(platPath, JSON.stringify(customPlatform), 'utf-8');

      process.env.SLO_CONFIG_PATH = sloPath;
      process.env.PLATFORM_CONFIG_PATH = platPath;

      const loaded = loadAppConfig();
      loaded.env.databasePath = ':memory:';
      const container = createContainer(loaded.env, loaded.sloConfig, loaded.platformConfig);
      const app = createHttpApp(container);

      const cfgRes = await app.request('/config/platform');
      expect(cfgRes.status).toBe(200);
      const cfgBody = (await cfgRes.json()) as {
        defaultRole: string;
        defaultServiceId: string;
        objectiveBounds: { min: number; max: number; step: number };
      };
      expect(cfgBody.defaultRole).toBe('custom-operator');
      expect(cfgBody.defaultServiceId).toBe('custom-checkout-api');
      expect(cfgBody.objectiveBounds.min).toBe(0.95);

      const [inc] = await container.incidentService.replayScenario('A');
      expect(inc.serviceId).toBe('custom-checkout-api');
      expect(inc.severityReason.params?.threshold).toBe(50);
    } finally {
      if (prevSlo === undefined) delete process.env.SLO_CONFIG_PATH;
      else process.env.SLO_CONFIG_PATH = prevSlo;
      if (prevPlatform === undefined) delete process.env.PLATFORM_CONFIG_PATH;
      else process.env.PLATFORM_CONFIG_PATH = prevPlatform;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
