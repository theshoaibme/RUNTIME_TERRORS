import { t } from '@cha-bagan/i18n';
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
  RemediationResult,
  TelemetryCycleTracker,
  TelemetryPathError,
  TraceQuery,
} from '../domain/ports';
import {
  evaluateInputGuardrail,
  evaluateOutputGuardrail,
  type AgentBudgetLimits,
} from '../domain/safety/guardrails';
import { SafetyChain } from '../domain/safety/safety-chain';
import {
  computeSliFromCounterWindow,
  computeSliFromMetrics,
  computeSliFromRequests,
  type CounterWindowParams,
} from '../domain/slo/sli-calculator';
import type {
  AgentTrajectoryStep,
  HistoryEvent,
  Incident,
  IncidentStatus,
  PostIncidentReview,
  RemediationAction,
  RemediationPlan,
} from '../domain/types/incident';
import type { AutonomyLevel, OperatorRole, PlatformPolicyConfig, Severity, SloSystemConfig } from '../domain/types/services';
import type {
  ChangeEventRecord,
  LogLine,
  MetricSeries,
  RequestObservation,
  TelemetryBundle,
  TraceSpan,
} from '../domain/types/telemetry';
import { AppError } from './app-error';
import { RemediationGate } from './remediation-gate';
import type { SelfTelemetryService } from './self-telemetry';

export { AppError };

