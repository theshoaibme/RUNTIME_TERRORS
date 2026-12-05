import { loadAppConfig } from './infrastructure/config/env';
import { createContainer } from './infrastructure/container';
import { createHttpApp } from './infrastructure/http/server';

const { env, sloConfig, platformConfig } = loadAppConfig();
const container = createContainer(env, sloConfig, platformConfig);

await container.store.init?.();
await container.hydrateConfig();

const existingIncidents = await container.store.listIncidents();
if (existingIncidents.length === 0 && !env.strictLiveMode) {
  console.log('[cha-bagan/core] Empty store detected, auto-seeding baseline scenarios A–H...');
  for (const s of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
    await container.incidentService.replayScenario(s);
  }
}

const app = createHttpApp(container);
const storageBackend = env.databaseUrl ? 'PostgreSQL' : `SQLite (${env.databasePath})`;

console.log(
  `[cha-bagan/core] API instance ${env.instanceId} listening on http://0.0.0.0:${env.port} [${storageBackend}]`
);

const shutdown = async () => {
  await container.store.close?.();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

export default {
  port: env.port,
  hostname: '0.0.0.0',
  fetch: app.fetch,
};
