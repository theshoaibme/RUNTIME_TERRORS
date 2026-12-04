import { Database } from 'bun:sqlite';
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
    this.db.exec('PRAGMA busy_timeout = 5000;');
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
    const rows = this.db
      .query('SELECT data_json FROM incidents ORDER BY updated_at DESC')
      .all() as Array<{ data_json: string }>;
    let items = rows.map((r) => JSON.parse(r.data_json) as Incident);
    if (filter?.severity) items = items.filter((i) => i.severity === filter.severity);
    if (filter?.status) items = items.filter((i) => i.status === filter.status);
    if (filter?.service) items = items.filter((i) => i.serviceId === filter.service);
    return items;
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
      .query('SELECT data_json FROM outbox ORDER BY created_at DESC')
      .all() as Array<{ data_json: string }>;
    return rows.map((r) => JSON.parse(r.data_json) as OutboxEntry);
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
      DELETE FROM trajectories;
      DELETE FROM calibrations;
      DELETE FROM corrections;
      DELETE FROM system_flags;
    `);
  }
}
