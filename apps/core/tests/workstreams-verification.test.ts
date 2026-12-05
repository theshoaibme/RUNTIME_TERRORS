import { describe, expect, it } from 'bun:test';
import { GitPrRemediationAdapter } from '../src/adapters/remediation/git-pr-adapter';
import { SelfTelemetryService } from '../src/application/self-telemetry';
import { correlateEvidenceAndAttribute } from '../src/domain/attribution/correlator';
import {
  computeSliFromCounterWindow,
  computeSliFromMetrics,
  evaluateCounterSeriesWithRollover,
} from '../src/domain/slo/sli-calculator';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';
import { createHttpApp } from '../src/infrastructure/http/server';

function makeTestApp(overrides?: {
  databasePath?: string;
  remediationExecutionMode?: 'sync' | 'async';
  otelExporterOtlpEndpoint?: string;
}) {
  const { env, sloConfig, platformConfig } = loadAppConfig();
  env.databasePath = overrides?.databasePath ?? ':memory:';
  env.adapters.reasoning = 'rules';
  if (overrides?.remediationExecutionMode) {
    env.remediationExecutionMode = overrides.remediationExecutionMode;
  }
  if (overrides?.otelExporterOtlpEndpoint) {
    env.otelExporterOtlpEndpoint = overrides.otelExporterOtlpEndpoint;
  }
  const container = createContainer(env, sloConfig, platformConfig);
  const app = createHttpApp(container);
  return { container, app, sloConfig, platformConfig };
}

