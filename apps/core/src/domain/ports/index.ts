import type {
  AgentTrajectoryStep,
  AttributionRecord,
  CalibrationRecord,
  HistoryEvent,
  Incident,
  OperatorCorrection,
  OutboxEntry,
  RemediationAction,
  RemediationPlan,
  VerificationRecord,
  WorkerLogEntry,
} from '../types/incident';
import type { AutonomyLevel, OperatorRole, Severity, SloSystemConfig } from '../types/services';
import type {
  ChangeEventRecord,
  LogLine,
  MetricSeries,
  RequestObservation,
  TelemetryBundle,
  TraceSpan,
} from '../types/telemetry';

// 1. Driving Port: IncidentCommand
export interface IncidentCommand {
  listIncidents(filter?: { severity?: Severity; status?: string; service?: string }): Promise<Incident[]>;
  getIncident(id: string): Promise<Incident>;
  replayScenario(scenarioId: string, configOverride?: Partial<SloSystemConfig>): Promise<Incident[]>;
  submitAttribution(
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
  ): Promise<Incident>;
  updateIncident(
    incidentId: string,
    payload: {
      severity?: Severity;
      severity_reason?: string;
      request_review?: boolean;
      actor: string;
      role?: OperatorRole;
    }
  ): Promise<Incident>;
  proposePlan(incidentId: string, actor: string): Promise<RemediationPlan>;
  handleApproval(
    incidentId: string,
    payload: {
      plan_id: string;
      action_id?: string;
      decision: 'approve' | 'reject' | 'escalate';
      actor: string;
      role?: OperatorRole;
      reason?: string;
    }
  ): Promise<Incident>;
  executeAction(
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
  ): Promise<{ incident: Incident; replayed: boolean; action: RemediationAction }>;
  recordVerification(
    incidentId: string,
    payload: {
      cause_removed: boolean;
      symptom_resolved: boolean;
      hold_period_seconds?: number;
      actor: string;
      note: string;
    }
  ): Promise<Incident>;
  closeIncident(
    incidentId: string,
    payload: {
      actor: string;
      recovery_summary: string;
    }
  ): Promise<Incident>;
  reopenIncident(
    incidentId: string,
    payload: {
      actor: string;
      reason: string;
    }
  ): Promise<Incident>;
}

// Telemetry query metadata shared by MetricsQuery, LogQuery and TraceQuery results.
export interface TelemetryPathError {
  path: string;
  error: string;
}

export interface TelemetryQueryMeta {
  degraded?: boolean;
  error?: string;
  /** Which path answered: a live path id, 'fixture-replay', or 'none'. */
  pathUsed?: string;
  pathErrors?: TelemetryPathError[];
  /** True when every path failed and no data source answered at all. */
  allPathsFailed?: boolean;
}

export interface MetricsQueryParams {
  scenarioId?: string;
  service?: string;
  metricName?: string;
  promql?: string;
  limit?: number;
}

export interface RequestsQueryParams {
  scenarioId?: string;
  service?: string;
  limit?: number;
}

export interface LogsQueryParams {
  scenarioId?: string;
  service?: string;
  traceId?: string;
  logql?: string;
  limit?: number;
}

export interface TracesQueryParams {
  scenarioId?: string;
  service?: string;
  traceId?: string;
  traceql?: string;
  limit?: number;
}

// 2. Driven Port: MetricsQuery
export interface MetricsQuery {
  readonly adapterName: string;
  queryMetrics(params: MetricsQueryParams): Promise<{ series: MetricSeries[] } & TelemetryQueryMeta>;
  queryRequests(params: RequestsQueryParams): Promise<{ requests: RequestObservation[] } & TelemetryQueryMeta>;
}

// 3. Driven Port: LogQuery
export interface LogQuery {
  readonly adapterName: string;
  queryLogs(params: LogsQueryParams): Promise<{ logs: LogLine[] } & TelemetryQueryMeta>;
}

// 4. Driven Port: TraceQuery
export interface TraceQuery {
  readonly adapterName: string;
  queryTraces(params: TracesQueryParams): Promise<{ spans: TraceSpan[] } & TelemetryQueryMeta>;
}

// Groups telemetry queries into one analysis cycle so outbound load can be bounded and measured.
export interface TelemetryCycleTracker {
  beginCycle(label: string): void;
  endCycle(): void;
}

// 5. Driven Port: ChangeEvent
export interface ChangeEvent {
  readonly adapterName: string;
  listChanges(params: {
    scenarioId?: string;
    repository?: string;
    path?: string;
    objectName?: string;
  }): Promise<{ changes: ChangeEventRecord[]; sourcesSearched: string[]; degraded?: boolean }>;
}

// 6. Driven Port: Remediation
export interface SagaStageRecord {
  stage: string;
  status: 'completed' | 'compensated' | 'failed';
  timestamp: string;
  detail: string;
}

