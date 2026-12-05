import { Database } from 'bun:sqlite';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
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

export class SqliteAuditStore implements AuditStore {
  private readonly db: Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new Database(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA cache_size = -64000;');
    this.db.exec('PRAGMA temp_store = MEMORY;');
    this.db.exec('PRAGMA mmap_size = 268435456;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY,
        scenario_id TEXT NOT NULL,
        service_id TEXT NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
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
      CREATE INDEX IF NOT EXISTS idx_history_entity ON history_events(entity_id);
      CREATE INDEX IF NOT EXISTS idx_history_incident ON history_events(incident_id);
      CREATE TABLE IF NOT EXISTS idempotency_keys (
        key TEXT PRIMARY KEY,
        status_code INTEGER NOT NULL,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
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
      CREATE TABLE IF NOT EXISTS worker_logs (
        id TEXT PRIMARY KEY,
        worker_id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        level TEXT NOT NULL,
        event_type TEXT NOT NULL,
        incident_id TEXT,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_worker_logs_ts ON worker_logs(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_worker_logs_event ON worker_logs(event_type);
      CREATE TABLE IF NOT EXISTS trajectories (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        step_number INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS calibrations (
        id TEXT PRIMARY KEY,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS corrections (
        id TEXT PRIMARY KEY,
        service_id TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS system_flags (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_incidents_updated ON incidents(updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_incidents_status_updated ON incidents(status, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_incidents_severity_updated ON incidents(severity, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_incidents_service_updated ON incidents(service_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_history_entity_ts ON history_events(entity_id, timestamp ASC);
      CREATE INDEX IF NOT EXISTS idx_history_incident_ts ON history_events(incident_id, timestamp ASC);
      CREATE INDEX IF NOT EXISTS idx_history_ts ON history_events(timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_idempotency_created ON idempotency_keys(created_at);
      CREATE INDEX IF NOT EXISTS idx_outbox_status_created ON outbox(status, created_at ASC);
      CREATE INDEX IF NOT EXISTS idx_outbox_incident ON outbox(incident_id);
      CREATE INDEX IF NOT EXISTS idx_outbox_created ON outbox(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_worker_logs_incident_ts ON worker_logs(incident_id, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_worker_logs_level_ts ON worker_logs(level, timestamp DESC);
      CREATE INDEX IF NOT EXISTS idx_trajectories_inc_step ON trajectories(incident_id, step_number ASC);
      CREATE INDEX IF NOT EXISTS idx_corrections_service ON corrections(service_id);
    `);
  }

  async isHealthy(): Promise<boolean> {
    try {
      const row = this.db.query('SELECT 1 AS ok').get() as { ok: number } | null;
      return row?.ok === 1;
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
    this.db
      .query(
        `INSERT INTO telemetry_bundles (scenario_id, data_json) VALUES (?, ?)
         ON CONFLICT(scenario_id) DO UPDATE SET data_json = excluded.data_json`
      )
      .run(bundle.scenarioId, JSON.stringify(bundle));
  }

  async getTelemetryBundle(scenarioId: string): Promise<TelemetryBundle | null> {
    const row = this.db
      .query('SELECT data_json FROM telemetry_bundles WHERE scenario_id = ?')
      .get(scenarioId) as { data_json: string } | null;
    return row ? (JSON.parse(row.data_json) as TelemetryBundle) : null;
  }

  async saveIncident(incident: Incident): Promise<void> {
    this.db
      .query(
        `INSERT INTO incidents (id, scenario_id, service_id, severity, status, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           severity = excluded.severity,
           status = excluded.status,
           updated_at = excluded.updated_at,
           data_json = excluded.data_json`
      )
      .run(
        incident.id,
        incident.scenarioId,
        incident.serviceId,
        incident.severity,
        incident.status,
        incident.updatedAt,
        JSON.stringify(incident)
      );
  }

  async getIncident(id: string): Promise<Incident | null> {
    const row = this.db
      .query('SELECT data_json FROM incidents WHERE id = ?')
      .get(id) as { data_json: string } | null;
    return row ? (JSON.parse(row.data_json) as Incident) : null;
  }

  async listIncidents(filter?: {
    severity?: Severity;
    status?: string;
    service?: string;
  }): Promise<Incident[]> {
    const clauses: string[] = [];
    const args: string[] = [];
    if (filter?.severity) {
      clauses.push('severity = ?');
      args.push(filter.severity);
    }
    if (filter?.status) {
      clauses.push('status = ?');
      args.push(filter.status);
    }
    if (filter?.service) {
      clauses.push('service_id = ?');
      args.push(filter.service);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .query(`SELECT data_json FROM incidents ${where} ORDER BY updated_at DESC`)
      .all(...args) as Array<{ data_json: string }>;
    return rows.map((r) => JSON.parse(r.data_json) as Incident);
  }

  async appendHistory(event: HistoryEvent): Promise<void> {
    this.db
      .query(
        `INSERT OR IGNORE INTO history_events (id, entity_id, incident_id, timestamp, data_json)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(event.id, event.entityId, event.incidentId, event.timestamp, JSON.stringify(event));
  }

  async getHistory(entityId: string): Promise<HistoryEvent[]> {
    const rows = this.db
      .query(
        'SELECT data_json FROM history_events WHERE entity_id = ? OR incident_id = ? ORDER BY timestamp ASC'
      )
      .all(entityId, entityId) as Array<{ data_json: string }>;
    return rows.map((r) => JSON.parse(r.data_json) as HistoryEvent);
  }

  async getIdempotencyRecord(
    key: string
  ): Promise<{ statusCode: number; responseJson: string } | null> {
    const row = this.db
      .query('SELECT status_code, response_json FROM idempotency_keys WHERE key = ?')
      .get(key) as { status_code: number; response_json: string } | null;
    if (!row) return null;
    return { statusCode: row.status_code, responseJson: row.response_json };
  }

  async saveIdempotencyRecord(
    key: string,
    statusCode: number,
    responseJson: string,
    createdAt: string
  ): Promise<void> {
    this.db
      .query(
        `INSERT OR IGNORE INTO idempotency_keys (key, status_code, response_json, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(key, statusCode, responseJson, createdAt);
  }

  async enqueueOutbox(entry: OutboxEntry): Promise<void> {
    this.db
      .query(
        `INSERT INTO outbox (id, incident_id, action_id, plan_id, idempotency_key, status, attempts, created_at, updated_at, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.incidentId,
        entry.actionId,
        entry.planId,
        entry.idempotencyKey,
        entry.status,
        entry.attempts,
        entry.createdAt,
        entry.updatedAt,
        JSON.stringify(entry)
      );
  }

  async claimNextOutbox(_workerId: string): Promise<OutboxEntry | null> {
    const tx = this.db.transaction(() => {
      const row = this.db
        .query("SELECT data_json FROM outbox WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1")
        .get() as { data_json: string } | null;
      if (!row) return null;
      const entry = JSON.parse(row.data_json) as OutboxEntry;
      entry.status = 'processing';
      entry.attempts += 1;
      entry.updatedAt = new Date().toISOString();
      this.db
        .query('UPDATE outbox SET status = ?, attempts = ?, updated_at = ?, data_json = ? WHERE id = ?')
        .run(entry.status, entry.attempts, entry.updatedAt, JSON.stringify(entry), entry.id);
      return entry;
    });
    return tx();
  }

  async completeOutbox(id: string, status: 'completed' | 'failed'): Promise<void> {
    const row = this.db
      .query('SELECT data_json FROM outbox WHERE id = ?')
      .get(id) as { data_json: string } | null;
    if (!row) return;
    const entry = JSON.parse(row.data_json) as OutboxEntry;
    entry.status = status;
    entry.updatedAt = new Date().toISOString();
    this.db
      .query('UPDATE outbox SET status = ?, updated_at = ?, data_json = ? WHERE id = ?')
      .run(status, entry.updatedAt, JSON.stringify(entry), id);
  }

  async listOutbox(): Promise<OutboxEntry[]> {
    const rows = this.db
      .query('SELECT data_json FROM outbox ORDER BY created_at DESC LIMIT 200')
      .all() as Array<{ data_json: string }>;
    return rows.map((r) => JSON.parse(r.data_json) as OutboxEntry);
  }

  async retryOutbox(id: string): Promise<OutboxEntry | null> {
    const row = this.db
      .query('SELECT data_json FROM outbox WHERE id = ?')
      .get(id) as { data_json: string } | null;
    if (!row) return null;
    const entry = JSON.parse(row.data_json) as OutboxEntry;
    entry.status = 'queued';
    entry.updatedAt = new Date().toISOString();
    this.db
      .query('UPDATE outbox SET status = ?, updated_at = ?, data_json = ? WHERE id = ?')
      .run(entry.status, entry.updatedAt, JSON.stringify(entry), id);
    return entry;
  }

  async appendWorkerLog(entry: WorkerLogEntry): Promise<void> {
    this.db
      .query(
        `INSERT OR IGNORE INTO worker_logs (id, worker_id, timestamp, level, event_type, incident_id, data_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.workerId,
        entry.timestamp,
        entry.level,
        entry.eventType,
        entry.incidentId ?? null,
        JSON.stringify(entry)
      );
  }

  async listWorkerLogs(filters?: {
    level?: string;
    eventType?: string;
    incidentId?: string;
    q?: string;
    limit?: number;
  }): Promise<WorkerLogEntry[]> {
    const clauses: string[] = [];
    const args: Array<string | number> = [];
    if (filters?.level && filters.level !== 'ALL') {
      clauses.push('level = ?');
      args.push(filters.level);
    }
    if (filters?.eventType && filters.eventType !== 'ALL') {
      clauses.push('event_type = ?');
      args.push(filters.eventType);
    }
    if (filters?.incidentId) {
      clauses.push('incident_id = ?');
      args.push(filters.incidentId);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.min(Math.max(filters?.limit ?? 200, 1), 500);
    const rows = this.db
      .query(`SELECT data_json FROM worker_logs ${where} ORDER BY timestamp DESC LIMIT ?`)
      .all(...args, limit) as Array<{ data_json: string }>;
    let items = rows.map((r) => JSON.parse(r.data_json) as WorkerLogEntry);
    if (filters?.q) {
      const needle = filters.q.trim().toLowerCase();
      if (needle) {
        items = items.filter(
          (item) =>
            item.message.toLowerCase().includes(needle) ||
            item.eventType.toLowerCase().includes(needle) ||
            (item.incidentId?.toLowerCase().includes(needle) ?? false) ||
            (item.actionId?.toLowerCase().includes(needle) ?? false) ||
            item.workerId.toLowerCase().includes(needle)
        );
      }
    }
    return items;
  }

  async listAllHistory(limit = 200): Promise<HistoryEvent[]> {
    const rows = this.db
      .query('SELECT data_json FROM history_events ORDER BY timestamp DESC LIMIT ?')
      .all(Math.min(Math.max(limit, 1), 500)) as Array<{ data_json: string }>;
    return rows.map((r) => JSON.parse(r.data_json) as HistoryEvent);
  }

  async listAllTrajectories(limit = 200): Promise<AgentTrajectoryStep[]> {
    const rows = this.db
      .query('SELECT data_json FROM trajectories ORDER BY rowid DESC LIMIT ?')
      .all(Math.min(Math.max(limit, 1), 500)) as Array<{ data_json: string }>;
    return rows.map((r) => JSON.parse(r.data_json) as AgentTrajectoryStep);
  }

  async appendTrajectoryStep(step: AgentTrajectoryStep): Promise<void> {
    this.db
      .query(
        `INSERT OR IGNORE INTO trajectories (id, incident_id, step_number, data_json)
         VALUES (?, ?, ?, ?)`
      )
      .run(step.id, step.incidentId, step.stepNumber, JSON.stringify(step));
  }

  async getTrajectory(incidentId: string): Promise<AgentTrajectoryStep[]> {
    const rows = this.db
      .query('SELECT data_json FROM trajectories WHERE incident_id = ? ORDER BY step_number ASC')
      .all(incidentId) as Array<{ data_json: string }>;
    return rows.map((r) => JSON.parse(r.data_json) as AgentTrajectoryStep);
  }

  async saveCalibration(record: CalibrationRecord): Promise<void> {
    this.db
      .query(
        `INSERT INTO calibrations (id, data_json) VALUES (?, ?)
         ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json`
      )
      .run(record.id, JSON.stringify(record));
  }

  async listCalibrations(): Promise<CalibrationRecord[]> {
    const rows = this.db.query('SELECT data_json FROM calibrations').all() as Array<{
      data_json: string;
    }>;
    return rows.map((r) => JSON.parse(r.data_json) as CalibrationRecord);
  }

  async saveCorrection(correction: OperatorCorrection): Promise<void> {
    this.db
      .query(
        `INSERT INTO corrections (id, service_id, data_json) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json`
      )
      .run(correction.id, correction.serviceId, JSON.stringify(correction));
  }

  async listCorrections(serviceId?: string): Promise<OperatorCorrection[]> {
    const rows = serviceId
      ? (this.db
          .query('SELECT data_json FROM corrections WHERE service_id = ?')
          .all(serviceId) as Array<{ data_json: string }>)
      : (this.db.query('SELECT data_json FROM corrections').all() as Array<{ data_json: string }>);
    return rows.map((r) => JSON.parse(r.data_json) as OperatorCorrection);
  }

  async getSystemFlag(key: string): Promise<string | null> {
    const row = this.db
      .query('SELECT value FROM system_flags WHERE key = ?')
      .get(key) as { value: string } | null;
    return row?.value ?? null;
  }

  async setSystemFlag(key: string, value: string): Promise<void> {
    this.db
      .query(
        `INSERT INTO system_flags (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(key, value);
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

  getPersistedLlmConfigSync(): {
    enabled?: boolean;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  } | null {
    const row = this.db
      .query('SELECT value FROM system_flags WHERE key = ?')
      .get('llm_config_v1') as { value: string } | null;
    if (!row?.value) return null;
    try {
      const parsed = JSON.parse(row.value) as {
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

  savePersistedLlmConfig(cfg: {
    enabled: boolean;
    baseUrl: string;
    model: string;
    apiKey: string;
  }): void {
    const payload = JSON.stringify({
      enabled: cfg.enabled,
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      encryptedApiKey: cfg.apiKey ? this.encryptSecret(cfg.apiKey) : '',
    });
    this.db
      .query(
        `INSERT INTO system_flags (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run('llm_config_v1', payload);
  }

  getPersistedGitHubConfigSync(): {
    provider?: 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';
    baseUrl?: string;
    enabled?: boolean;
    owner?: string;
    repo?: string;
    baseBranch?: string;
    token?: string;
  } | null {
    const row = this.db
      .query('SELECT value FROM system_flags WHERE key = ?')
      .get('github_config_v1') as { value: string } | null;
    if (!row?.value) return null;
    try {
      const parsed = JSON.parse(row.value) as {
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

  savePersistedGitHubConfig(cfg: {
    provider?: 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';
    baseUrl?: string;
    enabled: boolean;
    owner: string;
    repo: string;
    baseBranch: string;
    token: string;
  }): void {
    const payload = JSON.stringify({
      provider: cfg.provider ?? 'github',
      baseUrl: cfg.baseUrl ?? '',
      enabled: cfg.enabled,
      owner: cfg.owner,
      repo: cfg.repo,
      baseBranch: cfg.baseBranch,
      encryptedToken: cfg.token ? this.encryptSecret(cfg.token) : '',
    });
    this.db
      .query(
        `INSERT INTO system_flags (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run('github_config_v1', payload);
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

  async getVerification(incidentId: string): Promise<VerificationRecord | null> {
    const inc = await this.getIncident(incidentId);
    return inc?.verification ?? null;
  }

  async resetAll(): Promise<void> {
    this.db.exec(`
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