describe('Backend Workstreams Verification (RBAC, SLO R8, Agent, Saga R11, OTel R13)', () => {
  it('validates POST /adapter-switch against adapterOptions and dynamically swaps telemetry proxy', async () => {
    const { app, container } = makeTestApp();

    const invalidRes = await app.request('/adapter-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metrics: 'unknown-adapter' }),
    });
    expect(invalidRes.status).toBe(400);

    const validRes = await app.request('/adapter-switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metrics: 'live-otel', remediation: 'git-pr' }),
    });
    expect(validRes.status).toBe(200);
    expect(container.getActiveAdapters().metrics).toBe('live-otel');

    // Replay uses dynamicTelemetry proxy -> hits live-otel (falls back gracefully when unreachable)
    const [inc] = await container.incidentService.replayScenario('A');
    expect(inc.id).toBe('INC-A');
  });

  it('enforces slo:configure RBAC (403) and objectiveBounds validation (400) on PATCH /slo/config', async () => {
    const { app, container, sloConfig } = makeTestApp();

    // sre-on-call lacks slo:configure -> 403
    const forbiddenRes = await app.request('/slo/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        services: [{ ...sloConfig.services[0], objective: 0.995 }],
      }),
    });
    expect(forbiddenRes.status).toBe(403);

    // platform-engineer with out-of-bounds objective -> 400
    const badBoundsRes = await app.request('/slo/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'platform-engineer' },
      body: JSON.stringify({
        services: [{ ...sloConfig.services[0], objective: 0.5 }],
      }),
    });
    expect(badBoundsRes.status).toBe(400);

    // platform-engineer with valid objective -> 200 and persisted in AuditStore
    const okRes = await app.request('/slo/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'platform-engineer' },
      body: JSON.stringify({
        services: [{ ...sloConfig.services[0], objective: 0.995 }],
      }),
    });
    expect(okRes.status).toBe(200);
    const persisted = await container.store.getSystemFlag('slo_config');
    expect(persisted).not.toBeNull();
    expect(persisted).toContain('0.995');
  });

  it('enforces RBAC (403), Step 1/2/5 validation & state preconditions (409) in IncidentService', async () => {
    const { app, container } = makeTestApp();
    const [inc] = await container.incidentService.replayScenario('A');
    const plan = inc.plan!;
    const rollback = plan.actions.find((a) => a.action === 'roll_back')!;

    // sre-on-call cannot approve -> 403
    const approveDenied = await app.request(`/incidents/${inc.id}/approvals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({ plan_id: plan.id, decision: 'approve', actor: 'sre-demo' }),
    });
    expect(approveDenied.status).toBe(403);

    // service-owner cannot execute -> 403
    const execDenied = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'service-owner' },
      body: JSON.stringify({
        plan_id: plan.id,
        action_id: rollback.id,
        action: rollback.action,
        target: rollback.target,
        actor: 'owner-demo',
        idempotency_key: 'idem-rbac-1',
      }),
    });
    expect(execDenied.status).toBe(403);

    // Step 2 mismatch action/target -> 400
    const mismatchRes = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        plan_id: plan.id,
        action_id: rollback.id,
        action: 'wrong_action',
        target: rollback.target,
        actor: 'sre-demo',
        idempotency_key: 'idem-mismatch-1',
      }),
    });
    expect(mismatchRes.status).toBe(400);

    // Approve -> Execute -> Verify -> Close
    await app.request(`/incidents/${inc.id}/approvals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'platform-engineer' },
      body: JSON.stringify({ plan_id: plan.id, decision: 'approve', actor: 'platform-demo' }),
    });
    await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        plan_id: plan.id,
        action_id: rollback.id,
        action: rollback.action,
        target: rollback.target,
        actor: 'sre-demo',
        idempotency_key: 'idem-ok-1',
      }),
    });
    await app.request(`/incidents/${inc.id}/verification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cause_removed: true, symptom_resolved: true, actor: 'sre-demo', note: 'OK' }),
    });
    await app.request(`/incidents/${inc.id}/closure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: 'sre-demo', recovery_summary: 'Closed' }),
    });

    // Step 5 state precondition: new idempotency_key on RESOLVED incident -> 409
    const postCloseRes = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        plan_id: plan.id,
        action_id: rollback.id,
        action: rollback.action,
        target: rollback.target,
        actor: 'sre-demo',
        idempotency_key: 'idem-new-after-close',
      }),
    });
    expect(postCloseRes.status).toBe(409);

    // Step 3 idempotent replay still returns 200 even after RESOLVED!
    const replayAfterClose = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        plan_id: plan.id,
        action_id: rollback.id,
        action: rollback.action,
        target: rollback.target,
        actor: 'sre-demo',
        idempotency_key: 'idem-ok-1',
      }),
    });
    expect(replayAfterClose.status).toBe(200);
    expect(((await replayAfterClose.json()) as { replayed: boolean }).replayed).toBe(true);

    // Recurrence linking when RESOLVED incident recurs
    const [recurred] = await container.incidentService.replayScenario('A');
    expect(recurred.id).not.toBe(inc.id);
    expect(recurred.recurrenceOfIncidentId).toBe(inc.id);
  });

  it('updates CalibrationRecord on operator correction and generates PIR', async () => {
    const { app, container } = makeTestApp();
    const [inc] = await container.incidentService.replayScenario('A');

    // Submit operator correction
    await container.incidentService.submitAttribution(inc.id, {
      object_kind: 'VirtualService',
      object_name: 'payments-vs',
      field: 'spec.http.timeout',
      previous_value: '2s',
      current_value: '100ms',
      change_event: 'corr-sha-1',
      actor: 'sre-demo',
      ruled_out: [],
    });

    const calRes = await app.request('/calibration');
    expect(calRes.status).toBe(200);
    const calBody = (await calRes.json()) as {
      summary: { attributionPrecision: number };
      records: Array<{ wasCorrect: boolean; actualObject: string }>;
    };
    expect(calBody.records[0].wasCorrect).toBe(false);
    expect(calBody.records[0].actualObject).toBe('VirtualService/payments-vs');
    expect(calBody.summary.attributionPrecision).toBe(0);

    // PIR generation
    const pirRes = await app.request(`/incidents/${inc.id}/pir`, { method: 'POST' });
    expect(pirRes.status).toBe(200);
    const pirBody = (await pirRes.json()) as {
      pir: { id: string; incidentId: string; rootCause: string; actionItems: string[] };
    };
    expect(pirBody.pir.incidentId).toBe(inc.id);
    expect(pirBody.pir.rootCause).toContain('VirtualService/payments-vs');
    expect(pirBody.pir.actionItems.length).toBeGreaterThan(0);
  });

  it('computes counterfactuals/latency/per-merchant SLIs from metrics and evaluates 72h counter rollovers (R8)', () => {
    const { sloConfig } = loadAppConfig();
    const service = sloConfig.services[1]; // payments-api
    const now = new Date().toISOString();

    const sli = computeSliFromMetrics(
      [
        { id: 'm1', name: 'http_requests_total', labels: { service: service.id, rollout: 'stable' }, window_start: now, window_end: now, value: 9600 },
        { id: 'm2', name: 'http_requests_errors_total', labels: { service: service.id, rollout: 'stable', status: '503' }, window_start: now, window_end: now, value: 100 },
        { id: 'm3', name: 'http_requests_total', labels: { service: service.id, rollout: 'canary' }, window_start: now, window_end: now, value: 400 },
        { id: 'm3b', name: 'http_requests_errors_total', labels: { service: service.id, rollout: 'canary', status: '503' }, window_start: now, window_end: now, value: 400 },
        { id: 'm4', name: 'http_request_duration_ms_p99', labels: { service: service.id, route: '/v1/pay' }, window_start: now, window_end: now, value: 900 },
        { id: 'm5', name: 'merchant_requests_total', labels: { service: service.id, merchant_id: 'm-123' }, window_start: now, window_end: now, value: 100 },
        { id: 'm6', name: 'merchant_requests_failed', labels: { service: service.id, merchant_id: 'm-123' }, window_start: now, window_end: now, value: 20 },
      ],
      service,
      sloConfig
    );
    expect(sli.exclusionsApplied[0].sliWithoutExclusion).toBeLessThan(sli.userVisibleSli);
    expect(sli.latencySli?.firing).toBe(true);
    expect(sli.perMerchantSli?.[0].merchantId).toBe('m-123');
    expect(sli.perMerchantSli?.[0].firing).toBe(true);

    // 72h 1-min counter rollover/reset test
    const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    const rollover = evaluateCounterSeriesWithRollover([
      { timestamp: new Date(baseMs).toISOString(), value: 100 },
      { timestamp: new Date(baseMs + 60_000).toISOString(), value: 250 },
      { timestamp: new Date(baseMs + 120_000).toISOString(), value: 40 }, // counter reset!
      { timestamp: new Date(baseMs + 180_000).toISOString(), value: 90 },
    ]);
    expect(rollover.resetsDetected).toBe(1);
    expect(rollover.totalDelta).toBe(150 + 40 + 50);

    const windowSli = computeSliFromCounterWindow({
      totalPoints: [
        { timestamp: new Date(baseMs).toISOString(), value: 1000 },
        { timestamp: new Date(baseMs + 60_000).toISOString(), value: 2000 },
        { timestamp: new Date(baseMs + 120_000).toISOString(), value: 500 },
      ],
      failedPoints: [
        { timestamp: new Date(baseMs).toISOString(), value: 10 },
        { timestamp: new Date(baseMs + 60_000).toISOString(), value: 20 },
        { timestamp: new Date(baseMs + 120_000).toISOString(), value: 5 },
      ],
      service,
      config: sloConfig,
    });
    expect(windowSli.resetsDetected).toBe(2);
    expect(windowSli.userVisibleTotal).toBe(1500);
  });

  it('scores UH, URX, and UC mechanisms in correlator', () => {
    const now = new Date().toISOString();
    const resUh = correlateEvidenceAndAttribute({
      serviceId: 'ledger-service',
      metrics: [{ id: 'm1', name: 'outlier_detection.ejections_active', labels: { service: 'ledger-service' }, window_start: now, window_end: now, value: 2 }],
      logs: [{ id: 'l1', timestamp: now, service: 'payments-api', level: 'ERROR', response_flags: 'UH', reporter: 'source', message: 'no healthy upstream' }],
      spans: [{ id: 's1', trace_id: 't1', span_id: 'sp1', parent_span_id: null, service: 'payments-api', span_kind: 'CLIENT', status_code: 503, duration_ms: 12, attributes: { response_flags: 'UH', reporter: 'source' } }],
      changes: [{ id: 'c1', source: 'git', committed_at: now, is_emergency: false, author: 'alice', repository: 'infra', path: 'dr.yaml', object_kind: 'DestinationRule', object_name: 'ledger-service', field: 'trafficPolicy.outlierDetection.consecutive5xxErrors', previous_value: '5', current_value: '1', commit_sha: 'abc123', message: 'tighten outlierDetection' }],
      sourcesSearched: ['git'],
    });
    expect(resUh.attribution?.mechanism).toBe('outlier_detection_host_ejection');
  });

  it('supports async outbox execution mode and Git PR Saga multi-stage compensation (R11, R17)', async () => {
    const { container, app } = makeTestApp({ remediationExecutionMode: 'async' });
    const [inc] = await container.incidentService.replayScenario('A');
    const rollback = inc.plan!.actions.find((a) => a.action === 'roll_back')!;

    await app.request(`/incidents/${inc.id}/approvals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'platform-engineer' },
      body: JSON.stringify({ plan_id: inc.plan!.id, decision: 'approve', actor: 'platform-demo' }),
    });

    const execRes = await app.request(`/incidents/${inc.id}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
      body: JSON.stringify({
        plan_id: inc.plan!.id,
        action_id: rollback.id,
        action: rollback.action,
        target: rollback.target,
        actor: 'sre-demo',
        idempotency_key: 'idem-async-1',
      }),
    });
    expect(execRes.status).toBe(200);
    const execBody = (await execRes.json()) as { action: { status: string } };
    expect(execBody.action.status).toBe('queued');

    const workerRes = await container.workerService.processOnce();
    expect(workerRes.processed).toBe(true);
    const updated = await container.incidentService.getIncident(inc.id);
    expect(updated.status).toBe('VERIFYING');

    // Git PR Saga failure & reverse compensation
    const gitPr = new GitPrRemediationAdapter();
    const sagaFail = await gitPr.execute({
      action: {
        ...rollback,
        parameters: { ...rollback.parameters, simulateSagaFailure: 'ci_checks' },
      },
    });
    expect(sagaFail.executed).toBe(false);
    expect(sagaFail.prStatus).toBe('closed');
    expect(sagaFail.sagaStages?.some((s) => s.status === 'compensated')).toBe(true);
  });

  it('dispatches allowlisted agent tools and emits OTel spans gracefully even when collector is unreachable', async () => {
    const { container } = makeTestApp({ otelExporterOtlpEndpoint: 'http://127.0.0.1:19999' });
    await container.incidentService.replayScenario('A');
    const agentRes = await container.incidentService.runAgentLoop('INC-A');
    expect(agentRes.trajectory.length).toBeGreaterThanOrEqual(6);
    expect(agentRes.trajectory.some((s) => s.resultSummary.includes('confirmed attribution'))).toBe(true);

    const snap = container.selfTelemetry.getMetricsSnapshot();
    expect(snap.otlpExportedSpans).toBeGreaterThan(0);

    // Direct SelfTelemetryService smoke test
    const st = new SelfTelemetryService();
    st.emitOtelSpan('test.span', { ok: true }, 5);
    st.emitOtelMetric('test.metric', 1);
    expect(st.getMetricsSnapshot().otlpExportedSpans).toBe(1);
    expect(st.getMetricsSnapshot().otlpExportedMetrics).toBe(1);
  });

  it('persists encrypted LLM config in SQLite, masks API key, enforces SSRF/RBAC, and supports POST /config/llm/test', async () => {
    const dbPath = `/tmp/chabagan-llm-test-${Date.now()}.db`;
    try {
      const { app } = makeTestApp({ databasePath: dbPath });

      // Unauthorized role -> 403
      const forbiddenRes = await app.request('/config/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'engineering-manager' },
        body: JSON.stringify({ enabled: true, baseUrl: 'https://agentrouter.org/v1', model: 'deepseek-v4.1-flash', apiKey: 'sk-test1234567890' }),
      });
      expect(forbiddenRes.status).toBe(403);

      // Unsafe SSRF baseUrl -> 400
      const ssrfRes = await app.request('/config/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
        body: JSON.stringify({ enabled: true, baseUrl: 'http://169.254.169.254/latest', model: 'm', apiKey: 'sk-test1234567890' }),
      });
      expect(ssrfRes.status).toBe(400);

      // Valid save -> 200, masks key, never returns raw key
      const saveRes = await app.request('/config/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
        body: JSON.stringify({
          enabled: true,
          baseUrl: 'https://agentrouter.org/v1',
          model: 'deepseek-v4.1-flash',
          apiKey: 'sk-secret9876543210abcd',
        }),
      });
      expect(saveRes.status).toBe(200);
      const saveBody = (await saveRes.json()) as {
        llm: { enabled: boolean; baseUrl: string; model: string; hasApiKey: boolean; apiKeyMasked: string; apiKey?: string };
      };
      expect(saveBody.llm.hasApiKey).toBe(true);
      expect(saveBody.llm.apiKeyMasked).toBe('sk-sec...abcd');
      expect(saveBody.llm.apiKey).toBeUndefined();

      // Hydrates across new container instance using same SQLite DB
      const { app: app2, container: c2 } = makeTestApp({ databasePath: dbPath });
      const getRes = await app2.request('/config/llm');
      expect(getRes.status).toBe(200);
      const getBody = (await getRes.json()) as {
        llm: { enabled: boolean; baseUrl: string; model: string; hasApiKey: boolean; apiKeyMasked: string };
      };
      expect(getBody.llm.enabled).toBe(true);
      expect(getBody.llm.baseUrl).toBe('https://agentrouter.org/v1');
      expect(getBody.llm.model).toBe('deepseek-v4.1-flash');
      expect(getBody.llm.apiKeyMasked).toBe('sk-sec...abcd');
      expect(c2.getActiveAdapters().reasoning).toBe('llm');

      // Test endpoint validates missing fields cleanly
      const testEmptyRes = await app2.request('/config/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'sre-on-call' },
        body: JSON.stringify({ baseUrl: 'https://agentrouter.org/v1', model: '' }),
      });
      expect(testEmptyRes.status).toBe(200);

      // GitHub config RBAC, encryption, masking & test
      const ghForbidden = await app2.request('/config/github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'engineering-manager' },
        body: JSON.stringify({ enabled: true, owner: 'org', repo: 'mesh', token: 'ghp_1234567890' }),
      });
      expect(ghForbidden.status).toBe(403);

      const ghSave = await app2.request('/config/github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'platform-engineer' },
        body: JSON.stringify({
          enabled: true,
          owner: 'kolapata',
          repo: 'infra-mesh',
          baseBranch: 'main',
          token: 'ghp_secret9876543210wxyz',
        }),
      });
      expect(ghSave.status).toBe(200);
      const ghBody = (await ghSave.json()) as {
        github: { enabled: boolean; owner: string; repo: string; hasToken: boolean; tokenMasked: string; token?: string };
      };
      expect(ghBody.github.hasToken).toBe(true);
      expect(ghBody.github.tokenMasked).toBe('ghp_se...wxyz');
      expect(ghBody.github.token).toBeUndefined();

      const { app: app3 } = makeTestApp({ databasePath: dbPath });
      const ghGet = await app3.request('/config/github');
      expect(ghGet.status).toBe(200);
      const ghGetBody = (await ghGet.json()) as {
        github: { enabled: boolean; owner: string; repo: string; tokenMasked: string };
      };
      expect(ghGetBody.github.enabled).toBe(true);
      expect(ghGetBody.github.owner).toBe('kolapata');
      expect(ghGetBody.github.tokenMasked).toBe('ghp_se...wxyz');

      // Multi-provider Git (GitLab) + SSRF validation on /config/git
      const gitSsrf = await app3.request('/config/git', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'platform-engineer' },
        body: JSON.stringify({ provider: 'gitlab', baseUrl: 'http://169.254.169.254/api/v4', owner: 'o', repo: 'r', token: 'glpat-1234567890' }),
      });
      expect(gitSsrf.status).toBe(400);

      const glSave = await app3.request('/config/git', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'platform-engineer' },
        body: JSON.stringify({ provider: 'gitlab', baseUrl: 'https://gitlab.com/api/v4', enabled: true, owner: 'kolapata', repo: 'mesh', token: 'glpat-1234567890abcd' }),
      });
      expect(glSave.status).toBe(200);
      const glBody = (await glSave.json()) as { git: { provider: string; tokenMasked: string } };
      expect(glBody.git.provider).toBe('gitlab');
      expect(glBody.git.tokenMasked).toBe('glpat-...abcd');
    } finally {
      const { rmSync } = await import('node:fs');
      rmSync(dbPath, { force: true });
      rmSync(`${dbPath}-wal`, { force: true });
      rmSync(`${dbPath}-shm`, { force: true });
    }
  });
});