export interface RemediationResult {
  executed: boolean;
  revertedBySelfHeal: boolean;
  prNumber?: string;
  prStatus?: 'open' | 'merged' | 'closed' | 'conflict' | 'failed';
  prUrl?: string;
  message: string;
  beforeValue?: string;
  afterValue?: string;
  sagaStages?: SagaStageRecord[];
  conflictResolution?: 'none' | 'field_merged' | 'unresolved';
  silentRegressionPredicted?: boolean;
}

export interface Remediation {
  readonly adapterName: string;
  execute(params: {
    action: RemediationAction;
    dryRun?: boolean;
    selfHealEnabled?: boolean;
  }): Promise<RemediationResult>;
  compensate(params: {
    action: RemediationAction;
    previousResult: RemediationResult;
  }): Promise<{ compensated: boolean; message: string }>;
}

// 7. Driven Port: Reasoning
export interface ReasoningInput {
  incidentId: string;
  serviceId: string;
  summary: string;
  metrics: MetricSeries[];
  logs: LogLine[];
  spans: TraceSpan[];
  changes: ChangeEventRecord[];
  priorCorrections: OperatorCorrection[];
}

export interface ReasoningOutput {
  rawText?: string;
  attribution?: Partial<AttributionRecord>;
  proposedActions?: Array<{
    action: string;
    target: string;
    reason: string;
  }>;
  uncertaintyNote?: string;
  tokensUsed: number;
  durationMs: number;
  adapterUsed: string;
  degraded?: boolean;
}

export interface Reasoning {
  readonly adapterName: string;
  analyze(input: ReasoningInput): Promise<ReasoningOutput>;
}

// 8. Driven Port: Notification
export interface Notification {
  readonly adapterName: string;
  notify(event: {
    incidentId: string;
    severity: Severity;
    title: string;
    message: string;
    params?: Record<string, string | number>;
    timestamp: string;
  }): Promise<void>;
}

// 9. Driven Port: AuditStore
export interface AuditStore {
  isHealthy(): Promise<boolean>;
  /** Write probe: true only if the store accepts a durable write right now. */
  isWritable(): Promise<boolean>;
  saveTelemetryBundle(bundle: TelemetryBundle): Promise<void>;
  getTelemetryBundle(scenarioId: string): Promise<TelemetryBundle | null>;
  saveIncident(incident: Incident): Promise<void>;
  getIncident(id: string): Promise<Incident | null>;
  listIncidents(filter?: { severity?: Severity; status?: string; service?: string }): Promise<Incident[]>;
  appendHistory(event: HistoryEvent): Promise<void>;
  getHistory(entityId: string): Promise<HistoryEvent[]>;
  getIdempotencyRecord(key: string): Promise<{ statusCode: number; responseJson: string } | null>;
  saveIdempotencyRecord(key: string, statusCode: number, responseJson: string, createdAt: string): Promise<void>;
  enqueueOutbox(entry: OutboxEntry): Promise<void>;
  claimNextOutbox(workerId: string): Promise<OutboxEntry | null>;
  completeOutbox(id: string, status: 'completed' | 'failed'): Promise<void>;
  retryOutbox(id: string): Promise<OutboxEntry | null>;
  listOutbox(): Promise<OutboxEntry[]>;
  appendWorkerLog(entry: WorkerLogEntry): Promise<void>;
  listWorkerLogs(filters?: {
    level?: string;
    eventType?: string;
    incidentId?: string;
    q?: string;
    limit?: number;
  }): Promise<WorkerLogEntry[]>;
  listAllHistory(limit?: number): Promise<HistoryEvent[]>;
  listAllTrajectories(limit?: number): Promise<AgentTrajectoryStep[]>;
  appendTrajectoryStep(step: AgentTrajectoryStep): Promise<void>;
  getTrajectory(incidentId: string): Promise<AgentTrajectoryStep[]>;
  saveCalibration(record: CalibrationRecord): Promise<void>;
  listCalibrations(): Promise<CalibrationRecord[]>;
  saveCorrection(correction: OperatorCorrection): Promise<void>;
  listCorrections(serviceId?: string): Promise<OperatorCorrection[]>;
  getGlobalKillSwitch(): Promise<boolean>;
  setGlobalKillSwitch(active: boolean): Promise<void>;
  getSystemFlag(key: string): Promise<string | null>;
  setSystemFlag(key: string, value: string): Promise<void>;
  getVerification(incidentId: string): Promise<VerificationRecord | null>;
  resetAll(): Promise<void>;
  publishNotification?(channel: string, payload: string): Promise<void>;
  subscribeNotifications?(channel: string, onMessage: (payload: string) => void): Promise<() => void>;
  init?(): Promise<void>;
  close?(): Promise<void>;
}

// 10. Driven Port: Clock
export interface Clock {
  now(): Date;
  nowIso(): string;
}

export type { AutonomyLevel };
