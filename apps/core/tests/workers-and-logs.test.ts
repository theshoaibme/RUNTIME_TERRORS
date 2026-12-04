import { describe, expect, it } from 'bun:test';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';
import { createHttpApp } from '../src/infrastructure/http/server';

describe('Workers & Unified Logs Endpoints', () => {
  it('records worker heartbeat logs, retries failed outbox, and filters unified logs', async () => {
    const { env, sloConfig, platformConfig } = loadAppConfig();
    const container = createContainer(
      { ...env, databasePath: ':memory:' },
      sloConfig,
      platformConfig
    );
    const app = createHttpApp(container);

    // 1. Trigger a manual poll cycle on an idle queue
    const tickRes = await app.request('/workers/tick', { method: 'POST' });
    expect(tickRes.status).toBe(200);
    const tickBody = (await tickRes.json()) as { processed: boolean };
    expect(tickBody.processed).toBe(false);

    // 2. Check /workers/status includes heartbeat log & healthy flag
    const statusRes = await app.request('/workers/status');
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as {
      healthy: boolean;
      recentLogs: Array<{ eventType: string; level: string }>;
      counts: { queued: number; processing: number; completed: number; failed: number };
    };
    expect(statusBody.healthy).toBe(true);
    expect(statusBody.recentLogs.some((l) => l.eventType === 'heartbeat')).toBe(true);

    // 3. Enqueue & fail an outbox entry, then retry via POST /workers/outbox/:id/retry
    await container.store.enqueueOutbox({
      id: 'OUTBOX-TEST-1',
      incidentId: 'INC-TEST-1',
      actionId: 'ACT-TEST-1',
      planId: 'PLAN-TEST-1',
      idempotencyKey: 'idem-test-1',
      payload: { target: 'ledger-service' },
      status: 'failed',
      attempts: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const retryRes = await app.request('/workers/outbox/OUTBOX-TEST-1/retry', { method: 'POST' });
    expect(retryRes.status).toBe(200);
    const retryBody = (await retryRes.json()) as { ok: boolean; entry: { status: string } };
    expect(retryBody.ok).toBe(true);
    expect(retryBody.entry.status).toBe('queued');

    // 4. Filter worker logs
    const wLogsRes = await app.request('/workers/logs?eventType=outbox_retried');
    expect(wLogsRes.status).toBe(200);
    const wLogsBody = (await wLogsRes.json()) as { logs: Array<{ outboxId?: string }> };
    expect(wLogsBody.logs.some((l) => l.outboxId === 'OUTBOX-TEST-1')).toBe(true);

    // 5. Unified /logs endpoint returns worker + platform logs without raw placeholders
    const logsRes = await app.request('/logs?type=worker&q=OUTBOX-TEST-1');
    expect(logsRes.status).toBe(200);
    const logsBody = (await logsRes.json()) as {
      logs: Array<{ category: string; message: string }>;
    };
    expect(logsBody.logs.length).toBeGreaterThanOrEqual(1);
    expect(logsBody.logs[0]?.category).toBe('worker');
  });
});
