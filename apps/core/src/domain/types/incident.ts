import type {
  AutonomyLevel,
  IdempotencyClass,
  RecoveryLadderStep,
  Reversibility,
  Severity,
} from './services';

export type IncidentStatus =
  | 'DETECTED'
  | 'ATTRIBUTING'
  | 'ATTRIBUTED'
  | 'NEEDS_REVIEW'
  | 'PLANNING'
  | 'AWAITING_APPROVAL'
  | 'EXECUTING'
  | 'VERIFYING'
  | 'RESOLVED'
  | 'ESCALATED';

export type HistoryEventType =
  | 'incident_detected'
  | 'indicator_computed'
  | 'cause_attributed'
  | 'cause_declined'
  | 'severity_changed'
  | 'autonomy_changed'
  | 'plan_proposed'
  | 'plan_edited'
  | 'approval_requested'
  | 'action_executed'
  | 'action_replayed'
  | 'action_refused'
  | 'recovery_verified'
  | 'incident_resolved'
  | 'incident_escalated'
  | 'incident_reopened'
  | 'prompt_injection_flagged'
  | 'operator_correction'
  | 'agent_takeover'
  | 'clarification_answered'
  | 'self_rollback'
  | 'pir_generated'
  | 'action_executing'
  | 'analysis_halted_degraded';

export interface LocalizedMessage {
  key: string;
  params?: Record<string, string | number>;
}

export interface ExclusionImpact {
  ruleId: string;
  ruleName: string;
  descriptionKey: string;
  removedCount: number;
  sliWithoutExclusion: number;
}

export interface BurnRateEvaluation {
  tier: 1 | 2 | 3 | 4;
  name: string;
  longWindowMinutes: number;
  shortWindowMinutes: number;
  longBurnRate: number;
  shortBurnRate: number;
  threshold: number;
  firing: boolean;
  severity: 'page' | 'ticket';
}

export interface SliReport {
  serviceId: string;
  objective: number;
  windowDays: number;
  userVisibleSuccess: number;
  userVisibleTotal: number;
  userVisibleSli: number;
  userVisibleErrorRate: number;
  internalTotal: number;
  internalErrorCount: number;
  internalErrorRate: number;
  retryAmplificationFactor: number;
  singleWindowBurnRate5m: number;
  burnRateTiers: BurnRateEvaluation[];
  exclusionsApplied: ExclusionImpact[];
  errorBudgetTotalRequests: number;
  errorBudgetConsumedPercent: number;
  errorBudgetRemainingPercent: number;
  latencySli?: {
    thresholdMs: number;
    p99Ms: number;
    /** Omitted when the source cannot derive it (e.g. metric path without latency counters). */
    goodRatio?: number;
    firing: boolean;
    affectedRoutes: string[];
  };
  perMerchantSli?: Array<{
    merchantId: string;
    total: number;
    failed: number;
    errorRate: number;
    firing: boolean;
  }>;
  lowTrafficGuardTriggered: boolean;
  noDataAlert?: boolean;
  scrapeGapsDetected?: number;
  occurrencesVsTimeslices: {
    occurrencesErrorRate: number;
    timeslicesBadMinutes: number;
    timeslicesTotalMinutes: number;
  };
  sourcePath: 'requests' | 'metrics';
}

export interface EvidenceLink {
  type: 'metric' | 'log' | 'span' | 'change';
  id: string;
  query: string;
  summary: string;
}

export interface AttributionCandidate {
  objectKind: string;
  objectName: string;
  field: string;
  previousValue: string;
  currentValue: string;
  changeEventId: string;
  commitSha: string;
  mechanism: string;
  score: number;
  sourcesSearched: string[];
}

export interface AttributionRecord {
  objectKind: string;
  objectName: string;
  field: string;
  previousValue: string;
  currentValue: string;
  changeEventId: string;
  commitSha: string;
  actor: string;
  mechanism: string;
  failureMode: string;
  failureModeMessage?: LocalizedMessage;
  ruledOut: string[];
  ruledOutMessages?: LocalizedMessage[];
  evidenceLinks: EvidenceLink[];
  missingEvidenceGaps: string[];
  missingEvidenceGapMessages?: LocalizedMessage[];
  candidates?: AttributionCandidate[];
  operatorCorrected?: boolean;
  correctionNote?: string;
}

export interface BlastRadius {
  affectedServices: string[];
  affectedRoutes: string[];
  affectedJourneys: string[];
  affectedPods: string[];
  userVisibleRequestCount: number;
  userVisibleErrorRate: number;
  internalErrorRate: number;
  retryAmplificationFactor: number;
}

