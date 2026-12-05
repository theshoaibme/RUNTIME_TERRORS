import { loadAppConfig } from './infrastructure/config/env';
import { createContainer } from './infrastructure/container';

const { env, sloConfig, platformConfig } = loadAppConfig();
const container = createContainer(env, sloConfig, platformConfig);

await container.store.init?.();
await container.hydrateConfig();

const storageBackend = env.databaseUrl ? 'PostgreSQL' : `SQLite (${env.databasePath})`;
console.log(`[cha-bagan/worker] Started separate worker for ${env.instanceId} [${storageBackend}]`);

let isPolling = false;
let pendingWakeup = false;

async function pollLoop() {
  if (isPolling) {
    pendingWakeup = true;
    return;
  }
  isPolling = true;
  try {
    for (let i = 0; i < 10; i++) {
      const res = await container.workerService.processOnce();
      if (!res.processed) break;
    }
  } catch (err) {
    console.error('[cha-bagan/worker] Error in poll loop:', err);
  } finally {
    isPolling = false;
    if (pendingWakeup) {
      pendingWakeup = false;
      void pollLoop();
    }
  }
}

let unsubscribePush: (() => void) | undefined;
if (container.store.subscribeNotifications) {
  unsubscribePush = await container.store.subscribeNotifications('chabagan_outbox_enqueued', () => {
    void pollLoop();
  });
}

const fallbackMs = unsubscribePush ? Math.max(env.workerPollIntervalMs, 15_000) : env.workerPollIntervalMs;
const timer = setInterval(pollLoop, fallbackMs);
void pollLoop();

const shutdown = async () => {
  clearInterval(timer);
  unsubscribePush?.();
  await container.store.close?.();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
