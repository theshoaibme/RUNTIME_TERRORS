import { describe, expect, it } from 'bun:test';
import type { Remediation } from '../src/domain/ports';
import type { HistoryEvent } from '../src/domain/types/incident';
import { buildTestApp, jsonPost } from './helpers/telemetry-fakes';

async function approvedRollback() {
  const ctx = await buildTestApp();
  const [inc] = await ctx.container.incidentService.replayScenario('A');
  const plan = inc.plan!;
  const action = plan.actions.find((a) => a.action === 'roll_back')!;
  const approve = await ctx.app.request(
    `/incidents/${inc.id}/approvals`,
    jsonPost({ plan_id: plan.id, decision: 'approve', actor: 'platform-demo' })
  );
  expect(approve.status).toBe(200);
  const execBody = (key: string) => ({
    plan_id: plan.id,
    action_id: action.id,
    action: action.action,
    target: action.target,
    actor: 'sre-demo',
    idempotency_key: key,
  });
  return { ...ctx, inc, action, execBody };
}

describe('14C fail-closed remediation', () => {
  it('refuses to execute with 503 STORE_UNAVAILABLE when the store cannot accept writes', async () => {
    const { container, app, inc, action, execBody } = await approvedRollback();
    container.store.isWritable = async () => false;

    const res = await app.request(`/incidents/${inc.id}/actions`, jsonPost(execBody('fc-store-down')));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe('STORE_UNAVAILABLE');

    const history = await container.store.getHistory(inc.id);
    expect(history.some((h) => h.eventType === 'action_executed' || h.eventType === 'action_executing')).toBe(false);
    expect(await container.store.getIdempotencyRecord('fc-store-down')).toBeNull();
    const stored = await container.store.getIncident(inc.id);
    expect(stored?.plan?.actions.find((a) => a.id === action.id)?.status).not.toBe('executed');
    expect(container.selfTelemetry.isReadOnly()).toBe(true);
    expect(container.selfTelemetry.getDegradedReasons().map((r) => r.key)).toContain(
      'platform.degraded.storeUnwritable'
    );
  });

  it('writes the intent ahead of the side effect so a crash after execution cannot double-apply', async () => {
    const { container, app, inc, execBody } = await approvedRollback();
    const originalAppend = container.store.appendHistory.bind(container.store);
    container.store.appendHistory = async (event: HistoryEvent) => {
      if (event.eventType === 'action_executed') throw new Error('disk full');
      return originalAppend(event);
    };

    const first = await app.request(`/incidents/${inc.id}/actions`, jsonPost(execBody('fc-wal-1')));
    expect(first.status).toBe(503);
    const firstBody = (await first.json()) as { messageKey: string };
    expect(firstBody.messageKey).toBe('incident.service.actionPersistFailed');

    const history = await container.store.getHistory(inc.id);
    expect(history.some((h) => h.eventType === 'action_executing')).toBe(true);
    expect(await container.store.getIdempotencyRecord('fc-wal-1')).not.toBeNull();

    container.store.appendHistory = originalAppend;
    const retry = await app.request(`/incidents/${inc.id}/actions`, jsonPost(execBody('fc-wal-1')));
    expect(retry.status).toBe(200);
    expect(((await retry.json()) as { replayed: boolean }).replayed).toBe(true);
  });

  it('an adapter exception after write-ahead refuses the action with 502 and never re-applies on retry', async () => {
    const { container, app, inc, action, execBody } = await approvedRollback();
    const remediation = (container.incidentService as unknown as { deps: { remediation: Remediation } }).deps
      .remediation;
    const originalExecute = remediation.execute.bind(remediation);
    let calls = 0;
    remediation.execute = async () => {
      calls++;
      throw new Error('git provider timeout');
    };

    const res = await app.request(`/incidents/${inc.id}/actions`, jsonPost(execBody('fc-adapter-throw')));
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: string; messageKey: string };
    expect(body.error).toBe('REMEDIATION_FAILED');
    expect(body.messageKey).toBe('incident.service.actionExecutionFailed');

    const stored = await container.store.getIncident(inc.id);
    const storedAction = stored?.plan?.actions.find((a) => a.id === action.id);
    expect(storedAction?.status).toBe('refused');
    expect(storedAction?.refusalReason?.key).toBe('incident.service.actionExecutionFailed');
    const history = await container.store.getHistory(inc.id);
    expect(history.some((h) => h.messageKey === 'incident.service.actionExecutionFailed')).toBe(true);

    remediation.execute = originalExecute;
    const retry = await app.request(`/incidents/${inc.id}/actions`, jsonPost(execBody('fc-adapter-throw')));
    expect(((await retry.json()) as { replayed: boolean }).replayed).toBe(true);
    expect(calls).toBe(1);
  });

  it('records action_executing before action_executed on the normal path', async () => {
    const { container, app, inc, execBody } = await approvedRollback();
    const res = await app.request(`/incidents/${inc.id}/actions`, jsonPost(execBody('fc-order')));
    expect(res.status).toBe(200);
    const types = (await container.store.getHistory(inc.id)).map((h) => h.eventType);
    const executing = types.indexOf('action_executing');
    const executed = types.indexOf('action_executed');
    expect(executing).toBeGreaterThanOrEqual(0);
    expect(executed).toBeGreaterThan(executing);
  });

  it('worker defers queued outbox work while the store is unwritable and leaves it queued', async () => {
    const { container, inc, action } = await approvedRollback();
    const nowIso = new Date().toISOString();
    await container.store.enqueueOutbox({
      id: 'OUT-FC-1',
      incidentId: inc.id,
      actionId: action.id,
      planId: inc.plan!.id,
      idempotencyKey: 'fc-outbox-1',
      payload: { action: action.action, target: action.target },
      status: 'queued',
      attempts: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const isWritable = container.store.isWritable.bind(container.store);
    container.store.isWritable = async () => false;

    const deferred = await container.workerService.processOnce();
    expect(deferred.processed).toBe(false);
    const entry = (await container.store.listOutbox()).find((o) => o.id === 'OUT-FC-1');
    expect(entry?.status).toBe('queued');

    container.store.isWritable = isWritable;
    const resumed = await container.workerService.processOnce();
    expect(resumed.processed).toBe(true);
    expect(resumed.outboxId).toBe('OUT-FC-1');
  });
});
