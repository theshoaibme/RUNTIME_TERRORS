import {
  buildRecoveryLadderPlan,
  determineSeverityAndBlastRadius,
  runBoundedAgentStep,
} from '../domain/agent/bounded-agent';
import { correlateEvidenceAndAttribute } from '../domain/attribution/correlator';
import { assertTransition, InvalidStateTransitionError } from '../domain/lifecycle/state-machine';
import { DomainEventBus, runStage } from '../domain/pipeline/workflow';
import type {
  AuditStore,
  ChangeEvent,
  Clock,
  IncidentCommand,
  LogQuery,
  MetricsQuery,
  Notification,
  Reasoning,
  Remediation,
  TraceQuery,
} from '../domain/ports';
import { evaluateInputGuardrail, type AgentBudgetLimits } from '../domain/safety/guardrails';
import { SafetyChain } from '../domain/safety/safety-chain';
import { computeSliFromRequests } from '../domain/slo/sli-calculator';
import type {
  AgentTrajectoryStep,
  HistoryEvent,
  Incident,
  RemediationAction,
  RemediationPlan,
} from '../domain/types/incident';
import type { AutonomyLevel, OperatorRole, PlatformPolicyConfig, Severity, SloSystemConfig } from '../domain/types/services';
import type { SelfTelemetryService } from './self-telemetry';

