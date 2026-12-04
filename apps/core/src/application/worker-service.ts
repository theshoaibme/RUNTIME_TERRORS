import { assertTransition } from '../domain/lifecycle/state-machine';
import type { AuditStore, Clock, Remediation } from '../domain/ports';
import type { Incident } from '../domain/types/incident';
import type { SelfTelemetryService } from './self-telemetry';

export class WorkerService {
  constructor(
    private readonly store: AuditStore,
    private readonly remediation: Remediation,
    private readonly clock: Clock,
    private readonly selfTelemetry: SelfTelemetryService,
    private readonly workerId = 'worker-1'
  ) {}

  async processOnce(): Promise<{ processed: boolean; outboxId?: string }> {
    this.selfTelemetry.recordWorkerHeartbeat();
    await this.store.setSystemFlag('worker_last_heartbeat_ms', String(Date.now()));
    const entry = await this.store.claimNextOutbox(this.workerId);
    if (!entry) {
      return { processed: false };
    }

    try {
      const incident = await this.store.getIncident(entry.incidentId);
      if (!incident || !incident.plan) {
        await this.store.completeOutbox(entry.id, 'failed');
        return { processed: true, outboxId: entry.id };
      }

      const action = incident.plan.actions.find((a) => a.id === entry.actionId);
      if (!action) {
        await this.store.completeOutbox(entry.id, 'failed');
        return { processed: true, outboxId: entry.id };
      }

      const bundle = await this.store.getTelemetryBundle(incident.scenarioId);
      const selfHealEnabled = bundle?.changes.some((c) => c.self_heal_enabled) ?? false;

      const result = await this.remediation.execute({
        action,
        dryRun: false,
        selfHealEnabled,
      });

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
      return { processed: true, outboxId: entry.id };
    } catch {
      await this.store.completeOutbox(entry.id, 'failed');
      return { processed: true, outboxId: entry.id };
    }
  }

  private async escalateIncident(incident: Incident, reason: string): Promise<void> {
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
