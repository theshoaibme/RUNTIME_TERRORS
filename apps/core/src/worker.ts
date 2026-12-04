import { loadAppConfig } from './infrastructure/config/env';
import { createContainer } from './infrastructure/container';

const { env, sloConfig, platformConfig } = loadAppConfig();
const container = createContainer(env, sloConfig, platformConfig);

console.log(`[cha-bagan/worker] Started separate worker for ${env.instanceId}`);

async function pollLoop() {
  try {
    await container.workerService.processOnce();
  } catch (err) {
    console.error('[cha-bagan/worker] Error in poll loop:', err);
  }
}

setInterval(pollLoop, env.workerPollIntervalMs);
pollLoop();
