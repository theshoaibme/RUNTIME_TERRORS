import { SCENARIO_CATALOG } from '../adapters/fixtures/fixture-generator';
import { loadAppConfig } from '../infrastructure/config/env';
import { createContainer } from '../infrastructure/container';

async function seed() {
  const { env, sloConfig, platformConfig } = loadAppConfig();
  const container = createContainer(env, sloConfig, platformConfig);
  await container.store.init?.();

  const target = env.databaseUrl ? 'PostgreSQL (DATABASE_URL)' : env.databasePath;
  console.log(`[seed] Seeding baseline scenarios (catalog: ${SCENARIO_CATALOG.length}) into ${target}...`);
  await container.store.resetAll();

  for (const s of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
    await container.incidentService.replayScenario(s);
  }
  console.log('[seed] Baseline scenarios A–H seeded. Advanced scenarios I–R available on demand.');
  await container.store.close?.();
}

seed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});