export class IncidentService implements IncidentCommand {
  public readonly eventBus = new DomainEventBus();
  private readonly safetyChain = new SafetyChain();
  private readonly inFlightActions = new Map<string, Promise<unknown>>();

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
      remediationExecutionMode?: 'sync' | 'async';
      telemetryCycle?: TelemetryCycleTracker;
    }
  ) {
    this.remediationGate = new RemediationGate(deps.store, deps.selfTelemetry, deps.clock);
  }

  public readonly remediationGate: RemediationGate;

  private async withTelemetryCycle<T>(label: string, run: () => Promise<T>): Promise<T> {
    this.deps.telemetryCycle?.beginCycle(label);
    try {
      return await run();
    } finally {
      this.deps.telemetryCycle?.endCycle();
    }
  }

  private assertPermission(
    role: OperatorRole | undefined,
    permission: string,
    fallbackRole?: OperatorRole
  ): OperatorRole {
    const effectiveRole = role ?? fallbackRole ?? this.deps.platformConfig.defaultRole;
    const roleCfg = this.deps.platformConfig.roles.find((r) => r.id === effectiveRole);
    if (!roleCfg || !roleCfg.permissions.includes(permission)) {
      const requiredRole =
        this.deps.platformConfig.roles.find((r) => r.permissions.includes(permission))?.id ??
        this.deps.platformConfig.approvalRole;
      throw new AppError(
        403,
        'FORBIDDEN',
        t('en', 'error.forbidden', { role: requiredRole }),
        `Role '${effectiveRole}' lacks permission '${permission}'`,
        'error.forbidden',
        { role: requiredRole }
      );
    }
    return effectiveRole;
  }

  private transitionStatus(
    incident: Incident,
    target: IncidentStatus,
    context?: { hasVerification?: boolean; hasClosure?: boolean; isReopen?: boolean }
  ): void {
    if (incident.status === target) return;
    try {
      assertTransition(incident.status, target, context);
      incident.status = target;
    } catch (err) {
      if (err instanceof InvalidStateTransitionError) {
        throw new AppError(
          409,
          'INVALID_TRANSITION',
          err.message,
          `Current status: ${incident.status}`,
          'error.conflictTransition',
          { status: incident.status }
        );
      }
      throw err;
    }
  }

  public getSloConfig(): SloSystemConfig {
    return this.deps.sloConfig;
  }

  public async getSloSummary(): Promise<
    SloSystemConfig & {
      serviceBudgets: Array<{
        serviceId: string;
        name: string;
        ownerTeam: string;
        objective: number;
        windowDays: number;
        consumedPercent: number;
        closedConsumedPercent: number;
        remainingPercent: number;
        incidentCount: number;
        closedIncidentCount: number;
      }>;
      offEdgeServices: Array<{
        serviceId: string;
        name: string;
        ownerTeam: string;
        objective: number;
        windowDays: number;
        internalTotal: number;
        internalErrorCount: number;
        internalErrorRate: number;
        incidentCount: number;
      }>;
    }
  > {
    const incidents = await this.deps.store.listIncidents();
    const serviceBudgets = this.deps.sloConfig.services
      .filter((s) => s.onEdgePath)
      .map((svc) => {
        const svcIncidents = incidents.filter((inc) => inc.serviceId === svc.id);
        const closedIncidents = svcIncidents.filter((inc) => inc.status === 'RESOLVED');
        const consumedPercent = Number(
          Math.min(
            100,
            svcIncidents.reduce((sum, inc) => sum + (inc.sliReport?.errorBudgetConsumedPercent ?? 0), 0)
          ).toFixed(2)
        );
        const closedConsumedPercent = Number(
          Math.min(
            100,
            closedIncidents.reduce(
              (sum, inc) => sum + (inc.closure?.errorBudgetConsumedPercent ?? inc.sliReport?.errorBudgetConsumedPercent ?? 0),
              0
            )
          ).toFixed(2)
        );
        return {
          serviceId: svc.id,
          name: svc.name,
          ownerTeam: svc.ownerTeam,
          objective: svc.objective,
          windowDays: svc.windowDays,
          consumedPercent,
          closedConsumedPercent,
          remainingPercent: Number(Math.max(0, 100 - consumedPercent).toFixed(2)),
          incidentCount: svcIncidents.length,
          closedIncidentCount: closedIncidents.length,
        };
      });

    const offEdgeServices = this.deps.sloConfig.services
      .filter((s) => !s.onEdgePath)
      .map((svc) => {
        const svcIncidents = incidents.filter((inc) => inc.serviceId === svc.id);
        const internalTotal = svcIncidents.reduce(
          (sum, inc) => sum + (inc.sliReport?.internalTotal ?? 0),
          0
        );
        const internalErrorCount = svcIncidents.reduce(
          (sum, inc) => sum + (inc.sliReport?.internalErrorCount ?? 0),
          0
        );
        const internalErrorRate =
          internalTotal > 0 ? Number((internalErrorCount / internalTotal).toFixed(6)) : 0;
        return {
          serviceId: svc.id,
          name: svc.name,
          ownerTeam: svc.ownerTeam,
          objective: svc.objective,
          windowDays: svc.windowDays,
          internalTotal,
          internalErrorCount,
          internalErrorRate,
          incidentCount: svcIncidents.length,
        };
      });

    return {
      ...this.deps.sloConfig,
      serviceBudgets,
      offEdgeServices,
    };
  }

  public getPlatformConfig(): PlatformPolicyConfig {
    return this.deps.platformConfig;
  }

  public async updateSloConfig(
    partial: Partial<SloSystemConfig>,
    role?: OperatorRole
  ): Promise<SloSystemConfig> {
    this.assertPermission(role, 'slo:configure', this.deps.platformConfig.defaultRole);
    const bounds = this.deps.sloConfig.objectiveBounds ?? { min: 0.9, max: 0.9999, step: 0.001 };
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
        if (
          typeof incomingSvc.objective !== 'number' ||
          Number.isNaN(incomingSvc.objective) ||
          incomingSvc.objective < bounds.min ||
          incomingSvc.objective > bounds.max
        ) {
          throw new AppError(
            400,
            'INVALID_INPUT',
            `SLO objective ${incomingSvc.objective} out of bounds [${bounds.min}, ${bounds.max}]`,
            `Objective must be between ${bounds.min} and ${bounds.max}`,
            'error.invalidInput',
            { detail: `objective (${bounds.min}–${bounds.max})` }
          );
        }
        const existingSvc = this.deps.sloConfig.services.find((s) => s.id === incomingSvc.id);
        if (existingSvc) {
          existingSvc.objective = incomingSvc.objective;
        }
      }
    }
    const { exclusions: _exclusions, services: _services, ...rest } = partial;
    Object.assign(this.deps.sloConfig, rest);
    await this.deps.store.setSystemFlag('slo_config', JSON.stringify(this.deps.sloConfig));
    await this.recomputeOpenIncidentsSli();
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
    const baseIncidentId = `INC-${id}`;
    const existingIncident = await this.deps.store.getIncident(baseIncidentId);
    const isRecurrence = existingIncident?.status === 'RESOLVED';
    const incidentId = isRecurrence ? `${baseIncidentId}-REC-${Date.now()}` : baseIncidentId;

    // Stage 1: Collect
    const collectStart = Date.now();
    const collectRes = await this.withTelemetryCycle(`collect:${incidentId}`, () =>
      runStage(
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
            this.deps.selfTelemetry.setDegraded('incident.service.degradedTelemetry');
          } else {
            this.deps.selfTelemetry.clearDegraded('incident.service.degradedTelemetry');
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
              telemetryPath: metRes.pathUsed ?? this.deps.metrics.adapterName,
              analysisDegraded: Boolean(metRes.degraded || logRes.degraded || trcRes.degraded),
              allMetricsPathsFailed: Boolean(metRes.allPathsFailed),
              pathErrors: metRes.pathErrors ?? [],
            },
          };
        },
        this.eventBus,
        incidentId,
        nowIso
      )
    );
    this.deps.selfTelemetry.emitOtelSpan(
      'pipeline.stage.collect',
      { incidentId, scenarioId: id },
      Date.now() - collectStart
    );

    const {
      requests,
      metrics,
      logs,
      spans,
      changes,
      sourcesSearched,
      telemetryPath,
      analysisDegraded,
      allMetricsPathsFailed,
      pathErrors,
    } = collectRes.output;
    if (allMetricsPathsFailed && requests.length === 0) {
      await this.haltAnalysisDegraded(incidentId, id, nowIso, pathErrors);
    }
    const defaultSvcId = effectiveConfig.defaultServiceId ?? this.deps.platformConfig.defaultServiceId;
    const targetService =
      effectiveConfig.services.find((s) => s.id === defaultSvcId) ?? effectiveConfig.services[0];

    return this.runDetectionPipeline({
      scenarioId: id,
      incidentId,
      nowIso,
      targetService,
      effectiveConfig,
      requests,
      metrics,
      logs,
      spans,
      changes,
      sourcesSearched,
      existingIncident,
      isRecurrence,
      telemetryPath,
      analysisDegraded,
    });
  }

  private async haltAnalysisDegraded(
    incidentId: string,
    scenarioId: string,
    nowIso: string,
    pathErrors: TelemetryPathError[]
  ): Promise<never> {
    const errors = pathErrors.map((e) => `${e.path}: ${e.error}`).join('; ');
    await this.appendEvent({
      entityId: incidentId,
      incidentId,
      eventType: 'analysis_halted_degraded',
      actor: 'system',
      role: 'platform',
      timestamp: nowIso,
      note: t('en', 'incident.service.analysisHalted', { scenarioId, errors }),
      messageKey: 'incident.service.analysisHalted',
      params: { scenarioId, errors },
    });
    throw new AppError(
      503,
      'TELEMETRY_UNAVAILABLE',
      t('en', 'error.telemetryUnavailable'),
      errors,
      'error.telemetryUnavailable',
      { errors }
    );
  }

  async emulateCustomScenario(input: {
    serviceId: string;
    errorRatePct: number;
    latencyP99Ms: number;
    totalRequests?: number;
    canaryRequests?: number;
    rateLimitedRequests?: number;
    retryRequests?: number;
    changeObject?: string;
    changeField?: string;
    previousValue?: string;
    currentValue?: string;
    author?: string;
    summary?: string;
  }): Promise<Incident[]> {
    const targetService =
      this.deps.sloConfig.services.find((s) => s.id === input.serviceId) ??
      this.deps.sloConfig.services[0];
    if (!targetService) {
      throw new AppError(400, 'INVALID_INPUT', 'Unknown serviceId', 'Provide a configured serviceId');
    }
    const errPct = Math.min(100, Math.max(0, Number(input.errorRatePct)));
    const p99Ms = Math.max(1, Number(input.latencyP99Ms));
    const totalReq = Math.min(2000, Math.max(20, Math.round(input.totalRequests ?? 200)));
    const canaryCount = Math.min(totalReq, Math.max(0, Math.round(input.canaryRequests ?? 0)));
    const rateLimitCount = Math.min(totalReq - canaryCount, Math.max(0, Math.round(input.rateLimitedRequests ?? 0)));
    const retryCount = Math.min(totalReq - canaryCount - rateLimitCount, Math.max(0, Math.round(input.retryRequests ?? 0)));
    const userFailCount = Math.max(1, Math.round((totalReq * errPct) / 100));

    const nowMs = Date.now();
    const nowIso = this.deps.clock.nowIso();
    const scenarioId = `CUSTOM-${nowMs.toString(36).toUpperCase()}`;
    const incidentId = `INC-${scenarioId}`;
    const traceId = `trc-${scenarioId.toLowerCase()}`;
    const changeId = `chg-${scenarioId.toLowerCase()}`;

    const requests: RequestObservation[] = [];
    for (let i = 0; i < totalReq; i++) {
      const ts = new Date(nowMs - (totalReq - i) * 500).toISOString();
      const isCanary = i < canaryCount;
      const isRl = !isCanary && i < canaryCount + rateLimitCount;
      const isRetry = !isCanary && !isRl && i < canaryCount + rateLimitCount + retryCount;
      const isFail = isRl || i >= totalReq - userFailCount;
      requests.push({
        id: `req-${scenarioId}-${i}`,
        timestamp: ts,
        route: `/api/v1/${targetService.id}/process`,
        service: targetService.id,
        outcome: isRl ? '429' : isFail ? '503' : '200',
        attempt_number: isRetry ? 2 : 1,
        is_canary: isCanary,
        mesh_rejected: isRl,
        latency_ms: isFail ? p99Ms : Math.max(12, Math.round(p99Ms * 0.2)),
        response_flag: isRl ? 'RL' : isFail ? 'UO' : 'NONE',
        reporter: 'destination',
        trace_id: traceId,
        request_id: `REQ-${i}`,
      });
    }

    const metrics: MetricSeries[] = [
      {
        id: `met-${scenarioId}-err`,
        name: 'http_requests_error_rate',
        labels: { service: targetService.id, scenario: scenarioId },
        window_start: new Date(nowMs - 300_000).toISOString(),
        window_end: nowIso,
        value: Number((errPct / 100).toFixed(4)),
      },
      {
        id: `met-${scenarioId}-p99`,
        name: 'http_request_duration_p99_ms',
        labels: { service: targetService.id, scenario: scenarioId },
        window_start: new Date(nowMs - 300_000).toISOString(),
        window_end: nowIso,
        value: p99Ms,
      },
    ];

    const logs: LogLine[] = [
      {
        id: `log-${scenarioId}-1`,
        timestamp: nowIso,
        service: targetService.id,
        level: 'ERROR',
        message:
          input.summary ??
          `Custom emulation fault on ${targetService.id}: errorRate=${errPct}%, p99=${p99Ms}ms`,
        trace_id: traceId,
        request_id: `REQ-${totalReq - 1}`,
        response_flags: 'UO',
        reporter: 'destination',
      },
    ];

    const spans: TraceSpan[] = [
      {
        id: `spn-${scenarioId}-1`,
        trace_id: traceId,
        span_id: `sp-${scenarioId}`,
        parent_span_id: null,
        service: targetService.id,
        span_kind: 'SERVER',
        status_code: 503,
        duration_ms: p99Ms,
        attributes: { emulated: true, service: targetService.id },
      },
    ];

    const changes: ChangeEventRecord[] = [
      {
        id: changeId,
        source: 'gitops',
        repository: 'cha-bagan/platform-gitops',
        path: `services/${targetService.id}/config.yaml`,
        object_kind: 'Deployment',
        object_name: input.changeObject ?? targetService.id,
        field: input.changeField ?? 'spec.replicas',
        previous_value: input.previousValue ?? '4',
        current_value: input.currentValue ?? '1',
        commit_sha: `emu${nowMs.toString(16).slice(-7)}`,
        author: input.author ?? 'sre-emulator',
        committed_at: new Date(nowMs - 60_000).toISOString(),
        message: `Emulated change on ${input.changeObject ?? targetService.id}.${input.changeField ?? 'spec.replicas'}`,
        is_emergency: true,
      },
    ];

    const bundle: TelemetryBundle = {
      scenarioId,
      windowStart: new Date(nowMs - 300_000).toISOString(),
      windowEnd: nowIso,
      requests,
      metrics,
      logs,
      spans,
      changes,
      metadata: { emulated: true, custom: true },
    };
    await this.deps.store.saveTelemetryBundle(bundle);

    return this.runDetectionPipeline({
      scenarioId,
      incidentId,
      nowIso,
      targetService,
      effectiveConfig: this.deps.sloConfig,
      requests,
      metrics,
      logs,
      spans,
      changes,
      sourcesSearched: ['gitops', 'custom_emulation'],
      existingIncident: null,
      isRecurrence: false,
      telemetryPath: 'custom-emulation',
      analysisDegraded: false,
    });
  }

  private async runDetectionPipeline(params: {
    scenarioId: string;
    incidentId: string;
    nowIso: string;
    targetService: SloSystemConfig['services'][number];
    effectiveConfig: SloSystemConfig;
    requests: RequestObservation[];
    metrics: MetricSeries[];
    logs: LogLine[];
    spans: TraceSpan[];
    changes: ChangeEventRecord[];
    sourcesSearched: string[];
    existingIncident: Incident | null;
    isRecurrence: boolean;
    telemetryPath: string;
    analysisDegraded: boolean;
  }): Promise<Incident[]> {
    const {
      scenarioId: id,
      incidentId,
      nowIso,
      targetService,
      effectiveConfig,
      requests,
      metrics,
      logs,
      spans,
      changes,
      sourcesSearched,
      existingIncident,
      isRecurrence,
      telemetryPath,
      analysisDegraded,
    } = params;

    // Stage 2: Observe. The SLI source is chosen by data shape (request rows when present, else metric
    // series); telemetry path failover happens earlier, inside the telemetry adapter.
    const observeStart = Date.now();
    const observeRes = await runStage(
      'Observe',
      async () => {
        const sliReport =
          requests.length > 0
            ? computeSliFromRequests(requests, targetService, effectiveConfig)
            : computeSliFromMetrics(metrics, targetService, effectiveConfig);
        const pageFiring = sliReport.burnRateTiers.some((t) => t.severity === 'page' && t.firing);
        this.deps.selfTelemetry.setBurnAlert(
          pageFiring,
          'incident.service.burnEvidence',
          {
            scenarioId: id,
            burn: sliReport.singleWindowBurnRate5m,
          }
        );
        this.deps.selfTelemetry.setNoDataAlert(Boolean(sliReport.noDataAlert), targetService.id);
        return {
          stage: 'Observe' as const,
          continueChain: true,
          output: sliReport,
        };
      },
      this.eventBus,
      incidentId,
      nowIso
    );
    this.deps.selfTelemetry.emitOtelSpan(
      'pipeline.stage.observe',
      { incidentId, serviceId: targetService.id },
      Date.now() - observeStart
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
    const sanitizedMap = new Map(inputCheck.sanitizedTexts.map((s) => [s.source, s.text]));
    const sanitizedLogs = logs.map((l) => ({
      ...l,
      message: sanitizedMap.get(`log:${l.id}`) ?? l.message,
    }));
    const sanitizedChanges = changes.map((c) => ({
      ...c,
      message: sanitizedMap.get(`change:${c.id}`) ?? c.message,
    }));

    // Stage 3 & 4: Correlate & Attribute
    const correlateStart = Date.now();
    const priorCorrections = await this.deps.store.listCorrections(targetService.id);
    const reasoningOut = await this.deps.reasoning.analyze({
      incidentId,
      serviceId: targetService.id,
      summary: t('en', 'incident.service.anomalySummary', {
        scenarioId: id,
        failureMode: t('en', 'incident.service.anomalyReview'),
      }),
      metrics,
      logs: sanitizedLogs,
      spans,
      changes: sanitizedChanges,
      priorCorrections,
    });
    this.deps.selfTelemetry.emitOtelSpan(
      'reasoning.analyze',
      { incidentId, adapter: reasoningOut.adapterUsed, tokensUsed: reasoningOut.tokensUsed },
      reasoningOut.durationMs
    );

    if (reasoningOut.degraded) {
      this.deps.selfTelemetry.setDegraded('incident.service.degradedReasoning');
    } else {
      this.deps.selfTelemetry.clearDegraded('incident.service.degradedReasoning');
    }

    const validEvidenceIds = new Set<string>([
      ...metrics.map((m) => m.id),
      ...logs.map((l) => l.id),
      ...spans.map((s) => s.id),
      ...changes.map((c) => c.id),
    ]);
    const outputGuardrailValid = reasoningOut.rawText
      ? evaluateOutputGuardrail({
          rawJson: reasoningOut.rawText,
          validEvidenceIds,
        }).decisions.every((d) => d.allowed)
      : true;

    const correlated = correlateEvidenceAndAttribute({
      serviceId: targetService.id,
      metrics,
      logs,
      spans,
      changes,
      sourcesSearched,
      sloConfig: effectiveConfig,
      platformConfig: this.deps.platformConfig,
    });
    if (correlated.attribution) {
      correlated.attribution = {
        ...correlated.attribution,
        failureMode: correlated.attribution.failureModeMessage
          ? t('en', correlated.attribution.failureModeMessage.key, correlated.attribution.failureModeMessage.params)
          : correlated.attribution.failureMode,
        ruledOut: correlated.attribution.ruledOutMessages
          ? correlated.attribution.ruledOutMessages.map((m) => t('en', m.key, m.params))
          : correlated.attribution.ruledOut,
        missingEvidenceGaps: correlated.missingEvidenceGapMessages.map((m) => t('en', m.key, m.params)),
      };
    }
    this.deps.selfTelemetry.emitOtelSpan(
      'pipeline.stage.attribute',
      { incidentId, hasAttribution: correlated.hasSufficientEvidence, outputGuardrailValid },
      Date.now() - correlateStart
    );

    const { severity, severityReason, blastRadius } = determineSeverityAndBlastRadius({
      serviceId: targetService.id,
      sliReport,
      metrics,
      logs,
      spans,
      sloConfig: effectiveConfig,
    });

    if (
      outputGuardrailValid &&
      reasoningOut.adapterUsed === 'llm' &&
      reasoningOut.attribution?.objectKind &&
      reasoningOut.attribution?.objectName &&
      correlated.attribution
    ) {
      correlated.attribution = {
        ...correlated.attribution,
        objectKind: reasoningOut.attribution.objectKind,
        objectName: reasoningOut.attribution.objectName,
        field: reasoningOut.attribution.field ?? correlated.attribution.field,
      };
    }

    const killSwitch = await this.deps.store.getGlobalKillSwitch();
    const hasValidAttribution = correlated.hasSufficientEvidence && outputGuardrailValid;
    const initialStatus = hasValidAttribution ? 'ATTRIBUTED' : 'NEEDS_REVIEW';

    const incident: Incident = {
      id: incidentId,
      scenarioId: id,
      serviceId: targetService.id,
      summary: t('en', 'incident.service.anomalySummary', {
        scenarioId: id,
        failureMode:
          correlated.attribution?.failureMode ?? t('en', 'incident.service.anomalyReview'),
      }),
      severity: hasValidAttribution ? severity : 'UNATTRIBUTED',
      severityReason,
      status: initialStatus,
      autonomyLevel: killSwitch ? 'L0' : this.deps.defaultAutonomy,
      sliReport,
      attribution: hasValidAttribution ? correlated.attribution : null,
      blastRadius,
      plan: null,
      verification: null,
      closure: null,
      reopenHistory: isRecurrence && existingIncident ? existingIncident.reopenHistory : [],
      recurrenceOfIncidentId: isRecurrence && existingIncident ? existingIncident.id : undefined,
      telemetryPath,
      analysisDegraded,
      clarificationPrompt: hasValidAttribution
        ? undefined
        : t('en', 'incident.service.clarificationPrompt', {
            gaps: correlated.missingEvidenceGapMessages
              .map((m) => t('en', m.key, m.params))
              .join('; '),
          }),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Propose recovery ladder plan if attributed and user-visible burn or subset degradation exists
    if (hasValidAttribution) {
      incident.plan = buildRecoveryLadderPlan({
        incident,
        recentChange: changes[0],
        nowIso,
        viaGitPr: this.deps.remediation.adapterName === 'git-pr',
        platformConfig: this.deps.platformConfig,
        sloConfig: effectiveConfig,
      });
      this.transitionStatus(incident, 'PLANNING');
      if (incident.plan.actions.some((a) => a.requiresApproval)) {
        this.transitionStatus(incident, 'AWAITING_APPROVAL');
      }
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
      note:
        isRecurrence && existingIncident
          ? t('en', 'incident.service.recurrenceDetected', {
              previousId: existingIncident.id,
              scenarioId: id,
            })
          : t('en', 'incident.service.detected', { scenarioId: id }),
    });
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'indicator_computed',
      actor: 'system',
      role: 'platform',
      timestamp: nowIso,
      note: t('en', 'incident.service.indicatorComputed', {
        sli: (sliReport.userVisibleSli * 100).toFixed(3),
        burn: sliReport.singleWindowBurnRate5m,
      }),
    });
    if (injectionFlagged) {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'prompt_injection_flagged',
        actor: 'input-guardrail',
        role: 'guardrail',
        timestamp: nowIso,
        note: t('en', 'incident.service.injectionFlagged'),
      });
    }
    if (incident.attribution) {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'cause_attributed',
        actor: reasoningOut.adapterUsed,
        role: 'platform',
        timestamp: nowIso,
        note: t('en', 'incident.service.attributed', {
          kind: incident.attribution.objectKind,
          name: incident.attribution.objectName,
          field: incident.attribution.field,
          prev: incident.attribution.previousValue,
          curr: incident.attribution.currentValue,
        }),
      });
    } else {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'cause_declined',
        actor: reasoningOut.adapterUsed,
        role: 'platform',
        timestamp: nowIso,
        note: t('en', 'incident.service.declined', {
          gaps: correlated.missingEvidenceGaps.join('; '),
        }),
      });
    }

    // Record calibration entry (R14): mark unverified until verified closure or operator correction
    await this.deps.store.saveCalibration({
      id: `CAL-${incident.id}`,
      incidentId: incident.id,
      predictedObject: correlated.attribution
        ? `${correlated.attribution.objectKind}/${correlated.attribution.objectName}`
        : 'ABSTAINED',
      actualObject: correlated.hasSufficientEvidence ? 'UNVERIFIED' : 'ABSTAINED',
      wasCorrect: !correlated.hasSufficientEvidence,
      wasAbstention: !correlated.hasSufficientEvidence,
      abstentionCorrect: !correlated.hasSufficientEvidence,
      evidencePathsValid: (correlated.attribution?.evidenceLinks.length ?? 0) > 0 || !correlated.hasSufficientEvidence,
      recordedAt: nowIso,
    });

    const hasSelfHealConflict =
      changes.some((ch) => ch.self_heal_enabled) ||
      Boolean(
        incident.plan?.actions.some((a) =>
          (a.refusalReason?.key?.toLowerCase() ?? '').includes('selfheal')
        )
      );
    if (hasSelfHealConflict) {
      this.deps.selfTelemetry.recordSelfHealRevert(
        incident.attribution?.objectName ?? incident.serviceId
      );
    } else {
      this.deps.selfTelemetry.clearSelfHealAlert();
    }

    await this.deps.notification.notify({
      incidentId: incident.id,
      severity: incident.severity,
      title: incident.summary,
      message: incident.severityReason.key,
      params: incident.severityReason.params,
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
    const effectiveRole = this.assertPermission(payload.role, 'incident:propose');
    if (!payload.actor || (!payload.decline && (!payload.object_kind || !payload.object_name || !payload.field))) {
      throw new AppError(400, 'INVALID_INPUT', 'Missing required attribution fields', 'Provide object_kind, object_name, field, and actor', 'error.invalidInput', { detail: 'attribution' });
    }
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    if (payload.decline) {
      this.transitionStatus(incident, 'NEEDS_REVIEW');
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'cause_declined',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: payload.decline_reason ?? t('en', 'incident.service.operatorDeclined'),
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
        reason: t('en', 'incident.service.operatorCorrected', {
          kind: payload.object_kind,
          name: payload.object_name,
          field: payload.field,
        }),
        actor: payload.actor,
        createdAt: nowIso,
      });

      // R14: Update CalibrationRecord so GET /calibration reflects real precision
      const calibrations = await this.deps.store.listCalibrations();
      const existingCal = calibrations.find((c) => c.incidentId === incident.id);
      if (existingCal) {
        await this.deps.store.saveCalibration({
          ...existingCal,
          actualObject: `${payload.object_kind}/${payload.object_name}`,
          wasCorrect: false,
          recordedAt: nowIso,
        });
      }

      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'operator_correction',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.operatorCorrected', {
          kind: payload.object_kind,
          name: payload.object_name,
          field: payload.field,
        }),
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
      failureMode: incident.attribution?.failureMode ?? t('en', 'attribution.manualConfirmation'),
      ruledOut: payload.ruled_out,
      evidenceLinks: incident.attribution?.evidenceLinks ?? [],
      missingEvidenceGaps: [],
      operatorCorrected: wasCorrected,
    };
    if (incident.status !== 'ATTRIBUTED') {
      if (incident.status === 'NEEDS_REVIEW' || incident.status === 'DETECTED' || incident.status === 'RESOLVED' || incident.status === 'ESCALATED') {
        this.transitionStatus(incident, 'ATTRIBUTING');
      }
      if (incident.status === 'ATTRIBUTING') {
        this.transitionStatus(incident, 'ATTRIBUTED');
      }
    }
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'cause_attributed',
      actor: payload.actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: t('en', 'incident.service.operatorConfirmed', {
        kind: payload.object_kind,
        name: payload.object_name,
        field: payload.field,
      }),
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
    const effectiveRole = this.assertPermission(payload.role, 'incident:propose');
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
        role: effectiveRole,
        timestamp: nowIso,
        note: incident.severityReason.key,
        messageKey: incident.severityReason.key,
        params: incident.severityReason.params,
        beforeValue: prev,
        afterValue: payload.severity,
      });
    }
    if (payload.request_review) {
      this.transitionStatus(incident, 'NEEDS_REVIEW');
    }
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    return incident;
  }

  async proposePlan(
    incidentId: string,
    actor: string,
    role?: OperatorRole
  ): Promise<RemediationPlan> {
    const effectiveRole = this.assertPermission(role, 'incident:propose');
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
    if (incident.status !== 'PLANNING' && incident.status !== 'AWAITING_APPROVAL') {
      this.transitionStatus(incident, 'PLANNING');
    }
    if (plan.actions.some((a) => a.requiresApproval)) {
      this.transitionStatus(incident, 'AWAITING_APPROVAL');
    } else if (incident.status !== 'PLANNING') {
      this.transitionStatus(incident, 'PLANNING');
    }
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: plan.id,
      incidentId: incident.id,
      eventType: 'plan_proposed',
      actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: t('en', 'incident.service.planProposed', { count: plan.actions.length }),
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
    const requiredPermission =
      payload.decision === 'approve'
        ? 'incident:approve'
        : payload.decision === 'reject'
          ? 'incident:reject'
          : 'incident:escalate';
    const effectiveRole = this.assertPermission(
      payload.role,
      requiredPermission,
      this.deps.platformConfig.approvalRole
    );
    const incident = await this.getIncident(incidentId);
    if (!incident.plan || incident.plan.id !== payload.plan_id) {
      throw new AppError(404, 'NOT_FOUND', `Plan ${payload.plan_id} not found`, 'Verify plan_id', 'error.notFound', { entity: payload.plan_id });
    }
    const nowIso = this.deps.clock.nowIso();

    if (payload.decision === 'approve') {
      this.transitionStatus(incident, 'EXECUTING');
      incident.plan.approvalState = 'approved';
      incident.plan.approvedBy = payload.actor;
      incident.plan.approvedAt = nowIso;
      for (const act of incident.plan.actions) {
        if (!payload.action_id || act.id === payload.action_id) {
          act.status = 'approved';
        }
      }
      await this.appendEvent({
        entityId: incident.plan.id,
        incidentId: incident.id,
        eventType: 'approval_requested',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.planApproved', { planId: incident.plan.id }),
      });
    } else if (payload.decision === 'reject') {
      this.transitionStatus(incident, 'NEEDS_REVIEW');
      incident.plan.approvalState = 'rejected';
      await this.appendEvent({
        entityId: incident.plan.id,
        incidentId: incident.id,
        eventType: 'action_refused',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: payload.reason ?? t('en', 'incident.service.planRejected'),
      });
    } else {
      this.transitionStatus(incident, 'ESCALATED');
      incident.plan.approvalState = 'escalated';
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'incident_escalated',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: payload.reason ?? t('en', 'incident.service.planEscalated'),
      });
    }

    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.deps.notification.notify({
      incidentId: incident.id,
      severity: incident.severity,
      title: `notif.${payload.decision}`,
      message: incident.summary,
      timestamp: nowIso,
    });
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
    const lockKey = payload.idempotency_key ? `${incidentId}:${payload.idempotency_key}` : '';
    const prev = lockKey ? this.inFlightActions.get(lockKey) : undefined;
    const run = async () => {
      if (prev) {
        await prev.catch(() => {});
      }
      return this.executeActionInternal(incidentId, payload);
    };
    if (!lockKey) {
      return run();
    }
    const current = run();
    this.inFlightActions.set(lockKey, current);
    try {
      return await current;
    } finally {
      if (this.inFlightActions.get(lockKey) === current) {
        this.inFlightActions.delete(lockKey);
      }
    }
  }

  private async executeActionInternal(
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
    const effectiveRole = this.assertPermission(payload.role, 'incident:execute');

    // 1. Field presence and type
    if (
      !payload.plan_id ||
      !payload.action_id ||
      !payload.action ||
      !payload.target ||
      !payload.idempotency_key ||
      !payload.actor
    ) {
      throw new AppError(
        400,
        'INVALID_INPUT',
        'Missing required action execution fields',
        'Provide plan_id, action_id, action, target, actor, and idempotency_key',
        'error.invalidInput',
        { detail: 'executeAction' }
      );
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
    if (action.action !== payload.action || action.target !== payload.target) {
      throw new AppError(
        400,
        'INVALID_INPUT',
        `Action/target mismatch for ${payload.action_id}`,
        `Expected ${action.action} on ${action.target}`,
        'error.invalidInput',
        { detail: 'action/target' }
      );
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
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.idempotentReplay', { key: payload.idempotency_key }),
      });
      return { incident, replayed: true, action };
    }

    // 4. Fail-closed check (14C): the state store and audit trail must accept writes
    await this.remediationGate.assertWritable();

    // 5. State preconditions (must be in PLANNING, AWAITING_APPROVAL, or EXECUTING)
    const executableStatuses: IncidentStatus[] = ['PLANNING', 'AWAITING_APPROVAL', 'EXECUTING'];
    if (!executableStatuses.includes(incident.status)) {
      throw new AppError(
        409,
        'INVALID_TRANSITION',
        `Cannot execute action while incident is in ${incident.status}`,
        `Current status: ${incident.status}`,
        'error.conflictTransition',
        { status: incident.status }
      );
    }

    // 4 & 5. Safety Chain (human-recency, emergency, self-heal, sync-window, blast-radius, autonomy, approval)
    const recentChange = await this.enforceSafetyChain({
      incident,
      action,
      actor: payload.actor,
      role: payload.role,
      now,
      isHumanApproved: incident.plan.approvalState === 'approved' || action.status === 'approved',
    });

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

    if (this.deps.remediationExecutionMode === 'async') {
      if (incident.status === 'PLANNING') {
        this.transitionStatus(incident, 'EXECUTING');
      }
      action.status = 'queued';
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      await this.deps.store.enqueueOutbox({
        id: `OUT-${Date.now()}`,
        incidentId: incident.id,
        actionId: action.id,
        planId: incident.plan.id,
        idempotencyKey: payload.idempotency_key,
        payload: { action: action.action, target: action.target },
        status: 'queued',
        attempts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      await this.deps.store.saveIdempotencyRecord(
        payload.idempotency_key,
        200,
        JSON.stringify({ incidentId: incident.id, actionId: action.id, status: 'queued' }),
        nowIso
      );
      await this.appendEvent({
        entityId: action.id,
        incidentId: incident.id,
        eventType: 'plan_proposed',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.actionQueued', { action: action.action }),
      });
      return { incident, replayed: false, action };
    }

    // Sync mode: record intent (idempotency key + action_executing) before the side effect runs.
    const writeAhead = {
      incident,
      action,
      actor: payload.actor,
      role: effectiveRole,
      idempotencyKey: payload.idempotency_key,
    };
    await this.remediationGate.writeAhead(writeAhead);
    const execResult = await this.deps.remediation
      .execute({ action, dryRun: false, selfHealEnabled: recentChange?.self_heal_enabled })
      .catch((error: unknown) => this.remediationGate.recordExecutionFailure({ ...writeAhead, error }));
    try {
      await this.recordSyncExecution({
        incident,
        action,
        execResult,
        actor: payload.actor,
        role: effectiveRole,
        idempotencyKey: payload.idempotency_key,
        nowIso: this.deps.clock.nowIso(),
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      await this.remediationGate.reportPersistFailure(action, payload.idempotency_key);
    }
    return { incident, replayed: false, action };
  }

  private async recordSyncExecution(params: {
    incident: Incident;
    action: RemediationAction;
    execResult: RemediationResult;
    actor: string;
    role: OperatorRole;
    idempotencyKey: string;
    nowIso: string;
  }): Promise<void> {
    const { incident, action, execResult, actor, idempotencyKey, nowIso } = params;
    const effectiveRole = params.role;
    const plan = incident.plan;
    if (!plan) return;

    if (execResult.revertedBySelfHeal) {
      this.deps.selfTelemetry.recordSelfHealRevert(action.target);
      action.status = 'refused';
      this.transitionStatus(incident, 'ESCALATED');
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

    if (incident.status === 'PLANNING') {
      this.transitionStatus(incident, 'EXECUTING');
    }
    this.transitionStatus(incident, 'VERIFYING');
    action.status = 'executed';
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);

    await this.deps.store.enqueueOutbox({
      id: `OUT-${Date.now()}`,
      incidentId: incident.id,
      actionId: action.id,
      planId: plan.id,
      idempotencyKey,
      payload: { action: action.action, target: action.target },
      status: 'completed',
      attempts: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await this.appendEvent({
      entityId: action.id,
      incidentId: incident.id,
      eventType: 'action_executed',
      actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: execResult.message,
      beforeValue: execResult.beforeValue,
      afterValue: execResult.afterValue,
    });

    await this.deps.notification.notify({
      incidentId: incident.id,
      severity: incident.severity,
      title: 'notif.actionExecuted',
      message: execResult.message,
      timestamp: nowIso,
    });
  }

  /** Runs the safety chain; persists and throws a 409 refusal when blocked, else returns the matched change. */
  private async enforceSafetyChain(params: {
    incident: Incident;
    action: RemediationAction;
    actor: string;
    role?: OperatorRole;
    now: Date;
    isHumanApproved: boolean;
  }): Promise<ChangeEventRecord | undefined> {
    const { incident, action, actor, role, now, isHumanApproved } = params;
    const bundle = await this.deps.store.getTelemetryBundle(incident.scenarioId);
    const recentChange =
      bundle?.changes.find((c) => c.id === incident.attribution?.changeEventId) ??
      bundle?.changes.find(
        (c) => `${c.object_kind}/${c.object_name}` === action.target || action.target.includes(c.object_name)
      ) ??
      bundle?.changes[0];
    const killSwitchActive = await this.deps.store.getGlobalKillSwitch();

    const safetyDecision = this.safetyChain.evaluate({
      action,
      autonomyLevel: incident.autonomyLevel,
      actor,
      actorRole: role,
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
    if (safetyDecision.allowed) return recentChange;

    action.refusalReason = safetyDecision.reason;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: action.id,
      incidentId: incident.id,
      eventType: 'action_refused',
      actor,
      role: role ?? 'auto-agent',
      timestamp: now.toISOString(),
      note: `Refused by ${safetyDecision.guardName}`,
      messageKey: safetyDecision.reason?.key,
      params: safetyDecision.reason?.params,
    });

    const codeMap: Record<string, { code: string; key: string }> = {
      'human-recency': { code: 'HUMAN_RECENCY_CONFLICT', key: 'error.conflictHumanRecency' },
      'self-heal-ownership': { code: 'SELF_HEAL_CONFLICT', key: 'error.conflictSelfHeal' },
      approval: { code: 'APPROVAL_REQUIRED', key: 'error.conflictApproval' },
    };
    const mapped = codeMap[safetyDecision.guardName] ?? { code: 'POLICY_CONFLICT', key: 'error.conflictApproval' };
    throw new AppError(
      409,
      mapped.code,
      `Action refused by ${safetyDecision.guardName}`,
      `Retained status ${incident.status}`,
      mapped.key,
      safetyDecision.reason?.params
    );
  }

  async recordVerification(
    incidentId: string,
    payload: {
      cause_removed: boolean;
      symptom_resolved: boolean;
      hold_period_seconds?: number;
      actor: string;
      role?: OperatorRole;
      note: string;
    }
  ): Promise<Incident> {
    const effectiveRole = this.assertPermission(payload.role, 'incident:verify');
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    if (incident.status === 'PLANNING' || incident.status === 'AWAITING_APPROVAL') {
      this.transitionStatus(incident, 'EXECUTING');
    }
    if (incident.status === 'EXECUTING') {
      this.transitionStatus(incident, 'VERIFYING');
    }

    const requiredHoldSeconds = this.deps.sloConfig.verificationHoldPeriodSeconds ?? 60;
    const effectiveHoldSeconds = payload.hold_period_seconds ?? requiredHoldSeconds;
    const holdPeriodMet = effectiveHoldSeconds >= requiredHoldSeconds;

    // R8: Re-evaluate SLI against current telemetry when available
    const bundle = await this.deps.store.getTelemetryBundle(incident.scenarioId);
    const svc =
      this.deps.sloConfig.services.find((s) => s.id === incident.serviceId) ??
      this.deps.sloConfig.services[0];
    const r8Report =
      bundle && svc
        ? bundle.requests.length > 0
          ? computeSliFromRequests(bundle.requests, svc, this.deps.sloConfig)
          : computeSliFromMetrics(bundle.metrics, svc, this.deps.sloConfig)
        : null;
    if (r8Report) {
      this.deps.selfTelemetry.emitOtelLog(
        `R8 verification check for ${incident.id}: sli=${r8Report.userVisibleSli}, burn=${r8Report.singleWindowBurnRate5m}x`,
        'INFO',
        { incidentId: incident.id, holdPeriodMet }
      );
    }

    if (payload.cause_removed && (!payload.symptom_resolved || !holdPeriodMet)) {
      // Scenario M or hold period not yet elapsed -> hold/return to PLANNING
      incident.verification = {
        causeRemoved: true,
        symptomResolved: false,
        holdPeriodSeconds: effectiveHoldSeconds,
        verifiedAt: nowIso,
        verifiedBy: payload.actor,
        note: holdPeriodMet
          ? payload.note
          : `${payload.note} (hold period ${effectiveHoldSeconds}s < required ${requiredHoldSeconds}s)`,
      };
      this.transitionStatus(incident, 'PLANNING');
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'recovery_verified',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.causeRemovedSymptomPersists', { note: incident.verification.note }),
      });
      return incident;
    }

    if (!payload.symptom_resolved) {
      this.transitionStatus(incident, 'PLANNING');
      incident.updatedAt = nowIso;
      await this.deps.store.saveIncident(incident);
      return incident;
    }

    this.transitionStatus(incident, 'VERIFYING');
    incident.verification = {
      causeRemoved: payload.cause_removed,
      symptomResolved: true,
      holdPeriodSeconds: effectiveHoldSeconds,
      verifiedAt: nowIso,
      verifiedBy: payload.actor,
      note: payload.note,
    };
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'recovery_verified',
      actor: payload.actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: payload.note,
    });
    return incident;
  }

  async closeIncident(
    incidentId: string,
    payload: { actor: string; role?: OperatorRole; recovery_summary: string }
  ): Promise<Incident> {
    const effectiveRole = this.assertPermission(payload.role, 'incident:close');
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    if (!incident.verification?.symptomResolved) {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'action_refused',
        actor: payload.actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.closureRefusedNoVerification'),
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

    this.transitionStatus(incident, 'RESOLVED', {
      hasVerification: true,
      hasClosure: true,
    });

    incident.closure = closure;
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    if (incident.attribution && incident.verification?.causeRemoved) {
      const predicted = `${incident.attribution.objectKind}/${incident.attribution.objectName}`;
      const existingCal = (await this.deps.store.listCalibrations()).find(
        (c) => c.incidentId === incident.id
      );
      if (existingCal && existingCal.actualObject === 'UNVERIFIED') {
        await this.deps.store.saveCalibration({
          ...existingCal,
          actualObject: predicted,
          wasCorrect: true,
          recordedAt: nowIso,
        });
      }
    }
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'incident_resolved',
      actor: payload.actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: t('en', 'incident.service.resolved', {
        summary: payload.recovery_summary,
        budget: closure.errorBudgetConsumedPercent,
      }),
    });
    await this.deps.notification.notify({
      incidentId: incident.id,
      severity: 'SEV-3',
      title: 'notif.incidentResolved',
      message: payload.recovery_summary,
      timestamp: nowIso,
    });
    return incident;
  }

  async reopenIncident(
    incidentId: string,
    payload: { actor: string; role?: OperatorRole; reason: string }
  ): Promise<Incident> {
    const effectiveRole = this.assertPermission(payload.role, 'incident:reopen');
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();

    this.transitionStatus(incident, 'ATTRIBUTING', { isReopen: true });
    if (incident.closure) {
      incident.reopenHistory.push({
        reopenedAt: nowIso,
        reopenedBy: payload.actor,
        reason: payload.reason,
        previousClosure: incident.closure,
      });
    }
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'incident_reopened',
      actor: payload.actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: payload.reason,
    });
    return incident;
  }

  private async dispatchAgentTool(
    tool: string,
    args: Record<string, unknown>,
    incident: Incident
  ): Promise<string> {
    const start = Date.now();
    let result = '';
    if (tool === 'query_metrics') {
      const res = await this.deps.metrics.queryMetrics({
        scenarioId: incident.scenarioId,
        service: (args['service'] as string | undefined) ?? incident.serviceId,
      });
      result = `queried ${res.series.length} metric series`;
    } else if (tool === 'query_logs') {
      const res = await this.deps.logs.queryLogs({
        scenarioId: incident.scenarioId,
        service: (args['service'] as string | undefined) ?? incident.serviceId,
      });
      result = `queried ${res.logs.length} log lines`;
    } else if (tool === 'get_trace') {
      const res = await this.deps.traces.queryTraces({
        scenarioId: incident.scenarioId,
        service: (args['service'] as string | undefined) ?? incident.serviceId,
      });
      result = `fetched ${res.spans.length} trace spans`;
    } else if (tool === 'list_changes') {
      const res = await this.deps.changes.listChanges({ scenarioId: incident.scenarioId });
      result = `listed ${res.changes.length} change events`;
    } else if (tool === 'propose_attribution') {
      result = incident.attribution
        ? `confirmed attribution ${incident.attribution.objectKind}/${incident.attribution.objectName}`
        : 'no attribution available to propose';
    } else if (tool === 'propose_plan') {
      if (!incident.plan) {
        const plan = await this.proposePlan(incident.id, 'bounded-agent');
        result = `proposed plan ${plan.id} with ${plan.actions.length} action(s)`;
      } else {
        result = `existing plan ${incident.plan.id} retained`;
      }
    } else if (tool === 'open_revert_pr') {
      const rollback = incident.plan?.actions.find((a) => a.action === 'roll_back');
      const dryRun = Boolean(args['dry_run']);
      const viaGitPr =
        this.deps.remediation.adapterName === 'git-pr' || this.deps.remediation.adapterName === 'git-pr-saga';
      const alreadyApplied =
        rollback && !dryRun ? await this.deps.store.getIdempotencyRecord(rollback.idempotencyKey) : null;
      if (rollback && alreadyApplied) {
        result = t('en', 'incident.service.idempotentReplay', { key: rollback.idempotencyKey });
      } else if (rollback && viaGitPr) {
        const killSwitch = await this.deps.store.getGlobalKillSwitch();
        const safety = this.safetyChain.evaluate({
          action: rollback,
          autonomyLevel: incident.autonomyLevel,
          actor: 'bounded-agent',
          approvalRole: this.deps.platformConfig.approvalRole,
          isHumanApproved: incident.plan?.approvalState === 'approved',
          alreadyAppliedIdempotencyKey: false,
          now: this.deps.clock.now(),
          humanRecencyMinutes: this.deps.sloConfig.humanRecencyMinutes,
          gitopsSyncWindowSeconds: this.deps.sloConfig.gitopsSyncWindowSeconds,
          emergencyPatterns: this.deps.sloConfig.emergencyPatterns,
          killSwitchActive: killSwitch,
        });
        if (!safety.allowed) {
          result = safety.reason ? t('en', safety.reason.key, safety.reason.params) : 'blocked by policy guardrail';
        } else if (!dryRun && !(await this.remediationGate.probe())) {
          result = t('en', 'error.storeUnavailable');
        } else {
          const writeAhead = {
            incident,
            action: rollback,
            actor: 'bounded-agent',
            role: 'auto-agent',
            idempotencyKey: rollback.idempotencyKey,
          };
          if (!dryRun) await this.remediationGate.writeAhead(writeAhead);
          const execRes = await this.deps.remediation
            .execute({ action: rollback, dryRun })
            .catch((error: unknown) =>
              dryRun ? Promise.reject(error) : this.remediationGate.recordExecutionFailure({ ...writeAhead, error })
            );
          result = execRes.message;
          if (!dryRun) {
            rollback.status = execRes.executed ? 'executed' : 'refused';
            incident.updatedAt = this.deps.clock.nowIso();
            await this.deps.store.saveIncident(incident);
            await this.appendEvent({
              entityId: rollback.id,
              incidentId: incident.id,
              eventType: execRes.executed ? 'action_executed' : 'action_refused',
              actor: 'bounded-agent',
              role: 'auto-agent',
              timestamp: incident.updatedAt,
              note: execRes.message,
              beforeValue: execRes.beforeValue,
              afterValue: execRes.afterValue,
            });
          }
        }
      } else {
        result = 'revert PR skipped (requires git-pr adapter and rollback action)';
      }
    }
    this.deps.selfTelemetry.emitOtelSpan(
      `agent.tool.${tool}`,
      { incidentId: incident.id, tool },
      Date.now() - start
    );
    return result;
  }

  // Bounded Agent Operations (R15 & R16)
  async runAgentLoop(
    incidentId: string,
    role?: OperatorRole
  ): Promise<{
    incident: Incident;
    trajectory: AgentTrajectoryStep[];
  }> {
    return this.withTelemetryCycle(`agent:${incidentId}`, () => this.runAgentLoopCycle(incidentId, role));
  }

  private async runAgentLoopCycle(
    incidentId: string,
    role?: OperatorRole
  ): Promise<{
    incident: Incident;
    trajectory: AgentTrajectoryStep[];
  }> {
    this.assertPermission(role, 'agent:run');
    const incident = await this.getIncident(incidentId);
    const storedBundle = await this.deps.store.getTelemetryBundle(incident.scenarioId);
    let metrics = storedBundle?.metrics ?? [];
    let logs = storedBundle?.logs ?? [];
    let spans = storedBundle?.spans ?? [];
    let changes = storedBundle?.changes ?? [];
    if (!storedBundle) {
      const [metRes, logRes, trcRes, chgRes] = await Promise.all([
        this.deps.metrics.queryMetrics({ scenarioId: incident.scenarioId, service: incident.serviceId }),
        this.deps.logs.queryLogs({ scenarioId: incident.scenarioId, service: incident.serviceId }),
        this.deps.traces.queryTraces({ scenarioId: incident.scenarioId }),
        this.deps.changes.listChanges({ scenarioId: incident.scenarioId }),
      ]);
      metrics = metRes.series;
      logs = logRes.logs;
      spans = trcRes.spans;
      changes = chgRes.changes;
    }
    const validIds = new Set<string>([
      ...metrics.map((m) => m.id),
      ...logs.map((l) => l.id),
      ...spans.map((s) => s.id),
      ...changes.map((c) => c.id),
    ]);

    const untrustedTexts = [
      ...logs.map((l) => ({ source: `log:${l.id}`, text: l.message })),
      ...changes.map((c) => ({ source: `change:${c.id}`, text: c.message })),
    ];

    const priorSteps = await this.deps.store.getTrajectory(incidentId);
    const startStep = priorSteps.length + 1;
    const recentSignatures: string[] = [];
    let tokensUsed = 0;
    const loopStartMs = Date.now();
    const oneHourAgoMs = loopStartMs - 3600_000;
    const historyEvents = await this.deps.store.getHistory(incidentId);
    let actionsLastHour = historyEvents.filter(
      (h) => h.eventType === 'action_executed' && new Date(h.timestamp).getTime() >= oneHourAgoMs
    ).length;

    const priorCorrections = await this.deps.store.listCorrections(incident.serviceId);
    const maxSteps = Math.max(1, this.deps.agentLimits.maxSteps);
    const toolSequence = [
      'query_metrics',
      'query_logs',
      'get_trace',
      'list_changes',
      'propose_attribution',
      'propose_plan',
      ...(maxSteps >= 7 && this.deps.remediation.adapterName.startsWith('git-pr')
        ? ['open_revert_pr']
        : []),
    ];

    const preInputCheck = evaluateInputGuardrail(untrustedTexts, this.deps.platformConfig.guardrails);
    const sanitizedMap = new Map(preInputCheck.sanitizedTexts.map((s) => [s.source, s.text]));
    const sanitizedLogs = logs.map((l) => ({
      ...l,
      message: sanitizedMap.get(`log:${l.id}`) ?? l.message,
    }));
    const sanitizedChanges = changes.map((c) => ({
      ...c,
      message: sanitizedMap.get(`change:${c.id}`) ?? c.message,
    }));

    const reasoning = await this.deps.reasoning.analyze({
      incidentId: incident.id,
      serviceId: incident.serviceId,
      summary: incident.summary,
      metrics,
      logs: sanitizedLogs,
      spans,
      changes: sanitizedChanges,
      priorCorrections,
    });
    this.deps.selfTelemetry.emitOtelSpan(
      'agent.reasoning.analyze',
      { incidentId: incident.id, step: startStep, adapter: reasoning.adapterUsed },
      reasoning.durationMs
    );

    let parsedReasoningMeta: {
      tool?: string;
      planSignature?: string;
      repeatCount?: number;
      proposed_diff?: string;
      causal_narrative?: string;
      object_kind?: string;
      object_name?: string;
      field?: string;
    } | null = null;
    if (reasoning.rawText) {
      try {
        parsedReasoningMeta = JSON.parse(reasoning.rawText) as {
          tool?: string;
          planSignature?: string;
          repeatCount?: number;
          proposed_diff?: string;
          causal_narrative?: string;
          object_kind?: string;
          object_name?: string;
          field?: string;
        };
      } catch {
        // Malformed JSON caught by OutputGuardrail
      }
    }

    for (let i = 0; i < maxSteps; i++) {
      if (await this.deps.store.getGlobalKillSwitch()) {
        incident.autonomyLevel = 'L0';
        incident.updatedAt = this.deps.clock.nowIso();
        await this.deps.store.saveIncident(incident);
        await this.appendEvent({
          entityId: incident.id,
          incidentId: incident.id,
          eventType: 'incident_escalated',
          actor: 'kill-switch',
          role: 'guardrail',
          timestamp: this.deps.clock.nowIso(),
          note: t('en', 'incident.service.killSwitchActivated'),
        });
        break;
      }

      const stepTokens = i === 0 ? reasoning.tokensUsed : 0;
      const stepDurationMs = i === 0 ? reasoning.durationMs : 1;
      tokensUsed += stepTokens;

      let tool = toolSequence[Math.min(i, toolSequence.length - 1)] ?? 'propose_attribution';
      const args: Record<string, unknown> = { idempotency_key: `agent-${incident.id}-${startStep + i}` };
      if (parsedReasoningMeta) {
        if (tool === 'propose_plan' && typeof parsedReasoningMeta.proposed_diff === 'string' && parsedReasoningMeta.proposed_diff.trim()) {
          args['proposed_diff'] = parsedReasoningMeta.proposed_diff.trim();
        }
        if (tool === 'propose_attribution' && typeof parsedReasoningMeta.causal_narrative === 'string' && parsedReasoningMeta.causal_narrative.trim()) {
          args['causal_narrative'] = parsedReasoningMeta.causal_narrative.trim();
        }
        const repeatCount =
          typeof parsedReasoningMeta.repeatCount === 'number' && Number.isFinite(parsedReasoningMeta.repeatCount)
            ? parsedReasoningMeta.repeatCount
            : 1;
        if (parsedReasoningMeta.tool && (repeatCount > 1 || !toolSequence.includes(parsedReasoningMeta.tool))) {
          tool = parsedReasoningMeta.tool;
        }
        if (parsedReasoningMeta.planSignature) {
          const count = Math.min(maxSteps, Math.max(1, Math.floor(repeatCount)));
          for (let c = 0; c < count; c++) {
            recentSignatures.push(parsedReasoningMeta.planSignature);
          }
        } else {
          recentSignatures.push(`${tool}:${incident.serviceId}`);
        }
      } else {
        recentSignatures.push(`${tool}:${incident.serviceId}`);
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
          elapsedMs: Date.now() - loopStartMs,
          actionsLastHour,
          recentPlanSignatures: recentSignatures,
        },
        limits: this.deps.agentLimits,
        guardrailPolicy: this.deps.platformConfig.guardrails,
        tokensUsed: stepTokens,
        durationMs: stepDurationMs,
        reasoningSummary: `Evaluated ${reasoning.adapterUsed} output`,
      });

      if (!stepRes.blocked) {
        const dispatchSummary = await this.dispatchAgentTool(tool, args, incident);
        stepRes.step.resultSummary = `${stepRes.step.resultSummary}: ${dispatchSummary}`;
        if (this.deps.platformConfig.guardrails.writeTools.includes(tool)) {
          actionsLastHour++;
        }
      }

      await this.deps.store.appendTrajectoryStep(stepRes.step);

      if (stepRes.shouldEscalate) {
        this.transitionStatus(incident, 'ESCALATED');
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
        await this.deps.notification.notify({
          incidentId: incident.id,
          severity: 'SEV-1',
          title: 'notif.guardrailBlocked',
          message: stepRes.step.resultSummary,
          timestamp: this.deps.clock.nowIso(),
        });
        break;
      }

      if (!stepRes.blocked && (tool === 'propose_plan' || tool === 'open_revert_pr')) {
        break;
      }
      if (!stepRes.blocked && i >= toolSequence.length - 1) {
        break;
      }
    }

    return {
      incident,
      trajectory: await this.deps.store.getTrajectory(incidentId),
    };
  }

  async setAutonomyLevel(
    incidentId: string,
    level: AutonomyLevel,
    actor: string,
    role?: OperatorRole
  ): Promise<Incident> {
    const effectiveRole = this.assertPermission(role, 'agent:run');
    const incident = await this.getIncident(incidentId);
    const prev = incident.autonomyLevel;
    incident.autonomyLevel = level;
    incident.updatedAt = this.deps.clock.nowIso();
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'autonomy_changed',
      actor,
      role: effectiveRole,
      timestamp: this.deps.clock.nowIso(),
      note: t('en', 'incident.service.autonomyChanged', { prev, next: level }),
      beforeValue: prev,
      afterValue: level,
    });
    return incident;
  }

  public computeCounterWindowSli(
    params: Omit<CounterWindowParams, 'service' | 'config'> & { serviceId?: string }
  ) {
    const svcId =
      params.serviceId ??
      this.deps.sloConfig.defaultServiceId ??
      this.deps.platformConfig.defaultServiceId;
    const service =
      this.deps.sloConfig.services.find((s) => s.id === svcId) ?? this.deps.sloConfig.services[0];
    return computeSliFromCounterWindow({
      ...params,
      service,
      config: this.deps.sloConfig,
    });
  }

  async editPlan(
    incidentId: string,
    planId: string,
    payload: {
      actions: Array<{
        id: string;
        action?: string;
        target?: string;
        parameters?: Record<string, string>;
        requiresApproval?: boolean;
      }>;
      actor: string;
      role?: OperatorRole;
      reason?: string;
    }
  ): Promise<Incident> {
    const effectiveRole = this.assertPermission(payload.role, 'incident:propose');
    const incident = await this.getIncident(incidentId);
    if (!incident.plan || incident.plan.id !== planId) {
      throw new AppError(404, 'NOT_FOUND', `Plan ${planId} not found`, 'Unknown plan_id', 'error.notFound', { entity: planId });
    }
    const nowIso = this.deps.clock.nowIso();
    for (const edit of payload.actions) {
      const existing = incident.plan.actions.find((a) => a.id === edit.id);
      if (!existing) continue;
      if (edit.action) existing.action = edit.action;
      if (edit.target) existing.target = edit.target;
      if (edit.parameters) existing.parameters = { ...existing.parameters, ...edit.parameters };
      if (typeof edit.requiresApproval === 'boolean') existing.requiresApproval = edit.requiresApproval;
    }
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.deps.store.saveCorrection({
      id: `CORR-PLAN-${Date.now()}`,
      incidentId: incident.id,
      serviceId: incident.serviceId,
      originalCause: incident.attribution
        ? `${incident.attribution.objectKind}/${incident.attribution.objectName}.${incident.attribution.field}`
        : incident.serviceId,
      correctedObjectKind: incident.attribution?.objectKind ?? 'Plan',
      correctedObjectName: planId,
      correctedField: 'actions',
      reason: payload.reason ?? t('en', 'incident.service.planEdited', { planId }),
      actor: payload.actor,
      createdAt: nowIso,
    });
    await this.appendEvent({
      entityId: planId,
      incidentId: incident.id,
      eventType: 'plan_edited',
      actor: payload.actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: payload.reason ?? t('en', 'incident.service.planEdited', { planId }),
    });
    return incident;
  }

  async takeoverAgent(
    incidentId: string,
    actor: string,
    role?: OperatorRole,
    reason?: string
  ): Promise<Incident> {
    const effectiveRole = this.assertPermission(role, 'agent:run');
    const incident = await this.getIncident(incidentId);
    const prev = incident.autonomyLevel;
    incident.autonomyLevel = 'L0';
    incident.updatedAt = this.deps.clock.nowIso();
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'agent_takeover',
      actor,
      role: effectiveRole,
      timestamp: incident.updatedAt,
      note: reason ?? t('en', 'incident.service.agentTakeover', { actor }),
      beforeValue: prev,
      afterValue: 'L0',
    });
    return incident;
  }

  async answerClarification(
    incidentId: string,
    payload: {
      answer: string;
      object_kind?: string;
      object_name?: string;
      field?: string;
      actor: string;
      role?: OperatorRole;
    }
  ): Promise<Incident> {
    const effectiveRole = this.assertPermission(payload.role, 'incident:propose');
    if (!payload.answer || !payload.actor) {
      throw new AppError(400, 'INVALID_INPUT', 'Answer and actor are required', 'Provide answer and actor', 'error.invalidInput', { detail: 'clarification' });
    }
    const incident = await this.getIncident(incidentId);
    const nowIso = this.deps.clock.nowIso();
    incident.clarificationAnswer = payload.answer;
    if (incident.status === 'NEEDS_REVIEW') {
      this.transitionStatus(incident, 'ATTRIBUTING');
    }
    if (payload.object_kind && payload.object_name && payload.field) {
      incident.attribution = {
        objectKind: payload.object_kind,
        objectName: payload.object_name,
        field: payload.field,
        previousValue: incident.attribution?.previousValue ?? 'unknown',
        currentValue: incident.attribution?.currentValue ?? payload.answer,
        changeEventId: incident.attribution?.changeEventId ?? 'CLARIFICATION',
        commitSha: incident.attribution?.commitSha ?? 'CLARIFICATION',
        actor: payload.actor,
        mechanism: 'operator_clarification',
        failureMode: incident.attribution?.failureMode ?? t('en', 'attribution.manualConfirmation'),
        ruledOut: incident.attribution?.ruledOut ?? [],
        evidenceLinks: incident.attribution?.evidenceLinks ?? [],
        missingEvidenceGaps: [],
        operatorCorrected: true,
        correctionNote: payload.answer,
      };
      this.transitionStatus(incident, 'ATTRIBUTED');
    }
    incident.updatedAt = nowIso;
    await this.deps.store.saveIncident(incident);
    await this.appendEvent({
      entityId: incident.id,
      incidentId: incident.id,
      eventType: 'clarification_answered',
      actor: payload.actor,
      role: effectiveRole,
      timestamp: nowIso,
      note: payload.answer,
    });
    return incident;
  }

  async selfRollback(
    incidentId: string,
    actor: string,
    role?: OperatorRole
  ): Promise<{ incident: Incident; resultMessage: string }> {
    const effectiveRole = this.assertPermission(role, 'incident:execute');
    const incident = await this.getIncident(incidentId);
    const now = this.deps.clock.now();
    const nowIso = now.toISOString();
    const idempotencyKey = `self-rollback-${incident.id}-${incident.attribution?.changeEventId ?? 'none'}-${incident.reopenHistory.length}`;

    const existing = await this.deps.store.getIdempotencyRecord(idempotencyKey);
    if (existing) {
      await this.appendEvent({
        entityId: incident.id,
        incidentId: incident.id,
        eventType: 'action_replayed',
        actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.idempotentReplay', { key: idempotencyKey }),
      });
      return { incident, resultMessage: t('en', 'incident.service.idempotentReplay', { key: idempotencyKey }) };
    }

    await this.remediationGate.assertWritable();

    const rollbackAction: RemediationAction = {
      id: `ACT-SELF-RB-${Date.now()}`,
      action: 'roll_back',
      ladderLevel: 5,
      target: incident.attribution
        ? `${incident.attribution.objectKind}/${incident.attribution.objectName}`
        : `Service/${incident.serviceId}`,
      parameters: {
        field: incident.attribution?.field ?? 'platform.config',
        currentValue: incident.attribution?.currentValue ?? 'active',
        revertTo: incident.attribution?.previousValue ?? 'stable',
        via: this.deps.remediation.adapterName === 'git-pr' ? 'git_pr' : 'simulated',
      },
      idempotencyClass: 'non_idempotent',
      reversibility: 'reversible',
      blastRadiusScope: 'service',
      idempotencyKey,
      requiresApproval: false,
      status: 'approved',
    };

    const recentChange = await this.enforceSafetyChain({
      incident,
      action: rollbackAction,
      actor,
      role,
      now,
      isHumanApproved: true,
    });

    const writeAhead = { incident, action: rollbackAction, actor, role: effectiveRole, idempotencyKey };
    await this.remediationGate.writeAhead(writeAhead);
    const res = await this.deps.remediation
      .execute({ action: rollbackAction, dryRun: false, selfHealEnabled: recentChange?.self_heal_enabled ?? false })
      .catch((error: unknown) => this.remediationGate.recordExecutionFailure({ ...writeAhead, error }));
    try {
      rollbackAction.status = res.revertedBySelfHeal ? 'refused' : 'executed';
      await this.appendEvent({
        entityId: rollbackAction.id,
        incidentId: incident.id,
        eventType: 'self_rollback',
        actor,
        role: effectiveRole,
        timestamp: this.deps.clock.nowIso(),
        note: res.message,
        beforeValue: res.beforeValue,
        afterValue: res.afterValue,
      });
    } catch {
      await this.remediationGate.reportPersistFailure(rollbackAction, idempotencyKey);
    }
    return { incident, resultMessage: res.message };
  }

  async triggerKillSwitch(
    active: boolean,
    actor: string,
    role?: OperatorRole
  ): Promise<{ killSwitchActive: boolean }> {
    const effectiveRole = this.assertPermission(role, 'agent:kill_switch');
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
          role: effectiveRole,
          timestamp: this.deps.clock.nowIso(),
          note: t('en', 'incident.service.killSwitchActivated'),
        });
      }
      await this.deps.notification.notify({
        incidentId: incidents[0]?.id ?? 'GLOBAL',
        severity: 'SEV-1',
        title: 'notif.killSwitch',
        message: 'incident.service.killSwitchActivated',
        timestamp: this.deps.clock.nowIso(),
      });
    }
    return { killSwitchActive: active };
  }

  async generatePir(
    incidentId: string,
    actor: string,
    role?: OperatorRole,
    locale: 'en' | 'bn' = 'en',
    persistAudit = true
  ): Promise<PostIncidentReview> {
    const effectiveRole = this.assertPermission(role, 'incident:read');
    const incident = await this.getIncident(incidentId);
    const history = await this.deps.store.getHistory(incidentId);
    const nowIso = this.deps.clock.nowIso();

    const rootCause = incident.attribution
      ? `${incident.attribution.objectKind}/${incident.attribution.objectName}.${incident.attribution.field} (${incident.attribution.previousValue} -> ${incident.attribution.currentValue})`
      : incident.clarificationPrompt ?? t(locale, 'incident.service.anomalyReview');

    const actionItems: string[] = [];
    if (incident.attribution && incident.attribution.changeEventId !== 'NONE') {
      actionItems.push(
        t(locale, 'pir.action.policyCheck', {
          kind: incident.attribution.objectKind,
          field: incident.attribution.field,
        })
      );
    }
    if (!incident.verification?.symptomResolved) {
      actionItems.push(t(locale, 'pir.action.verifyHold'));
    }
    if (incident.sliReport.retryAmplificationFactor > (this.deps.sloConfig.severityThresholds?.retryAmplificationCircuitBreak ?? 1.05)) {
      actionItems.push(t(locale, 'pir.action.retryBudget'));
    }
    if (actionItems.length === 0) {
      actionItems.push(t(locale, 'pir.action.maintainSlo'));
    }

    const pir: PostIncidentReview = {
      id: `PIR-${incident.id}`,
      incidentId: incident.id,
      serviceId: incident.serviceId,
      severity: incident.severity,
      summary: incident.summary,
      rootCause,
      impactSummary: t(locale, 'pir.impactSummary', {
        sli: (incident.sliReport.userVisibleSli * 100).toFixed(2),
        burn: incident.sliReport.singleWindowBurnRate5m,
      }),
      timeline: history.map((h) => ({
        timestamp: h.timestamp,
        eventType: h.eventType,
        actor: h.actor,
        note: h.note,
      })),
      actionItems,
      errorBudgetConsumedPercent: incident.sliReport.errorBudgetConsumedPercent,
      generatedAt: nowIso,
      generatedBy: actor,
    };

    if (persistAudit) {
      await this.appendEvent({
        entityId: pir.id,
        incidentId: incident.id,
        eventType: 'pir_generated',
        actor,
        role: effectiveRole,
        timestamp: nowIso,
        note: t('en', 'incident.service.pirGenerated', { pirId: pir.id, actor }),
      });
    }

    return pir;
  }
}
