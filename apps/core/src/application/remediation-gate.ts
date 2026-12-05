import { t } from '@cha-bagan/i18n';
import type { AuditStore, Clock } from '../domain/ports';
import type { Incident, RemediationAction } from '../domain/types/incident';
import { AppError } from './app-error';
import type { SelfTelemetryService } from './self-telemetry';

const STORE_REASON_KEY = 'platform.degraded.storeUnwritable';

export interface WriteAheadParams {
  incident: Incident;
  action: RemediationAction;
  actor: string;
  role: string;
  idempotencyKey?: string;
}

/**
 * Fail-closed gate in front of every remediation side effect (14C): the state store and audit trail
 * must accept a write before an action runs, and the intent is recorded before the adapter is called.
 */
export class RemediationGate {
  constructor(
    private readonly store: AuditStore,
    private readonly selfTelemetry: SelfTelemetryService,
    private readonly clock: Clock
  ) {}

  async probe(): Promise<boolean> {
    const writable = await this.store.isWritable().catch(() => false);
    this.selfTelemetry.setReadOnlyCause('store', !writable);
    if (writable) this.selfTelemetry.clearDegraded(STORE_REASON_KEY);
    else this.selfTelemetry.setDegraded(STORE_REASON_KEY);
    return writable;
  }

  async assertWritable(): Promise<void> {
    if (await this.probe()) return;
    throw new AppError(
      503,
      'STORE_UNAVAILABLE',
      t('en', 'error.storeUnavailable'),
      t('en', STORE_REASON_KEY),
      'error.storeUnavailable'
    );
  }

  async writeAhead(params: WriteAheadParams): Promise<void> {
    const { incident, action, actor, role, idempotencyKey } = params;
    const nowIso = this.clock.nowIso();
    if (idempotencyKey) {
      await this.store.saveIdempotencyRecord(
        idempotencyKey,
        202,
        JSON.stringify({ incidentId: incident.id, actionId: action.id, status: 'executing' }),
        nowIso
      );
    }
    action.status = 'executing';
    incident.updatedAt = nowIso;
    await this.store.saveIncident(incident);
    await this.store.appendHistory({
      id: `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-WAL`,
      entityId: action.id,
      incidentId: incident.id,
      eventType: 'action_executing',
      actor,
      role,
      timestamp: nowIso,
      note: t('en', 'incident.service.actionExecuting', { action: action.action, target: action.target }),
      messageKey: 'incident.service.actionExecuting',
      params: { action: action.action, target: action.target },
    });
  }

  /** The adapter threw after the write-ahead: the outcome is unknown, so the key stays consumed and the action is refused. */
  async recordExecutionFailure(params: WriteAheadParams & { error: unknown }): Promise<never> {
    const { incident, action, actor, role, idempotencyKey, error } = params;
    const nowIso = this.clock.nowIso();
    const msgParams = {
      action: action.action,
      key: idempotencyKey ?? action.idempotencyKey,
      error: error instanceof Error ? error.message : String(error),
    };
    action.status = 'refused';
    action.refusalReason = { key: 'incident.service.actionExecutionFailed', params: msgParams };
    incident.updatedAt = nowIso;
    await this.store.saveIncident(incident);
    await this.store.appendHistory({
      id: `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-FAIL`,
      entityId: action.id,
      incidentId: incident.id,
      eventType: 'action_refused',
      actor,
      role,
      timestamp: nowIso,
      note: t('en', 'incident.service.actionExecutionFailed', msgParams),
      messageKey: 'incident.service.actionExecutionFailed',
      params: msgParams,
    });
    throw new AppError(
      502,
      'REMEDIATION_FAILED',
      t('en', 'incident.service.actionExecutionFailed', msgParams),
      t('en', 'error.remediationFailed'),
      'incident.service.actionExecutionFailed',
      msgParams
    );
  }

  /** Called when the side effect already ran but recording its outcome failed. */
  async reportPersistFailure(action: RemediationAction, idempotencyKey: string): Promise<never> {
    await this.probe();
    const params = { action: action.action, key: idempotencyKey };
    throw new AppError(
      503,
      'STORE_UNAVAILABLE',
      t('en', 'incident.service.actionPersistFailed', params),
      t('en', 'error.storeUnavailable'),
      'incident.service.actionPersistFailed',
      params
    );
  }
}
