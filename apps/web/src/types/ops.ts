export type Language = "bn" | "en"

export type RoleId = "sre" | "platform" | "owner" | "manager"

export type AutonomyLevel = "L0" | "L1" | "L2" | "L3"

export type ReasoningAdapter = "llm" | "rules" | "fault"
export type TelemetryAdapter = "fixture" | "live"

export type IncidentStatus =
  | "DETECTED"
  | "ATTRIBUTING"
  | "ATTRIBUTED"
  | "NEEDS_REVIEW"
  | "PLANNING"
  | "AWAITING_APPROVAL"
  | "EXECUTING"
  | "VERIFYING"
  | "RESOLVED"
  | "ESCALATED"

export type SeverityLevel = "SEV-1" | "SEV-2" | "SEV-3" | "UNATTRIBUTED"

export type NavSection =
  | "overview"
  | "sli"
  | "attribution"
  | "recovery"
  | "agent"
  | "workers"
  | "logs"
  | "observability"
  | "pir"
  | "alerts"
  | "profile"

export interface UserAccount {
  id: string
  name: LocalizedText
  email: string
  password: string
  role: RoleId
  team: string
  phone: string
}

export interface LocalizedText {
  bn: string
  en: string
}

export interface ExclusionConfig {
  excludeCanary: boolean
  excludeRateLimited: boolean
  excludeRetries: boolean
  sloObjective: number // e.g. 99.9, 99.5, 99.0
}

export interface RequestBreakdown {
  totalRawRequests: number
  rawFailedRequests: number
  canaryRequests: number
  canaryFailedRequests: number
  rateLimitedRequests: number
  duplicateRetryRequests: number
  userVisibleFailedRequests: number
}

export interface SafetyGateResult {
  id: string
  name: LocalizedText
  passed: boolean
  reason: LocalizedText
}

export interface RecoveryAction {
  id: string
  actionKey?: string
  ladderStep: number
  actionName: LocalizedText
  target: string
  idempotencyClass: "idempotent" | "non-idempotent" | "irreversible"
  reversibility: LocalizedText
  blastRadius: LocalizedText
  requiresApproval: boolean
  status: "pending" | "approved" | "executed" | "refused" | "replayed"
}

export interface AgentTrajectoryStep {
  step: number
  tool: string
  arguments: string
  summary: LocalizedText
  guardrailCategory: "Input" | "Tool" | "Output" | "Policy" | "Budget"
  guardrailVerdicts?: Array<{ layer: string; allowed: boolean }>
  guardrail: LocalizedText
  guardrailStatus: "pass" | "blocked" | "warn"
  durationMs: number
  tokens: number
}

export interface HistoryEvent {
  id: string
  timestamp: string // ISO UTC+6
  actor: string
  role: LocalizedText
  eventType: string
  note: LocalizedText
}

export interface ExclusionAppliedItem {
  ruleId: string
  ruleName: string
  removedCount: number
  sliWithoutExclusion: number
}

export interface ScenarioIncident {
  id: string
  code: string // e.g., "A".."R"
  planId?: string
  exclusionsApplied?: ExclusionAppliedItem[]
  backendSli?: {
    rawErrorRatePct: number
    userVisibleErrorRatePct: number
    sliSuccessPct: number
    burnRate: number
  }
  title: LocalizedText
  plainSummary: LocalizedText
  service: string
  affectedRoutes: string[]
  status: IncidentStatus
  severity: SeverityLevel
  severityReason: LocalizedText
  isActuallyBurning: boolean
  isAutoFixSafe: boolean
  budgetRemainingPct: number
  budgetConsumedPct: number
  retryAmplification: number
  requestBreakdown: RequestBreakdown
  attribution: {
    hasCause: boolean
    objectKind: string
    objectName: string
    field: string
    previousValue: string
    currentValue: string
    commitSha: string
    author: string
    committedAt: string
    plainReason: LocalizedText
    ruledOut: LocalizedText[]
    missingEvidence?: LocalizedText
    evidenceMetric: string
    evidenceLog: string
    evidenceTrace: string
    evidenceQuery: string
    missingEvidenceGaps?: string[]
  }
  safetyGates: SafetyGateResult[]
  plan: RecoveryAction[]
  trajectory: AgentTrajectoryStep[]
  clarificationQuestion?: LocalizedText
  clarificationOptions?: LocalizedText[]
  history: HistoryEvent[]
  verifiedRecovered: boolean
  autonomyLevel?: AutonomyLevel
}

export interface ServiceBudget {
  id: string
  name: string
  team: string
  onEdgePath: boolean
  sloTarget: number
  currentSli: number
  budgetRemainingPct: number
  burnRate: number
}

export interface PlatformAlert {
  id: string
  title: LocalizedText
  plainMeaning: LocalizedText
  condition: LocalizedText
  window: string
  recoveryCondition: LocalizedText
  firing: boolean
  lastChangedAt: string
}

export interface NotificationItem {
  id: string
  incidentId: string
  severity: SeverityLevel
  title: LocalizedText
  message: LocalizedText
  timestamp: string
  read: boolean
}

export interface OutboxItem {
  id: string
  incidentId: string
  actionId: string
  planId: string
  idempotencyKey: string
  payload: Record<string, unknown>
  status: "queued" | "processing" | "completed" | "failed"
  attempts: number
  createdAt: string
  updatedAt: string
}

export type WorkerLogLevel = "INFO" | "WARN" | "ERROR"

export type WorkerLogEventType =
  | "heartbeat"
  | "outbox_claimed"
  | "action_executed"
  | "action_refused"
  | "self_heal_revert"
  | "incident_escalated"
  | "outbox_failed"
  | "outbox_retried"
  | "outbox_deferred_store_unavailable"

export interface WorkerLogItem {
  id: string
  workerId: string
  timestamp: string
  level: WorkerLogLevel
  eventType: WorkerLogEventType
  incidentId?: string
  actionId?: string
  outboxId?: string
  message: string
  details?: Record<string, unknown>
}

export interface WorkerStatusSnapshot {
  workerId: string
  healthy: boolean
  lastHeartbeatMs: number
  heartbeatAgeMs: number
  pollIntervalMs: number
  stallThresholdMs: number
  maxQueueAgeMs: number
  selfHealReverts: number
  counts: {
    queued: number
    processing: number
    completed: number
    failed: number
  }
  outbox: OutboxItem[]
  recentLogs: WorkerLogItem[]
}

export type LogCategory = "service" | "worker" | "audit" | "agent" | "platform"

export interface UnifiedLogItem {
  id: string
  category: LogCategory
  timestamp: string
  level: "INFO" | "WARN" | "ERROR" | "BLOCKED"
  source: string
  eventType: string
  message: string
  incidentId?: string
  scenarioId?: string
  traceId?: string
  requestId?: string
  responseFlags?: string
  reporter?: string
  details?: Record<string, unknown>
}
