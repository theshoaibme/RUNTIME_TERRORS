import { assertTransition } from '../domain/lifecycle/state-machine';
import type { AuditStore, Clock, Remediation } from '../domain/ports';
import type { Incident, WorkerLogEntry, WorkerLogEventType, WorkerLogLevel } from '../domain/types/incident';
import type { LogStreamBus } from './log-stream-bus';
import type { RemediationGate } from './remediation-gate';
import type { SelfTelemetryService } from './self-telemetry';

export class WorkerService {
  private lastHeartbeatWriteMs = 0;

  constructor(
    private readonly store: AuditStore,
    private readonly remediation: Remediation,
    private readonly clock: Clock,
    private readonly selfTelemetry: SelfTelemetryService,
    private readonly workerId = 'worker-1',
    private readonly logBus?: LogStreamBus,
    private readonly gate?: RemediationGate
  ) {}

  private async storeWritable(): Promise<boolean> {
    return this.gate ? this.gate.probe() : this.store.isWritable();
  }

  private async logEvent(
    level: WorkerLogLevel,
    eventType: WorkerLogEventType,
    message: string,
    extra: {
      incidentId?: string;
      actionId?: string;
      outboxId?: string;
      details?: Record<string, unknown>;
    } = {}
  ): Promise<void> {
    const entry: WorkerLogEntry = {
      id: `WLOG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      workerId: this.workerId,
      timestamp: this.clock.nowIso(),
      level,
      eventType,
      incidentId: extra.incidentId,
      actionId: extra.actionId,
      outboxId: extra.outboxId,
      message,
      details: extra.details,
    };
    await this.store.appendWorkerLog(entry);
    this.logBus?.publishWorkerLog(entry);
  }

  async processOnce(options: { recordIdleHeartbeat?: boolean } = {}): Promise<{ processed: boolean; outboxId?: string }> {
    this.selfTelemetry.recordWorkerHeartbeat();
    const nowMs = Date.now();
    const entry = await this.store.claimNextOutbox(this.workerId);
    if (!entry) {
      if (options.recordIdleHeartbeat || nowMs - this.lastHeartbeatWriteMs >= 5000) {
        this.lastHeartbeatWriteMs = nowMs;
        await this.store.setSystemFlag('worker_last_heartbeat_ms', String(nowMs));
      }
      if (options.recordIdleHeartbeat) {
        await this.logEvent('INFO', 'heartbeat', 'Worker heartbeat: outbox queue idle');
      }
      return { processed: false };
    }
    this.lastHeartbeatWriteMs = nowMs;
    await this.store.setSystemFlag('worker_last_heartbeat_ms', String(nowMs));

    await this.logEvent('INFO', 'outbox_claimed', `Claimed outbox ${entry.id} for action ${entry.actionId}`, {
      incidentId: entry.incidentId,
      actionId: entry.actionId,
      outboxId: entry.id,
      details: { attempts: entry.attempts, idempotencyKey: entry.idempotencyKey },
    });

    try {
      const incident = await this.store.getIncident(entry.incidentId);
      if (!incident || !incident.plan) {
        await this.store.completeOutbox(entry.id, 'failed');
        await this.logEvent('ERROR', 'outbox_failed', `Outbox ${entry.id} failed: incident or plan not found`, {
          incidentId: entry.incidentId,
          actionId: entry.actionId,
          outboxId: entry.id,
        });
        return { processed: true, outboxId: entry.id };
      }

      const action = incident.plan.actions.find((a) => a.id === entry.actionId);
      if (!action) {
        await this.store.completeOutbox(entry.id, 'failed');
        await this.logEvent('ERROR', 'outbox_failed', `Outbox ${entry.id} failed: action ${entry.actionId} missing`, {
          incidentId: entry.incidentId,
          actionId: entry.actionId,
          outboxId: entry.id,
        });
        return { processed: true, outboxId: entry.id };
      }

      const bundle = await this.store.getTelemetryBundle(incident.scenarioId);
      const selfHealEnabled = bundle?.changes.some((c) => c.self_heal_enabled) ?? false;

      if (!(await this.storeWritable())) {
        await this.store.retryOutbox(entry.id).catch(() => null);
        await this.logEvent(
          'WARN',
          'outbox_deferred_store_unavailable',
          `Outbox ${entry.id} released: state store not writable, remediation refused (fail-closed)`,
          { incidentId: incident.id, actionId: action.id, outboxId: entry.id }
        ).catch(() => undefined);
        return { processed: false, outboxId: entry.id };
      }
      const writeAhead = { incident, action, actor: this.workerId, role: 'worker', idempotencyKey: entry.idempotencyKey };
      if (this.gate) await this.gate.writeAhead(writeAhead);

      const gate = this.gate;
      const result = await this.remediation
        .execute({ action, dryRun: false, selfHealEnabled })
        .catch((error: unknown) =>
          gate ? gate.recordExecutionFailure({ ...writeAhead, error }) : Promise.reject(error)
        );

      if (result.revertedBySelfHeal) {
        this.selfTelemetry.recordSelfHealRevert(action.target);
        action.status = 'refused';
        await this.store.appendHistory({
          id: `EVT-${Date.now()}-REVERT`,
          entityId: action.id,
          incidentId: incident.id,
          eventType: 'action_refused',
          actor: this.workerId,
          role: 'worker',
          timestamp: this.clock.nowIso(),
          note: result.message,
        });
        await this.escalateIncident(incident, result.message);
        await this.store.completeOutbox(entry.id, 'failed');
        await this.logEvent('WARN', 'self_heal_revert', result.message, {
          incidentId: incident.id,
          actionId: action.id,
          outboxId: entry.id,
          details: { target: action.target },
        });
        return { processed: true, outboxId: entry.id };
      }

      if (incident.status === 'PLANNING') {
        assertTransition(incident.status, 'EXECUTING');
        incident.status = 'EXECUTING';
      }
      assertTransition(incident.status, 'VERIFYING');
      action.status = 'executed';
      incident.status = 'VERIFYING';
      incident.updatedAt = this.clock.nowIso();
      await this.store.saveIncident(incident);
      await this.store.appendHistory({
        id: `EVT-${Date.now()}-EXEC`,
        entityId: action.id,
        incidentId: incident.id,
        eventType: 'action_executed',
        actor: this.workerId,
        role: 'worker',
        timestamp: this.clock.nowIso(),
        note: result.message,
        beforeValue: result.beforeValue,
        afterValue: result.afterValue,
      });
      await this.store.completeOutbox(entry.id, 'completed');
      await this.logEvent('INFO', 'action_executed', result.message, {
        incidentId: incident.id,
        actionId: action.id,
        outboxId: entry.id,
        details: {
          target: action.target,
          beforeValue: result.beforeValue,
          afterValue: result.afterValue,
        },
      });
      return { processed: true, outboxId: entry.id };
    } catch (err) {
      await this.store.completeOutbox(entry.id, 'failed');
      await this.logEvent(
        'ERROR',
        'outbox_failed',
        err instanceof Error ? err.message : 'Worker outbox execution failed',
        {
          incidentId: entry.incidentId,
          actionId: entry.actionId,
          outboxId: entry.id,
        }
      );
      return { processed: true, outboxId: entry.id };
    }
  }

  private async escalateIncident(incident: Incident, reason: string): Promise<void> {
    if (incident.status === 'RESOLVED' || incident.status === 'ESCALATED') return;
    assertTransition(incident.status, 'ESCALATED');
    incident.status = 'ESCALATED';
    incident.updatedAt = this.clock.nowIso();
    await this.store.saveIncident(incident);
    await this.store.appendHistory({
      id: `EVT-${Date.now()}-ESC`,
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'incident_escalated',
      actor: this.workerId,
      role: 'worker',
      timestamp: this.clock.nowIso(),
      note: reason,
    });
  }
}