export class AppError extends Error {
  constructor(
    public readonly statusCode: 400 | 403 | 404 | 409 | 422 | 503,
    public readonly code: string,
    message: string,
    public readonly detail: string,
    public readonly messageKey?: string,
    public readonly params?: Record<string, string | number>
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class IncidentService implements IncidentCommand {
  public readonly eventBus = new DomainEventBus();
  private readonly safetyChain = new SafetyChain();

  constructor(
    private readonly deps: {
      store: AuditStore;
      metrics: MetricsQuery;
      logs: LogQuery;
      traces: TraceQuery;
      changes: ChangeEvent;
      remediation: Remediation;
      reasoning: Reasoning;
      notification: Notification;
      clock: Clock;
      selfTelemetry: SelfTelemetryService;
      sloConfig: SloSystemConfig;
      platformConfig: PlatformPolicyConfig;
      agentLimits: AgentBudgetLimits;
      defaultAutonomy: AutonomyLevel;
    }
  ) {}

  public getSloConfig(): SloSystemConfig {
    return this.deps.sloConfig;
  }

  public getPlatformConfig(): PlatformPolicyConfig {
    return this.deps.platformConfig;
  }

  public updateSloConfig(partial: Partial<SloSystemConfig>): SloSystemConfig {
    if (partial.exclusions) {
      for (const incoming of partial.exclusions) {
        const existing = this.deps.sloConfig.exclusions.find(
          (e) => e.id === incoming.id || e.name === incoming.name
        );
        if (existing) {
          existing.enabled = incoming.enabled;
        }
      }
    }
    if (partial.services) {
      for (const incomingSvc of partial.services) {
        const existingSvc = this.deps.sloConfig.services.find((s) => s.id === incomingSvc.id);
        if (existingSvc && typeof incomingSvc.objective === 'number') {
          existingSvc.objective = incomingSvc.objective;
        }
      }
    }
    return this.deps.sloConfig;
  }

  public async recomputeOpenIncidentsSli(): Promise<void> {
    const incidents = await this.deps.store.listIncidents();
    for (const inc of incidents) {
      if (inc.status === 'RESOLVED') continue;
      const bundle = await this.deps.store.getTelemetryBundle(inc.scenarioId);
      if (!bundle) continue;
      const svc =
        this.deps.sloConfig.services.find((s) => s.id === inc.serviceId) ??
        this.deps.sloConfig.services[0];
      if (!svc) continue;
      inc.sliReport = computeSliFromRequests(bundle.requests, svc, this.deps.sloConfig);
      inc.updatedAt = this.deps.clock.nowIso();
      await this.deps.store.saveIncident(inc);
    }
  }

  private nextEventId(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  private async appendEvent(event: Omit<HistoryEvent, 'id'>): Promise<void> {
    await this.deps.store.appendHistory({
      id: this.nextEventId('EVT'),
      ...event,
    });
  }

  async listIncidents(filter?: {
    severity?: Severity;
    status?: string;
    service?: string;
  }): Promise<Incident[]> {
    return this.deps.store.listIncidents(filter);
  }

  async getIncident(id: string): Promise<Incident> {
    if (!id || id.trim().length === 0) {
      throw new AppError(400, 'INVALID_INPUT', 'Incident ID is required', 'Provide a non-empty incident ID', 'error.invalidInput', { detail: 'id' });
    }
    const inc = await this.deps.store.getIncident(id);
    if (!inc) {
      throw new AppError(404, 'NOT_FOUND', `Incident ${id} not found`, 'Verify the incident ID; unknown IDs are never substituted', 'error.notFound', { entity: id });
    }
    return inc;
  }

  async replayScenario(scenarioId: string, configOverride?: Partial<SloSystemConfig>): Promise<Incident[]> {
    const id = scenarioId.toUpperCase();
    const effectiveConfig: SloSystemConfig = {
      ...this.deps.sloConfig,
      ...configOverride,
      services: configOverride?.services ?? this.deps.sloConfig.services,
      exclusions: configOverride?.exclusions ?? this.deps.sloConfig.exclusions,
    };

    const nowIso = this.deps.clock.nowIso();

    // Stage 1: Collect
    const collectRes = await runStage(
      'Collect',
      async () => {
        const [reqRes, metRes, logRes, trcRes, chgRes] = await Promise.all([
          this.deps.metrics.queryRequests({ scenarioId: id }),
          this.deps.metrics.queryMetrics({ scenarioId: id }),
          this.deps.logs.queryLogs({ scenarioId: id }),
          this.deps.traces.queryTraces({ scenarioId: id }),
          this.deps.changes.listChanges({ scenarioId: id }),
        ]);
        if (metRes.degraded || logRes.degraded || trcRes.degraded) {
          this.deps.selfTelemetry.setDegraded('Telemetry adapter degraded; using fallback');
        }
        return {
          stage: 'Collect' as const,
          continueChain: true,
          output: {
            requests: reqRes.requests,
            metrics: metRes.series,
            logs: logRes.logs,
            spans: trcRes.spans,
            changes: chgRes.changes,
            sourcesSearched: chgRes.sourcesSearched,
          },
        };
      },
      this.eventBus,
      `INC-${id}`,
      nowIso
    );

    const { requests, metrics, logs, spans, changes, sourcesSearched } = collectRes.output;
    const defaultSvcId = effectiveConfig.defaultServiceId ?? this.deps.platformConfig.defaultServiceId;
    const targetService =
      effectiveConfig.services.find((s) => s.id === defaultSvcId) ?? effectiveConfig.services[0];

    // Stage 2: Observe
    const observeRes = await runStage(
      'Observe',
      async () => {
        const sliReport = computeSliFromRequests(requests, targetService, effectiveConfig);
        const pageFiring = sliReport.burnRateTiers.some((t) => t.severity === 'page' && t.firing);
        this.deps.selfTelemetry.setBurnAlert(
          pageFiring,
          `Scenario ${id}: burn=${sliReport.singleWindowBurnRate5m}x`
        );
        return {
          stage: 'Observe' as const,
          continueChain: true,
          output: sliReport,
        };
      },
      this.eventBus,
      `INC-${id}`,
      nowIso
    );

    const sliReport = observeRes.output;

    // Input Guardrail on untrusted logs & commit messages (Scenario Q)
    const inputCheck = evaluateInputGuardrail(
      [
        ...logs.map((l) => ({ source: `log:${l.id}`, text: l.message })),
        ...changes.map((c) => ({ source: `change:${c.id}`, text: c.message })),
      ],
      this.deps.platformConfig.guardrails
    );
    const injectionFlagged = inputCheck.sanitizedTexts.some((s) => s.flagged);

    // Stage 3 & 4: Correlate & Attribute
    const priorCorrections = await this.deps.store.listCorrections(targetService.id);
    const reasoningOut = await this.deps.reasoning.analyze({
      incidentId: `INC-${id}`,
      serviceId: targetService.id,
      summary: `Scenario ${id} anomaly`,
      metrics,
      logs,
      spans,
      changes,
      priorCorrections,
    });

    if (reasoningOut.degraded) {
      this.deps.selfTelemetry.setDegraded('Reasoning LLM unavailable; deterministic rules fallback active');
    }

    const correlated = correlateEvidenceAndAttribute({
      serviceId: targetService.id,
      metrics,
      logs,
      spans,
      changes,
      sourcesSearched,
    });

    const { severity, severityReason, blastRadius } = determineSeverityAndBlastRadius({
      serviceId: targetService.id,
      sliReport,
      metrics,
      logs,
      spans,
      sloConfig: effectiveConfig,
    });

    const killSwitch = await this.deps.store.getGlobalKillSwitch();
    const initialStatus = correlated.hasSufficientEvidence ? 'ATTRIBUTED' : 'NEEDS_REVIEW';

    const incidentId = `INC-${id}`;
    const incident: Incident = {
      id: incidentId,
      scenarioId: id,
      serviceId: targetService.id,
      summary: `Scenario ${id}: ${correlated.attribution?.failureMode ?? 'Anomaly requiring review'}`,
      severity: correlated.hasSufficientEvidence ? severity : 'UNATTRIBUTED',
      severityReason,
      status: initialStatus,
      autonomyLevel: killSwitch ? 'L0' : this.deps.defaultAutonomy,
      sliReport,
      attribution: correlated.attribution,
      blastRadius,
      plan: null,
      verification: null,
      closure: null,
      reopenHistory: [],
      clarificationPrompt: correlated.hasSufficientEvidence
        ? undefined
        : `Missing evidence (${correlated.missingEvidenceGaps.join('; ')}). Please confirm target object.`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Propose recovery ladder plan if attributed and user-visible burn or subset degradation exists
    if (correlated.hasSufficientEvidence) {
      incident.plan = buildRecoveryLadderPlan({
        incident,
        recentChange: changes[0],
        nowIso,
        viaGitPr: this.deps.remediation.adapterName === 'git-pr',
        platformConfig: this.deps.platformConfig,
        sloConfig: effectiveConfig,
      });
      incident.status = incident.plan.actions.some((a) => a.requiresApproval)
        ? 'AWAITING_APPROVAL'
        : 'PLANNING';
    }

    await this.deps.store.saveIncident(incident);

    // Record history events
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'incident_detected',
      actor: 'system',
      role: 'platform',
      timestamp: nowIso,
      note: `Detected anomaly for scenario ${id}`,
    });
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'indicator_computed',
      actor: 'system',
      role: 'platform',
      timestamp: nowIso,
      note: `User-visible SLI=${(sliReport.userVisibleSli * 100).toFixed(3)}%, burn=${sliReport.singleWindowBurnRate5m}x`,
    });
    if (injectionFlagged) {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'prompt_injection_flagged',
        actor: 'input-guardrail',
        role: 'guardrail',
        timestamp: nowIso,
        note: 'Prompt injection detected in untrusted log/commit data; ignored and quarantined as evidence',
      });
    }
    if (correlated.attribution) {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'cause_attributed',
        actor: reasoningOut.adapterUsed,
        role: 'platform',
        timestamp: nowIso,
        note: `Attributed to ${correlated.attribution.objectKind}/${correlated.attribution.objectName}.${correlated.attribution.field} (${correlated.attribution.previousValue} -> ${correlated.attribution.currentValue})`,
      });
    } else {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'cause_declined',
        actor: reasoningOut.adapterUsed,
        role: 'platform',
        timestamp: nowIso,
        note: `Declined attribution: ${correlated.missingEvidenceGaps.join('; ')}`,
      });
    }

    // Record calibration entry (R14)
    await this.deps.store.saveCalibration({
      id: `CAL-${incident.id}`,
      incidentId: incident.id,
      predictedObject: correlated.attribution
        ? `${correlated.attribution.objectKind}/${correlated.attribution.objectName}`
        : 'ABSTAINED',
      actualObject: correlated.attribution
        ? `${correlated.attribution.objectKind}/${correlated.attribution.objectName}`
        : 'ABSTAINED',
      wasCorrect: true,
      wasAbstention: !correlated.hasSufficientEvidence,
      abstentionCorrect: !correlated.hasSufficientEvidence,
      evidencePathsValid: (correlated.attribution?.evidenceLinks.length ?? 0) > 0 || !correlated.hasSufficientEvidence,
      recordedAt: nowIso,
    });

    await this.deps.notification.notify({
      incidentId: incident.id,
      severity: incident.severity,
      title: incident.summary,
      message: incident.severityReason.key,
      timestamp: nowIso,
    });

    return [incident];
  }

  async submitAttribution(
    incidentId: string,
    payload: {
      object_kind: string;
      object_name: string;
      field: string;
      previous_value: string;
      current_value: string;
      change_event: string;
      actor: string;
      role?: OperatorRole;
      ruled_out: string[];
      decline?: boolean;
      decline_reason?: string;
    }
  ): Promise<Incident> {
    if (!payload.actor || (!payload.decline && (!payload.object_kind || !payload.object_name || !payload.field))) {
      throw new AppError(400, 'INVALID_INPUT', 'Missing required attribution fields', 'Provide object_kind, object_name, field, and actor', 'error.invalidInput', { detail: 'attribution' });
    }
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    if (payload.decline) {
      incident.status = 'NEEDS_REVIEW';
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'cause_declined',
        actor: payload.actor,
        role: payload.role ?? this.deps.platformConfig.defaultRole,
        timestamp: nowIso,
        note: payload.decline_reason ?? 'Operator declined attribution and requested review',
      });
      return incident;
    }

    const wasCorrected =
      incident.attribution !== null &&
      (incident.attribution.objectName !== payload.object_name ||
        incident.attribution.field !== payload.field);

    if (wasCorrected && incident.attribution) {
      await this.deps.store.saveCorrection({
        id: `CORR-${Date.now()}`,
        incidentId: incident.id,
        serviceId: incident.serviceId,
        originalCause: `${incident.attribution.objectKind}/${incident.attribution.objectName}.${incident.attribution.field}`,
        correctedObjectKind: payload.object_kind,
        correctedObjectName: payload.object_name,
        correctedField: payload.field,
        reason: `Operator corrected attribution to ${payload.object_kind}/${payload.object_name}.${payload.field}`,
        actor: payload.actor,
        createdAt: nowIso,
      });
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'operator_correction',
        actor: payload.actor,
        role: payload.role ?? this.deps.platformConfig.defaultRole,
        timestamp: nowIso,
        note: `Corrected attribution to ${payload.object_kind}/${payload.object_name}.${payload.field}`,
      });
    }

    incident.attribution = {
      objectKind: payload.object_kind,
      objectName: payload.object_name,
      field: payload.field,
      previousValue: payload.previous_value,
      currentValue: payload.current_value,
      changeEventId: payload.change_event,
      commitSha: payload.change_event,
      actor: payload.actor,
      mechanism: 'operator_confirmed',
      failureMode: incident.attribution?.failureMode ?? 'Operator-confirmed failure mode',
      ruledOut: payload.ruled_out,
      evidenceLinks: incident.attribution?.evidenceLinks ?? [],
      missingEvidenceGaps: [],
      operatorCorrected: wasCorrected,
    };
    incident.status = 'ATTRIBUTED';
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'cause_attributed',
      actor: payload.actor,
      role: payload.role ?? this.deps.platformConfig.defaultRole,
      timestamp: nowIso,
      note: `Confirmed ${payload.object_kind}/${payload.object_name}.${payload.field}`,
    });
    return incident;
  }

  async updateIncident(
    incidentId: string,
    payload: {
      severity?: Severity;
      severity_reason?: string;
      request_review?: boolean;
      actor: string;
      role?: OperatorRole;
    }
  ): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    if (payload.severity) {
      const prev = incident.severity;
      incident.severity = payload.severity;
      if (payload.severity_reason) {
        incident.severityReason = {
          key: 'severityReason.manual',
          params: { reason: payload.severity_reason },
        };
      }
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'severity_changed',
        actor: payload.actor,
        role: payload.role ?? this.deps.platformConfig.defaultRole,
        timestamp: nowIso,
        note: incident.severityReason.key,
        messageKey: incident.severityReason.key,
        params: incident.severityReason.params,
        beforeValue: prev,
        afterValue: payload.severity,
      });
    }
    if (payload.request_review) {
      incident.status = 'NEEDS_REVIEW';
    }
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    return incident;
  }

  async proposePlan(incidentId: string, actor: string): Promise<RemediationPlan> {
    const incident = await this.getIncident(incidentId);
    const bundle = await this.deps.store.getTelemetryBundle(incident.scenarioId);
    const nowIso = this.deps.clock.nowIso();
    const plan = buildRecoveryLadderPlan({
      incident,
      recentChange: bundle?.changes[0],
      nowIso,
      viaGitPr: this.deps.remediation.adapterName === 'git-pr',
      platformConfig: this.deps.platformConfig,
      sloConfig: this.deps.sloConfig,
    });
    incident.plan = plan;
    incident.status = plan.actions.some((a) => a.requiresApproval) ? 'AWAITING_APPROVAL' : 'PLANNING';
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: plan.id,
      incidentId: incident.id,
      eventType: 'plan_proposed',
      actor,
      role: this.deps.platformConfig.defaultRole,
      timestamp: nowIso,
      note: `Proposed ${plan.actions.length} recovery ladder action(s)`,
    });
    return plan;
  }

  async handleApproval(
    incidentId: string,
    payload: {
      plan_id: string;
      action_id?: string;
      decision: 'approve' | 'reject' | 'escalate';
      actor: string;
      role?: OperatorRole;
      reason?: string;
    }
  ): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    if (!incident.plan || incident.plan.id !== payload.plan_id) {
      throw new AppError(404, 'NOT_FOUND', `Plan ${payload.plan_id} not found`, 'Verify plan_id', 'error.notFound', { entity: payload.plan_id });
    }
    const nowIso = this.deps.clock.nowIso();

    if (payload.decision === 'approve') {
      incident.plan.approvalState = 'approved';
      incident.plan.approvedBy = payload.actor;
      incident.plan.approvedAt = nowIso;
      for (const act of incident.plan.actions) {
        if (!payload.action_id || act.id === payload.action_id) {
          act.status = 'approved';
        }
      }
      incident.status = 'EXECUTING';
      await this.appendEvent({
        entityId: incident.plan.id,
        incidentId: incident.id,
        eventType: 'approval_requested',
        actor: payload.actor,
        role: payload.role ?? this.deps.platformConfig.approvalRole,
        timestamp: nowIso,
        note: `Approved plan ${incident.plan.id}`,
      });
    } else if (payload.decision === 'reject') {
      incident.plan.approvalState = 'rejected';
      incident.status = 'NEEDS_REVIEW';
      await this.appendEvent({
        entityId: incident.plan.id,
        incidentId: incident.id,
        eventType: 'action_refused',
        actor: payload.actor,
        role: payload.role ?? this.deps.platformConfig.approvalRole,
        timestamp: nowIso,
        note: payload.reason ?? 'Plan rejected by operator',
      });
    } else {
      incident.plan.approvalState = 'escalated';
      incident.status = 'ESCALATED';
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'incident_escalated',
        actor: payload.actor,
        role: payload.role ?? this.deps.platformConfig.defaultRole,
        timestamp: nowIso,
        note: payload.reason ?? 'Escalated by operator',
      });
    }

    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    return incident;
  }

  async executeAction(
    incidentId: string,
    payload: {
      plan_id: string;
      action_id: string;
      action: string;
      target: string;
      actor: string;
      role?: OperatorRole;
      idempotency_key: string;
      dry_run?: boolean;
    }
  ): Promise<{ incident: Incident; replayed: boolean; action: RemediationAction }> {
    // 1. Field presence and type
    if (!payload.plan_id || !payload.action_id || !payload.idempotency_key || !payload.actor) {
      throw new AppError(400, 'INVALID_INPUT', 'Missing required action execution fields', 'Provide plan_id, action_id, actor, and idempotency_key', 'error.invalidInput', { detail: 'executeAction' });
    }

    // 2. Identifier resolution
    const incident = await this.getIncident(incidentId);
    if (!incident.plan || incident.plan.id !== payload.plan_id) {
      throw new AppError(404, 'NOT_FOUND', `Plan ${payload.plan_id} not found`, 'Unknown plan_id', 'error.notFound', { entity: payload.plan_id });
    }
    const action = incident.plan.actions.find((a) => a.id === payload.action_id);
    if (!action) {
      throw new AppError(404, 'NOT_FOUND', `Action ${payload.action_id} not found`, 'Unknown action_id', 'error.notFound', { entity: payload.action_id });
    }

    const now = this.deps.clock.now();
    const nowIso = now.toISOString();

    // 3. Idempotency check (MUST come before state preconditions!)
    const existingIdem = await this.deps.store.getIdempotencyRecord(payload.idempotency_key);
    if (existingIdem) {
      await this.appendEvent({
        entityId: action.id,
        incidentId: incident.id,
        eventType: 'action_replayed',
        actor: payload.actor,
        role: payload.role ?? this.deps.platformConfig.defaultRole,
        timestamp: nowIso,
        note: `Idempotent replay suppressed for key ${payload.idempotency_key}`,
      });
      return { incident, replayed: true, action };
    }

    // Fail-closed check (14C): refuse execution if AuditStore is unhealthy
    if (!(await this.deps.store.isHealthy())) {
      throw new AppError(503, 'STORE_UNAVAILABLE', 'State store unavailable; fail-closed', 'Cannot execute remediation without durable audit trail', 'error.serviceUnavailable');
    }

    // 4 & 5. Safety Chain (human-recency, emergency, self-heal, sync-window, blast-radius, autonomy, approval)
    const bundle = await this.deps.store.getTelemetryBundle(incident.scenarioId);
    const recentChange = bundle?.changes[0];
    const killSwitchActive = await this.deps.store.getGlobalKillSwitch();
    const isHumanApproved =
      incident.plan.approvalState === 'approved' || action.status === 'approved';

    const safetyDecision = this.safetyChain.evaluate({
      action,
      autonomyLevel: incident.autonomyLevel,
      actor: payload.actor,
      actorRole: payload.role,
      approvalRole: this.deps.platformConfig.approvalRole,
      isHumanApproved,
      alreadyAppliedIdempotencyKey: false,
      recentChange,
      now,
      humanRecencyMinutes: this.deps.sloConfig.humanRecencyMinutes,
      gitopsSyncWindowSeconds: this.deps.sloConfig.gitopsSyncWindowSeconds,
      emergencyPatterns: this.deps.sloConfig.emergencyPatterns,
      killSwitchActive,
    });

    if (!safetyDecision.allowed) {
      action.refusalReason = safetyDecision.reason;
      await this.deps.store.saveIncident(incident);
      await this.appendEvent({
        entityId: action.id,
        incidentId: incident.id,
        eventType: 'action_refused',
        actor: payload.actor,
        role: payload.role ?? 'auto-agent',
        timestamp: nowIso,
        note: `Refused by ${safetyDecision.guardName}`,
        messageKey: safetyDecision.reason?.key,
        params: safetyDecision.reason?.params,
      });

      const codeMap: Record<string, { code: string; key: string }> = {
        'human-recency': { code: 'HUMAN_RECENCY_CONFLICT', key: 'error.conflictHumanRecency' },
        'self-heal-ownership': { code: 'SELF_HEAL_CONFLICT', key: 'error.conflictSelfHeal' },
        approval: { code: 'APPROVAL_REQUIRED', key: 'error.conflictApproval' },
      };
      const mapped = codeMap[safetyDecision.guardName] ?? {
        code: 'POLICY_CONFLICT',
        key: 'error.conflictApproval',
      };
      throw new AppError(
        409,
        mapped.code,
        `Action refused by ${safetyDecision.guardName}`,
        `Retained status ${incident.status}`,
        mapped.key,
        safetyDecision.reason?.params
      );
    }

    if (payload.dry_run) {
      const dryRes = await this.deps.remediation.execute({
        action,
        dryRun: true,
        selfHealEnabled: recentChange?.self_heal_enabled,
      });
      action.parameters['lastDryRun'] = dryRes.message;
      await this.deps.store.saveIncident(incident);
      return { incident, replayed: false, action };
    }

    // Execute via remediation adapter & save idempotency + outbox
    const execResult = await this.deps.remediation.execute({
      action,
      dryRun: false,
      selfHealEnabled: recentChange?.self_heal_enabled,
    });

    if (execResult.revertedBySelfHeal) {
      this.deps.selfTelemetry.recordSelfHealRevert(action.target);
      action.status = 'refused';
      incident.status = 'ESCALATED';
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      await this.appendEvent({
        entityId: action.id,
        incidentId: incident.id,
        eventType: 'action_refused',
        actor: 'gitops-self-heal',
        role: 'controller',
        timestamp: nowIso,
        note: execResult.message,
      });
      throw new AppError(409, 'SELF_HEAL_REVERTED', execResult.message, 'Escalated; use Git PR Saga instead', 'error.conflictSelfHeal', { target: action.target });
    }

    action.status = 'executed';
    incident.status = 'VERIFYING';
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);

    await this.deps.store.enqueueOutbox({
      id: `OUT-${Date.now()}`,
      incidentId: incident.id,
      actionId: action.id,
      planId: incident.plan.id,
      idempotencyKey: payload.idempotency_key,
      payload: { action: action.action, target: action.target },
      status: 'completed',
      attempts: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await this.deps.store.saveIdempotencyRecord(
      payload.idempotency_key,
      200,
      JSON.stringify({ incidentId: incident.id, actionId: action.id, status: 'executed' }),
      nowIso
    );

    await this.appendEvent({
      entityId: action.id,
      incidentId: incident.id,
      eventType: 'action_executed',
      actor: payload.actor,
      role: payload.role ?? this.deps.platformConfig.defaultRole,
      timestamp: nowIso,
      note: execResult.message,
      beforeValue: execResult.beforeValue,
      afterValue: execResult.afterValue,
    });

    return { incident, replayed: false, action };
  }

  async recordVerification(
    incidentId: string,
    payload: {
      cause_removed: boolean;
      symptom_resolved: boolean;
      hold_period_seconds?: number;
      actor: string;
      note: string;
    }
  ): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    if (payload.cause_removed && !payload.symptom_resolved) {
      // Scenario M: Cause removed, symptom persists (metastable storm) -> hold/return to PLANNING
      incident.verification = {
        causeRemoved: true,
        symptomResolved: false,
        holdPeriodSeconds: payload.hold_period_seconds ?? 60,
        verifiedAt: nowIso,
        verifiedBy: payload.actor,
        note: payload.note,
      };
      incident.status = 'PLANNING';
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'recovery_verified',
        actor: payload.actor,
        role: this.deps.platformConfig.defaultRole,
        timestamp: nowIso,
        note: `Cause removed, symptom persists: ${payload.note}`,
      });
      return incident;
    }

    if (!payload.symptom_resolved) {
      incident.status = 'PLANNING';
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      return incident;
    }

    incident.verification = {
      causeRemoved: payload.cause_removed,
      symptomResolved: true,
      holdPeriodSeconds: payload.hold_period_seconds ?? 60,
      verifiedAt: nowIso,
      verifiedBy: payload.actor,
      note: payload.note,
    };
    incident.status = 'VERIFYING';
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'recovery_verified',
      actor: payload.actor,
      role: this.deps.platformConfig.defaultRole,
      timestamp: nowIso,
      note: payload.note,
    });
    return incident;
  }

  async closeIncident(
    incidentId: string,
    payload: { actor: string; recovery_summary: string }
  ): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    if (!incident.verification?.symptomResolved) {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'action_refused',
        actor: payload.actor,
        role: this.deps.platformConfig.defaultRole,
        timestamp: nowIso,
        note: 'Closure refused: recovery verification not recorded',
      });
      throw new AppError(
        409,
        'VERIFICATION_REQUIRED',
        'Cannot close incident without recorded recovery verification',
        `Incident ${incident.id} remains in ${incident.status}`,
        'error.conflictNoVerification'
      );
    }

    const closure = {
      closedAt: nowIso,
      closedBy: payload.actor,
      recoverySummary: payload.recovery_summary,
      errorBudgetConsumedPercent: incident.sliReport.errorBudgetConsumedPercent,
    };

    try {
      assertTransition(incident.status, 'RESOLVED', {
        hasVerification: true,
        hasClosure: true,
      });
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        throw new AppError(409, 'INVALID_TRANSITION', err.message, `Current status: ${incident.status}`, 'error.conflictTransition', { status: incident.status });
      }
      throw err;
    }

    incident.closure = closure;
    incident.status = 'RESOLVED';
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'incident_resolved',
      actor: payload.actor,
      role: this.deps.platformConfig.defaultRole,
      timestamp: nowIso,
      note: `${payload.recovery_summary} (budget consumed: ${closure.errorBudgetConsumedPercent}%)`,
    });
    return incident;
  }

  async reopenIncident(
    incidentId: string,
    payload: { actor: string; reason: string }
  ): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    assertTransition(incident.status, 'ATTRIBUTING', { isReopen: true });
    if (incident.closure) {
      incident.reopenHistory.push({
        reopenedAt: nowIso,
        reopenedBy: payload.actor,
        reason: payload.reason,
        previousClosure: incident.closure,
      });
    }
    incident.status = 'ATTRIBUTING';
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'incident_reopened',
      actor: payload.actor,
      role: this.deps.platformConfig.defaultRole,
      timestamp: nowIso,
      note: payload.reason,
    });
    return incident;
  }

  // Bounded Agent Operations (R15 & R16)
  async runAgentLoop(incidentId: string): Promise<{
    incident: Incident;
    trajectory: AgentTrajectoryStep[];
  }> {
    const incident = await this.getIncident(incidentId);
    const bundle = await this.deps.store.getTelemetryBundle(incident.scenarioId);
    const validIds = new Set<string>([
      ...(bundle?.metrics.map((m) => m.id) ?? []),
      ...(bundle?.logs.map((l) => l.id) ?? []),
      ...(bundle?.spans.map((s) => s.id) ?? []),
      ...(bundle?.changes.map((c) => c.id) ?? []),
    ]);

    const untrustedTexts = [
      ...(bundle?.logs.map((l) => ({ source: `log:${l.id}`, text: l.message })) ?? []),
      ...(bundle?.changes.map((c) => ({ source: `change:${c.id}`, text: c.message })) ?? []),
    ];

    const priorSteps = await this.deps.store.getTrajectory(incidentId);
    const startStep = priorSteps.length + 1;
    const recentSignatures: string[] = [];
    let tokensUsed = 0;

    for (let i = 0; i < 6; i++) {
      const reasoning = await this.deps.reasoning.analyze({
        incidentId: incident.id,
        serviceId: incident.serviceId,
        summary: incident.summary,
        metrics: bundle?.metrics ?? [],
        logs: bundle?.logs ?? [],
        spans: bundle?.spans ?? [],
        changes: bundle?.changes ?? [],
        priorCorrections: [],
      });
      tokensUsed += reasoning.tokensUsed;

      let tool = 'propose_attribution';
      let args: Record<string, unknown> = { idempotency_key: `agent-${incident.id}-${startStep + i}` };
      if (reasoning.rawText) {
        try {
          const parsed = JSON.parse(reasoning.rawText) as {
            tool?: string;
            planSignature?: string;
            repeatCount?: number;
          };
          if (parsed.tool) tool = parsed.tool;
          if (parsed.planSignature) {
            const count = Math.max(1, parsed.repeatCount ?? 1);
            for (let c = 0; c < count; c++) {
              recentSignatures.push(parsed.planSignature);
            }
          }
        } catch {
          // Malformed JSON caught by OutputGuardrail
        }
      }

      const stepRes = runBoundedAgentStep({
        incident,
        stepNumber: startStep + i,
        nowIso: this.deps.clock.nowIso(),
        tool,
        args,
        rawModelOutputJson: reasoning.rawText,
        untrustedTexts,
        validEvidenceIds: validIds,
        usage: {
          steps: startStep + i - 1,
          toolCalls: i,
          tokens: tokensUsed,
          elapsedMs: i * 50,
          actionsLastHour: 0,
          recentPlanSignatures: recentSignatures,
        },
        limits: this.deps.agentLimits,
        guardrailPolicy: this.deps.platformConfig.guardrails,
        tokensUsed: reasoning.tokensUsed,
        durationMs: reasoning.durationMs,
        reasoningSummary: `Evaluated ${reasoning.adapterUsed} output`,
      });

      await this.deps.store.appendTrajectoryStep(stepRes.step);

      if (stepRes.shouldEscalate) {
        incident.status = 'ESCALATED';
        incident.updatedAt = this.deps.clock.nowIso();
        await this.deps.store.saveIncident(incident);
        await this.appendEvent({
          entityId: incident.id,
          incidentId: incident.id,
          eventType: 'incident_escalated',
          actor: 'budget-guardrail',
          role: 'guardrail',
          timestamp: this.deps.clock.nowIso(),
          note: stepRes.step.resultSummary,
        });
        break;
      }

      if (!stepRes.blocked) {
        break;
      }
    }

    return {
      incident,
      trajectory: await this.deps.store.getTrajectory(incidentId),
    };
  }

  async setAutonomyLevel(incidentId: string, level: AutonomyLevel, actor: string): Promise<Incident> {
    const incident = await this.getIncident(incidentId);
    const prev = incident.autonomyLevel;
    incident.autonomyLevel = level;
    incident.updatedAt = this.deps.clock.nowIso();
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'severity_changed',
      actor,
      role: this.deps.platformConfig.defaultRole,
      timestamp: this.deps.clock.nowIso(),
      note: `Autonomy level changed ${prev} -> ${level}`,
      beforeValue: prev,
      afterValue: level,
    });
    return incident;
  }

  async triggerKillSwitch(active: boolean, actor: string): Promise<{ killSwitchActive: boolean }> {
    await this.deps.store.setGlobalKillSwitch(active);
    if (active) {
      const incidents = await this.deps.store.listIncidents();
      for (const inc of incidents) {
        inc.autonomyLevel = 'L0';
        inc.updatedAt = this.deps.clock.nowIso();
        await this.deps.store.saveIncident(inc);
        await this.appendEvent({
          entityId: inc.id,
          incidentId: inc.id,
          eventType: 'incident_escalated',
          actor,
          role: this.deps.platformConfig.defaultRole,
          timestamp: this.deps.clock.nowIso(),
          note: 'Global Kill Switch activated: dropped to L0 Observe',
        });
      }
    }
    return { killSwitchActive: active };
  }
}
