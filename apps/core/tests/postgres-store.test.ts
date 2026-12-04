import { describe, expect, it } from 'bun:test';
import { PostgresAuditStore } from '../src/adapters/persistence/postgres-audit-store';
import { SqliteAuditStore } from '../src/adapters/persistence/sqlite-audit-store';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';

describe('PostgreSQL Adapter & Dual-Mode Container Selection', () => {
  it('selects SqliteAuditStore when DATABASE_URL is unset and PostgresAuditStore when DATABASE_URL is set', () => {
    const { env, sloConfig, platformConfig } = loadAppConfig();

    const sqliteContainer = createContainer(
      { ...env, databaseUrl: undefined, databasePath: ':memory:' },
      sloConfig,
      platformConfig
    );
    expect(sqliteContainer.store).toBeInstanceOf(SqliteAuditStore);

    const pgContainer = createContainer(
      { ...env, databaseUrl: 'postgresql://chabagan:chabagan@localhost:5432/chabagan' },
      sloConfig,
      platformConfig
    );
    expect(pgContainer.store).toBeInstanceOf(PostgresAuditStore);
  });

  it('exposes full AuditStore contract methods on PostgresAuditStore', () => {
    const pg = new PostgresAuditStore('postgresql://chabagan:chabagan@localhost:5432/chabagan');
    expect(typeof pg.init).toBe('function');
    expect(typeof pg.close).toBe('function');
    expect(typeof pg.isHealthy).toBe('function');
    expect(typeof pg.claimNextOutbox).toBe('function');
    expect(typeof pg.appendWorkerLog).toBe('function');
    expect(typeof pg.listWorkerLogs).toBe('function');
    expect(typeof pg.getPersistedLlmConfig).toBe('function');
    expect(typeof pg.savePersistedLlmConfig).toBe('function');
    expect(typeof pg.getPersistedGitHubConfig).toBe('function');
    expect(typeof pg.savePersistedGitHubConfig).toBe('function');
  });
});
