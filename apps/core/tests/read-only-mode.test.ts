import { describe, expect, it } from 'bun:test';
import { buildTestApp, jsonPost } from './helpers/telemetry-fakes';

interface ReadOnlyBody {
  error: string;
  messageKey: string;
  degradedReasons: Array<{ key: string; since: string; message: string }>;
}

async function failAllMetricsPaths(container: Awaited<ReturnType<typeof buildTestApp>>['container']) {
  for (let i = 0; i < 2; i++) await container.telemetry.queryMetrics({ scenarioId: 'A' });
}

describe('14C clearly labelled read-only degraded mode', () => {
  it('turns on when both live metrics paths fail and blocks every guarded write with READ_ONLY_MODE', async () => {
    const { container, app } = await buildTestApp({ liveTelemetry: true });
    await failAllMetricsPaths(container);
    expect(container.selfTelemetry.isReadOnly()).toBe(true);

    const guardedWrites: Array<[string, unknown]> = [
      ['/incidents/INC-A/actions', { plan_id: 'P', action_id: 'A', action: 'roll_back', target: 't', actor: 'x', idempotency_key: 'k' }],
      ['/incidents/INC-A/approvals', { plan_id: 'P', decision: 'approve', actor: 'x' }],
      ['/incidents/INC-A/self-rollback', { actor: 'x' }],
      ['/incidents/INC-A/agent/run', {}],
      ['/api/incidents/INC-A/closure', { actor: 'x' }],
      ['/emulate', { serviceId: 'edge-gateway', errorRatePct: 5, latencyP99Ms: 400 }],
    ];
    for (const [path, body] of guardedWrites) {
      const res = await app.request(path, jsonPost(body));
      expect(res.status).toBe(503);
      const json = (await res.json()) as ReadOnlyBody;
      expect(json.error).toBe('READ_ONLY_MODE');
      expect(json.messageKey).toBe('error.readOnlyMode');
      expect(json.degradedReasons.map((r) => r.key)).toContain('telemetry.degraded.allMetricsPathsDown');
    }
  });

  it('keeps reads available and labels the mode on /readyz, /alerts and /metrics', async () => {
    const { container, app } = await buildTestApp({ liveTelemetry: true });
    await failAllMetricsPaths(container);

    expect((await app.request('/incidents')).status).toBe(200);
    expect((await app.request('/services')).status).toBe(200);

    const ready = (await (await app.request('/readyz')).json()) as { readOnly: boolean };
    expect(ready.readOnly).toBe(true);

    const alerts = (await (await app.request('/alerts?lang=bn')).json()) as {
      platform: { readOnly: boolean; degradedReasons: Array<{ key: string; since: string; message: string }> };
    };
    expect(alerts.platform.readOnly).toBe(true);
    const reason = alerts.platform.degradedReasons.find((r) => r.key === 'telemetry.degraded.allMetricsPathsDown');
    expect(reason?.since).toBeTruthy();
    expect(reason?.message).not.toBe(reason?.key);

    const metrics = await (await app.request('/metrics')).text();
    expect(metrics).toContain('cha_bagan_read_only_mode 1');
  });

  it('leaves read-only mode on its own once the store recovers', async () => {
    const { container, app } = await buildTestApp();
    const isWritable = container.store.isWritable.bind(container.store);
    container.store.isWritable = async () => false;
    await container.incidentService.remediationGate.probe();
    expect(container.selfTelemetry.isReadOnly()).toBe(true);

    const blocked = await app.request('/incidents/INC-A/reopen', jsonPost({ actor: 'x', reason: 'r' }));
    expect(((await blocked.json()) as ReadOnlyBody).error).toBe('READ_ONLY_MODE');

    container.store.isWritable = isWritable;
    const after = await app.request('/incidents/INC-A/reopen', jsonPost({ actor: 'x', reason: 'r' }));
    expect(((await after.json()) as { error?: string }).error).not.toBe('READ_ONLY_MODE');
    expect(container.selfTelemetry.isReadOnly()).toBe(false);
  });

  it('switching back to fixture telemetry clears the telemetry read-only cause', async () => {
    const { container, app } = await buildTestApp({ liveTelemetry: true });
    await failAllMetricsPaths(container);
    expect(container.selfTelemetry.isReadOnly()).toBe(true);

    const res = await app.request('/adapter-switch', jsonPost({ metrics: 'fixture' }));
    expect(res.status).toBe(200);
    expect(container.selfTelemetry.isReadOnly()).toBe(false);
  });
});
