import { loadAppConfig } from './infrastructure/config/env';
import { createContainer } from './infrastructure/container';

const { env, sloConfig, platformConfig } = loadAppConfig();
const container = createContainer(env, sloConfig, platformConfig);

await container.store.init?.();
await container.hydrateConfig();

const storageBackend = env.databaseUrl ? 'PostgreSQL' : `SQLite (${env.databasePath})`;
console.log(`[cha-bagan/worker] Started separate worker for ${env.instanceId} [${storageBackend}]`);

async function pollLoop() {
  try {
    await container.workerService.processOnce();
  } catch (err) {
    console.error('[cha-bagan/worker] Error in poll loop:', err);
  }
}

const timer = setInterval(pollLoop, env.workerPollIntervalMs);
void pollLoop();

const shutdown = async () => {
  clearInterval(timer);
  await container.store.close?.();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
