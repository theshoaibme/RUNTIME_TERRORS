import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import postgres, { type Sql } from 'postgres';
import type { AuditStore } from '../../domain/ports';
import type {
  AgentTrajectoryStep,
  CalibrationRecord,
  HistoryEvent,
  Incident,
  OperatorCorrection,
  OutboxEntry,
  VerificationRecord,
  WorkerLogEntry,
} from '../../domain/types/incident';
import type { Severity } from '../../domain/types/services';
import type { TelemetryBundle } from '../../domain/types/telemetry';

function shouldUseSsl(connectionString: string): boolean {
  if (process.env.DATABASE_SSL === 'false') return false;
  if (process.env.DATABASE_SSL === 'true') return true;
  if (connectionString.includes('sslmode=disable')) return false;
  if (connectionString.includes('sslmode=require')) return true;
  return (
    !connectionString.includes('localhost') &&
    !connectionString.includes('127.0.0.1') &&
    !connectionString.includes('@postgres:')
  );
}

export interface PgPoolOptions {
  max?: number;
  idleTimeoutSec?: number;
  connectTimeoutSec?: number;
}

export class PostgresAuditStore implements AuditStore {
  private readonly sql: Sql;
  private initialized = false;

  constructor(connectionString: string, poolOptions?: PgPoolOptions) {
    this.sql = postgres(connectionString, {
      max: poolOptions?.max ?? 20,
      idle_timeout: poolOptions?.idleTimeoutSec ?? 20,
      connect_timeout: poolOptions?.connectTimeoutSec ?? 10,
      ssl: shouldUseSsl(connectionString) ? 'require' : false,
    });
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    await this.sql.unsafe(`
      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY,
        scenario_id TEXT NOT NULL,
        service_id TEXT NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_incidents_updated ON incidents(updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_pg_incidents_status_updated ON incidents(status, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_pg_incidents_severity_updated ON incidents(severity, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_pg_incidents_service_updated ON incidents(service_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS telemetry_bundles (
        scenario_id TEXT PRIMARY KEY,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS history_events (
        id TEXT PRIMARY KEY,
        entity_id TEXT NOT NULL,
        incident_id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_history_entity ON history_events(entity_id);
      CREATE INDEX IF NOT EXISTS idx_pg_history_incident ON history_events(incident_id);
      CREATE INDEX IF NOT EXISTS idx_pg_history_ts ON history_events(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_pg_history_entity_ts ON history_events(entity_id, timestamp ASC);
      CREATE INDEX IF NOT EXISTS idx_pg_history_incident_ts ON history_events(incident_id, timestamp ASC);
      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key TEXT PRIMARY KEY,
        status_code INTEGER NOT NULL,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_idempotency_created ON idempotency_keys(created_at);
      CREATE TABLE IF NOT EXISTS outbox (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        action_id TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_outbox_status_created ON outbox(status, created_at ASC);
      CREATE INDEX IF NOT EXISTS idx_pg_outbox_incident ON outbox(incident_id);
      CREATE INDEX IF NOT EXISTS idx_pg_outbox_created ON outbox(created_at DESC);
      CREATE TABLE IF NOT EXISTS worker_logs (
        id TEXT PRIMARY KEY,
        worker_id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        level TEXT NOT NULL,
        event_type TEXT NOT NULL,
        incident_id TEXT,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_worker_logs_ts ON worker_logs(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_pg_worker_logs_event ON worker_logs(event_type);
      CREATE INDEX IF NOT EXISTS idx_pg_worker_logs_incident_ts ON worker_logs(incident_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_pg_worker_logs_level_ts ON worker_logs(level, timestamp DESC);
      CREATE TABLE IF NOT EXISTS trajectories (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        step_number INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_traj_incident ON trajectories(incident_id, step_number ASC);
      CREATE TABLE IF NOT EXISTS calibrations (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_calibrations_incident ON calibrations(incident_id);
      CREATE TABLE IF NOT EXISTS corrections (
        id TEXT PRIMARY KEY,
        service_id TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_pg_corrections_service ON corrections(service_id);
      CREATE TABLE IF NOT EXISTS system_flags (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    this.initialized = true;
  }

  async close(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.sql`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  async isWritable(): Promise<boolean> {
    try {
      await this.setSystemFlag('store_write_probe_ms', String(Date.now()));
      return true;
    } catch {
      return false;
    }
  }

  async saveTelemetryBundle(bundle: TelemetryBundle): Promise<void> {
    const json = JSON.stringify(bundle);
    await this.sql`
      INSERT INTO telemetry_bundles (scenario_id, data_json)
      VALUES (${bundle.scenarioId}, ${json})
      ON CONFLICT (scenario_id) DO UPDATE SET data_json = EXCLUDED.data_json
    `;
  }

  async getTelemetryBundle(scenarioId: string): Promise<TelemetryBundle | null> {
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM telemetry_bundles WHERE scenario_id = ${scenarioId} LIMIT 1
    `;
    return rows[0] ? (JSON.parse(rows[0].data_json) as TelemetryBundle) : null;
  }

  async saveIncident(incident: Incident): Promise<void> {
    const json = JSON.stringify(incident);
    await this.sql`
      INSERT INTO incidents (id, scenario_id, service_id, severity, status, updated_at, data_json)
      VALUES (${incident.id}, ${incident.scenarioId}, ${incident.serviceId}, ${incident.severity}, ${incident.status}, ${incident.updatedAt}, ${json})
      ON CONFLICT (id) DO UPDATE SET
        scenario_id = EXCLUDED.scenario_id,
        service_id = EXCLUDED.service_id,
        severity = EXCLUDED.severity,
        status = EXCLUDED.status,
        updated_at = EXCLUDED.updated_at,
        data_json = EXCLUDED.data_json
    `;
  }

  async getIncident(id: string): Promise<Incident | null> {
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM incidents WHERE id = ${id} LIMIT 1
    `;
    return rows[0] ? (JSON.parse(rows[0].data_json) as Incident) : null;
  }

  async listIncidents(filter?: {
    severity?: Severity;
    status?: string;
    service?: string;
  }): Promise<Incident[]> {
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM incidents
      WHERE (${filter?.severity ?? null}::text IS NULL OR severity = ${filter?.severity ?? null})
        AND (${filter?.status ?? null}::text IS NULL OR status = ${filter?.status ?? null})
        AND (${filter?.service ?? null}::text IS NULL OR service_id = ${filter?.service ?? null})
      ORDER BY updated_at DESC
    `;
    return rows.map((r) => JSON.parse(r.data_json) as Incident);
  }

  async appendHistory(event: HistoryEvent): Promise<void> {
    const json = JSON.stringify(event);
    await this.sql`
      INSERT INTO history_events (id, entity_id, incident_id, timestamp, data_json)
      VALUES (${event.id}, ${event.entityId}, ${event.incidentId}, ${event.timestamp}, ${json})
      ON CONFLICT (id) DO NOTHING
    `;
  }

  async getHistory(entityId: string): Promise<HistoryEvent[]> {
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM history_events
      WHERE entity_id = ${entityId} OR incident_id = ${entityId}
      ORDER BY timestamp ASC
    `;
    return rows.map((r) => JSON.parse(r.data_json) as HistoryEvent);
  }

  async getIdempotencyRecord(
    key: string
  ): Promise<{ statusCode: number; responseJson: string } | null> {
    const rows = await this.sql<Array<{ status_code: number; response_json: string }>>`
      SELECT status_code, response_json FROM idempotency_keys WHERE key = ${key} LIMIT 1
    `;
    if (!rows[0]) return null;
    return { statusCode: rows[0].status_code, responseJson: rows[0].response_json };
  }

  async saveIdempotencyRecord(
    key: string,
    statusCode: number,
    responseJson: string,
    createdAt: string
  ): Promise<void> {
    await this.sql`
      INSERT INTO idempotency_keys (key, status_code, response_json, created_at)
      VALUES (${key}, ${statusCode}, ${responseJson}, ${createdAt})
      ON CONFLICT (key) DO NOTHING
    `;
  }

  async enqueueOutbox(entry: OutboxEntry): Promise<void> {
    const json = JSON.stringify(entry);
    await this.sql`
      INSERT INTO outbox (id, incident_id, action_id, plan_id, idempotency_key, status, attempts, created_at, updated_at, data_json)
      VALUES (${entry.id}, ${entry.incidentId}, ${entry.actionId}, ${entry.planId}, ${entry.idempotencyKey}, ${entry.status}, ${entry.attempts}, ${entry.createdAt}, ${entry.updatedAt}, ${json})
    `;
    await this.publishNotification('chabagan_outbox_enqueued', entry.id);
  }

  async claimNextOutbox(_workerId: string): Promise<OutboxEntry | null> {
    return this.sql.begin(async (tx) => {
      const txSql = tx as unknown as Sql;
      const rows = await txSql<Array<{ data_json: string }>>`
        SELECT data_json FROM outbox
        WHERE status = 'queued'
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;
      if (!rows[0]) return null;
      const entry = JSON.parse(rows[0].data_json) as OutboxEntry;
      entry.status = 'processing';
      entry.attempts += 1;
      entry.updatedAt = new Date().toISOString();
      const json = JSON.stringify(entry);
      await txSql`
        UPDATE outbox
        SET status = ${entry.status}, attempts = ${entry.attempts}, updated_at = ${entry.updatedAt}, data_json = ${json}
        WHERE id = ${entry.id}
      `;
      return entry;
    });
  }

  async completeOutbox(id: string, status: 'completed' | 'failed'): Promise<void> {
    await this.sql.begin(async (tx) => {
      const txSql = tx as unknown as Sql;
      const rows = await txSql<Array<{ data_json: string }>>`
        SELECT data_json FROM outbox WHERE id = ${id} LIMIT 1 FOR UPDATE
      `;
      if (!rows[0]) return;
      const entry = JSON.parse(rows[0].data_json) as OutboxEntry;
      entry.status = status;
      entry.updatedAt = new Date().toISOString();
      const json = JSON.stringify(entry);
      await txSql`
        UPDATE outbox SET status = ${status}, updated_at = ${entry.updatedAt}, data_json = ${json}
        WHERE id = ${id}
      `;
    });
  }

  async listOutbox(): Promise<OutboxEntry[]> {
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM outbox ORDER BY created_at DESC LIMIT 200
    `;
    return rows.map((r) => JSON.parse(r.data_json) as OutboxEntry);
  }

  async retryOutbox(id: string): Promise<OutboxEntry | null> {
    const updated = await this.sql.begin(async (tx) => {
      const txSql = tx as unknown as Sql;
      const rows = await txSql<Array<{ data_json: string }>>`
        SELECT data_json FROM outbox WHERE id = ${id} LIMIT 1 FOR UPDATE
      `;
      if (!rows[0]) return null;
      const entry = JSON.parse(rows[0].data_json) as OutboxEntry;
      entry.status = 'queued';
      entry.updatedAt = new Date().toISOString();
      const json = JSON.stringify(entry);
      await txSql`
        UPDATE outbox SET status = ${entry.status}, updated_at = ${entry.updatedAt}, data_json = ${json}
        WHERE id = ${id}
      `;
      return entry;
    });
    if (updated) {
      await this.publishNotification('chabagan_outbox_enqueued', updated.id);
    }
    return updated;
  }

  async appendWorkerLog(entry: WorkerLogEntry): Promise<void> {
    const json = JSON.stringify(entry);
    await this.sql`
      INSERT INTO worker_logs (id, worker_id, timestamp, level, event_type, incident_id, data_json)
      VALUES (${entry.id}, ${entry.workerId}, ${entry.timestamp}, ${entry.level}, ${entry.eventType}, ${entry.incidentId ?? null}, ${json})
      ON CONFLICT (id) DO NOTHING
    `;
  }

  async listWorkerLogs(filters?: {
    level?: string;
    eventType?: string;
    incidentId?: string;
    q?: string;
    limit?: number;
  }): Promise<WorkerLogEntry[]> {
    const limit = Math.min(Math.max(filters?.limit ?? 200, 1), 500);
    const level = filters?.level && filters.level !== 'ALL' ? filters.level : null;
    const eventType = filters?.eventType && filters.eventType !== 'ALL' ? filters.eventType : null;
    const incidentId = filters?.incidentId ?? null;
    const needle = filters?.q?.trim() ? `%${filters.q.trim().toLowerCase()}%` : null;
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM worker_logs
      WHERE (${level}::text IS NULL OR level = ${level})
        AND (${eventType}::text IS NULL OR event_type = ${eventType})
        AND (${incidentId}::text IS NULL OR incident_id = ${incidentId})
        AND (${needle}::text IS NULL OR LOWER(data_json) LIKE ${needle})
      ORDER BY timestamp DESC
      LIMIT ${limit}
    `;
    return rows.map((r) => JSON.parse(r.data_json) as WorkerLogEntry);
  }

  async listAllHistory(limit = 200): Promise<HistoryEvent[]> {
    const capped = Math.min(Math.max(limit, 1), 500);
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM history_events ORDER BY timestamp DESC LIMIT ${capped}
    `;
    return rows.map((r) => JSON.parse(r.data_json) as HistoryEvent);
  }

  async listAllTrajectories(limit = 200): Promise<AgentTrajectoryStep[]> {
    const capped = Math.min(Math.max(limit, 1), 500);
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM trajectories ORDER BY step_number DESC LIMIT ${capped}
    `;
    return rows.map((r) => JSON.parse(r.data_json) as AgentTrajectoryStep);
  }

  async appendTrajectoryStep(step: AgentTrajectoryStep): Promise<void> {
    const json = JSON.stringify(step);
    await this.sql`
      INSERT INTO trajectories (id, incident_id, step_number, data_json)
      VALUES (${step.id}, ${step.incidentId}, ${step.stepNumber}, ${json})
      ON CONFLICT (id) DO NOTHING
    `;
  }

  async getTrajectory(incidentId: string): Promise<AgentTrajectoryStep[]> {
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM trajectories WHERE incident_id = ${incidentId} ORDER BY step_number ASC
    `;
    return rows.map((r) => JSON.parse(r.data_json) as AgentTrajectoryStep);
  }

  async saveCalibration(record: CalibrationRecord): Promise<void> {
    const json = JSON.stringify(record);
    await this.sql`
      INSERT INTO calibrations (id, incident_id, data_json)
      VALUES (${record.id}, ${record.incidentId}, ${json})
      ON CONFLICT (id) DO UPDATE SET data_json = EXCLUDED.data_json
    `;
  }

  async listCalibrations(): Promise<CalibrationRecord[]> {
    const rows = await this.sql<Array<{ data_json: string }>>`
      SELECT data_json FROM calibrations
    `;
    return rows.map((r) => JSON.parse(r.data_json) as CalibrationRecord);
  }

  async saveCorrection(correction: OperatorCorrection): Promise<void> {
    const json = JSON.stringify(correction);
    await this.sql`
      INSERT INTO corrections (id, service_id, data_json)
      VALUES (${correction.id}, ${correction.serviceId}, ${json})
      ON CONFLICT (id) DO UPDATE SET data_json = EXCLUDED.data_json
    `;
  }

  async listCorrections(serviceId?: string): Promise<OperatorCorrection[]> {
    const rows = serviceId
      ? await this.sql<Array<{ data_json: string }>>`
          SELECT data_json FROM corrections WHERE service_id = ${serviceId}
        `
      : await this.sql<Array<{ data_json: string }>>`
          SELECT data_json FROM corrections
        `;
    return rows.map((r) => JSON.parse(r.data_json) as OperatorCorrection);
  }

  async getSystemFlag(key: string): Promise<string | null> {
    const rows = await this.sql<Array<{ value: string }>>`
      SELECT value FROM system_flags WHERE key = ${key} LIMIT 1
    `;
    return rows[0]?.value ?? null;
  }

  async setSystemFlag(key: string, value: string): Promise<void> {
    await this.sql`
      INSERT INTO system_flags (key, value)
      VALUES (${key}, ${value})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
    `;
  }

  async getGlobalKillSwitch(): Promise<boolean> {
    return (await this.getSystemFlag('kill_switch')) === 'true';
  }

  async setGlobalKillSwitch(active: boolean): Promise<void> {
    await this.setSystemFlag('kill_switch', active ? 'true' : 'false');
  }

  private getEncryptionKey(): Buffer {
    const seed = process.env.LLM_VAULT_KEY || 'cha-bagan-ops-local-vault-v1';
    return createHash('sha256').update(seed).digest();
  }

  private encryptSecret(plainText: string): string {
    if (!plainText) return '';
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
  }

  private decryptSecret(payload: string): string {
    if (!payload) return '';
    const parts = payload.split(':');
    if (parts.length !== 3) return '';
    try {
      const iv = Buffer.from(parts[0], 'base64');
      const tag = Buffer.from(parts[1], 'base64');
      const encrypted = Buffer.from(parts[2], 'base64');
      const decipher = createDecipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    } catch {
      return '';
    }
  }

  async getPersistedLlmConfig(): Promise<{
    enabled?: boolean;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  } | null> {
    const value = await this.getSystemFlag('llm_config_v1');
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as {
        enabled?: boolean;
        baseUrl?: string;
        model?: string;
        encryptedApiKey?: string;
      };
      return {
        enabled: parsed.enabled,
        baseUrl: parsed.baseUrl,
        model: parsed.model,
        apiKey: parsed.encryptedApiKey ? this.decryptSecret(parsed.encryptedApiKey) : undefined,
      };
    } catch {
      return null;
    }
  }

  async savePersistedLlmConfig(cfg: {
    enabled: boolean;
    baseUrl: string;
    model: string;
    apiKey: string;
  }): Promise<void> {
    const payload = JSON.stringify({
      enabled: cfg.enabled,
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      encryptedApiKey: cfg.apiKey ? this.encryptSecret(cfg.apiKey) : '',
    });
    await this.setSystemFlag('llm_config_v1', payload);
  }

  async getPersistedGitHubConfig(): Promise<{
    provider?: 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';
    baseUrl?: string;
    enabled?: boolean;
    owner?: string;
    repo?: string;
    baseBranch?: string;
    token?: string;
  } | null> {
    const value = await this.getSystemFlag('github_config_v1');
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as {
        provider?: 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';
        baseUrl?: string;
        enabled?: boolean;
        owner?: string;
        repo?: string;
        baseBranch?: string;
        encryptedToken?: string;
      };
      return {
        provider: parsed.provider ?? 'github',
        baseUrl: parsed.baseUrl,
        enabled: parsed.enabled,
        owner: parsed.owner,
        repo: parsed.repo,
        baseBranch: parsed.baseBranch,
        token: parsed.encryptedToken ? this.decryptSecret(parsed.encryptedToken) : undefined,
      };
    } catch {
      return null;
    }
  }

  async savePersistedGitHubConfig(cfg: {
    provider?: 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';
    baseUrl?: string;
    enabled: boolean;
    owner: string;
    repo: string;
    baseBranch: string;
    token: string;
  }): Promise<void> {
    const payload = JSON.stringify({
      provider: cfg.provider ?? 'github',
      baseUrl: cfg.baseUrl ?? '',
      enabled: cfg.enabled,
      owner: cfg.owner,
      repo: cfg.repo,
      baseBranch: cfg.baseBranch,
      encryptedToken: cfg.token ? this.encryptSecret(cfg.token) : '',
    });
    await this.setSystemFlag('github_config_v1', payload);
  }

  async getPersistedAdapters(): Promise<{
    metrics?: 'fixture' | 'live-otel';
    remediation?: 'simulated' | 'git-pr';
    reasoning?: 'rules' | 'llm' | 'fault';
  } | null> {
    const value = await this.getSystemFlag('active_adapters_v1');
    if (!value) return null;
    try {
      return JSON.parse(value) as {
        metrics?: 'fixture' | 'live-otel';
        remediation?: 'simulated' | 'git-pr';
        reasoning?: 'rules' | 'llm' | 'fault';
      };
    } catch {
      return null;
    }
  }

  async savePersistedAdapters(adapters: {
    metrics: 'fixture' | 'live-otel';
    remediation: 'simulated' | 'git-pr';
    reasoning: 'rules' | 'llm' | 'fault';
  }): Promise<void> {
    await this.setSystemFlag('active_adapters_v1', JSON.stringify(adapters));
  }

  async publishNotification(channel: string, payload: string): Promise<void> {
    try {
      await this.sql.notify(channel, payload);
    } catch {
      // Non-fatal if PG is temporarily unavailable
    }
  }

  async subscribeNotifications(
    channel: string,
    onMessage: (payload: string) => void
  ): Promise<() => void> {
    const sub = await this.sql.listen(channel, (payload) => {
      onMessage(payload);
    });
    return () => {
      void sub.unlisten();
    };
  }

  async getVerification(incidentId: string): Promise<VerificationRecord | null> {
    const inc = await this.getIncident(incidentId);
    return inc?.verification ?? null;
  }

  async resetAll(): Promise<void> {
    await this.sql.unsafe(`
      DELETE FROM incidents;
      DELETE FROM telemetry_bundles;
      DELETE FROM history_events;
      DELETE FROM idempotency_keys;
      DELETE FROM outbox;
      DELETE FROM worker_logs;
      DELETE FROM trajectories;
      DELETE FROM calibrations;
      DELETE FROM corrections;
      DELETE FROM system_flags WHERE key NOT IN ('llm_config_v1', 'github_config_v1');
    `);
  }
}