export interface RemediationAction {
  id: string;
  action: RecoveryLadderStep;
  ladderLevel: number;
  target: string;
  parameters: Record<string, string>;
  idempotencyClass: IdempotencyClass;
  reversibility: Reversibility;
  blastRadiusScope: 'single_route' | 'single_pod' | 'service' | 'mesh_wide';
  idempotencyKey: string;
  requiresApproval: boolean;
  status:
    | 'pending'
    | 'approved'
    | 'rejected'
    | 'queued'
    | 'executing'
    | 'executed'
    | 'replayed'
    | 'refused'
    | 'compensated';
  refusalReason?: LocalizedMessage;
}

export interface RemediationPlan {
  id: string;
  incidentId: string;
  actions: RemediationAction[];
  approvalState: 'pending' | 'approved' | 'rejected' | 'escalated';
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
}

export interface VerificationRecord {
  causeRemoved: boolean;
  symptomResolved: boolean;
  holdPeriodSeconds: number;
  verifiedAt: string;
  verifiedBy: string;
  note: string;
}

export interface ClosureRecord {
  closedAt: string;
  closedBy: string;
  recoverySummary: string;
  errorBudgetConsumedPercent: number;
}

export interface Incident {
  id: string;
  scenarioId: string;
  serviceId: string;
  summary: string;
  severity: Severity;
  severityReason: LocalizedMessage;
  status: IncidentStatus;
  autonomyLevel: AutonomyLevel;
  sliReport: SliReport;
  attribution: AttributionRecord | null;
  blastRadius: BlastRadius;
  plan: RemediationPlan | null;
  verification: VerificationRecord | null;
  closure: ClosureRecord | null;
  reopenHistory: Array<{ reopenedAt: string; reopenedBy: string; reason: string; previousClosure: ClosureRecord }>;
  recurrenceOfIncidentId?: string;
  /** Telemetry path that supplied the metric series for this analysis (live path id, 'fixture-replay', ...). */
  telemetryPath?: string;
  analysisDegraded?: boolean;
  clarificationPrompt?: string;
  clarificationAnswer?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEvent {
  id: string;
  entityId: string;
  incidentId: string;
  eventType: HistoryEventType;
  actor: string;
  role: string;
  timestamp: string;
  note: string;
  messageKey?: string;
  params?: Record<string, string | number>;
  beforeValue?: string;
  afterValue?: string;
}

export interface GuardrailDecision {
  layer: 'Input' | 'Tool' | 'Output' | 'Policy' | 'Budget';
  allowed: boolean;
  reasonKey: string;
  params?: Record<string, string | number>;
}

export interface AgentTrajectoryStep {
  id: string;
  incidentId: string;
  stepNumber: number;
  timestamp: string;
  inputDigest: string;
  reasoningSummary: string;
  tool: string;
  arguments: Record<string, unknown>;
  resultSummary: string;
  guardrailDecisions: GuardrailDecision[];
  durationMs: number;
  tokensUsed: number;
}

export interface OutboxEntry {
  id: string;
  incidentId: string;
  actionId: string;
  planId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  attempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface CalibrationRecord {
  id: string;
  incidentId: string;
  predictedObject: string;
  actualObject: string;
  wasCorrect: boolean;
  wasAbstention: boolean;
  abstentionCorrect: boolean;
  evidencePathsValid: boolean;
  recordedAt: string;
}

export interface OperatorCorrection {
  id: string;
  incidentId: string;
  serviceId: string;
  originalCause: string;
  correctedObjectKind: string;
  correctedObjectName: string;
  correctedField: string;
  reason: string;
  actor: string;
  createdAt: string;
}

export interface PostIncidentReview {
  id: string;
  incidentId: string;
  serviceId: string;
  severity: Severity;
  summary: string;
  rootCause: string;
  impactSummary: string;
  timeline: Array<{ timestamp: string; eventType: HistoryEventType; actor: string; note: string }>;
  actionItems: string[];
  errorBudgetConsumedPercent: number;
  generatedAt: string;
  generatedBy: string;
}

export type WorkerLogLevel = 'INFO' | 'WARN' | 'ERROR';

export type WorkerLogEventType =
  | 'heartbeat'
  | 'outbox_claimed'
  | 'action_executed'
  | 'action_refused'
  | 'self_heal_revert'
  | 'incident_escalated'
  | 'outbox_failed'
  | 'outbox_retried'
  | 'outbox_deferred_store_unavailable';

export interface WorkerLogEntry {
  id: string;
  workerId: string;
  timestamp: string;
  level: WorkerLogLevel;
  eventType: WorkerLogEventType;
  incidentId?: string;
  actionId?: string;
  outboxId?: string;
  message: string;
  details?: Record<string, unknown>;
}
