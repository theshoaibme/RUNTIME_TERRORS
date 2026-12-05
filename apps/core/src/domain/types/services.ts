import type { MetricFamilies } from '../slo/metric-path';

export type Severity = string;

export type AutonomyLevel = 'L0' | 'L1' | 'L2' | 'L3';

export type IdempotencyClass = 'idempotent' | 'non_idempotent' | 'irreversible';

export type Reversibility = 'reversible' | 'partially_reversible' | 'irreversible';

export type RecoveryLadderStep = string;

export type OperatorRole = string;

export type ControlPlaneKind = string;

export type ExclusionRuleName = string;

export interface ServiceDefinition {
  id: string;
  name: string;
  ownerTeam: string;
  onEdgePath: boolean;
  objective: number;
  latencyThresholdMs: number;
  windowDays: number;
  defaultRoutes?: string[];
  defaultJourneys?: string[];
}

export interface ControlPlaneObject {
  kind: ControlPlaneKind;
  name: string;
  serviceId: string;
  repository: string;
  path: string;
  ownerTeam: string;
  selfHealEnabled?: boolean;
  syncWindowActive?: boolean;
}

export interface BurnRateTierConfig {
  tier: 1 | 2 | 3 | 4;
  name: string;
  longWindowMinutes: number;
  shortWindowMinutes: number;
  burnRateThreshold: number;
  budgetExhaustionDays: number;
  severity: 'page' | 'ticket';
}

export interface ExclusionRuleConfig {
  id: string;
  name: ExclusionRuleName;
  enabled: boolean;
  descriptionKey: string;
}

export interface SeverityThresholdsConfig {
  pageBurnRate5m: number;
  subsetUserVisibleErrorRate: number;
  internalAnomalyErrorRate: number;
  retryAmplificationCircuitBreak: number;
}

export interface ObjectiveBoundsConfig {
  min: number;
  max: number;
  step: number;
}

export interface SloSystemConfig {
  timezone: string;
  utcOffsetMinutes: number;
  defaultWindowDays: number;
  defaultServiceId?: string;
  defaultScenarioId?: string;
  expectedRequestsPerSecond?: number;
  defaultMetricsTotal?: number;
  defaultLatencyThresholdMs?: number;
  defaultSlowLatencyMs?: number;
  podSuffix?: string;
  lowTrafficMinRequests: number;
  perMerchantMinRequests?: number;
  perMerchantErrorBudgetMultiplier?: number;
  verificationHoldPeriodSeconds?: number;
  humanRecencyMinutes: number;
  gitopsSyncWindowSeconds: number;
  severityThresholds?: SeverityThresholdsConfig;
  objectiveBounds?: ObjectiveBoundsConfig;
  defaultRoutes?: string[];
  defaultJourneys?: string[];
  emergencyPatterns: string[];
  burnRateTiers: BurnRateTierConfig[];
  exclusions: ExclusionRuleConfig[];
  /** Optional metric-name overrides for the metric SLI path; defaults follow Appendix A / Appendix B. */
  metricFamilies?: Partial<MetricFamilies>;
  services: ServiceDefinition[];
}

export interface RolePolicyConfig {
  id: OperatorRole;
  labelKey: string;
  permissions: string[];
}

export interface AutonomyLevelConfig {
  id: AutonomyLevel;
  labelKey: string;
}

export interface SeverityLevelConfig {
  id: Severity;
  labelKey: string;
}

export interface RecoveryLadderStepConfig {
  step: RecoveryLadderStep;
  level: number;
  labelKey: string;
  defaultIdempotencyClass: IdempotencyClass;
  defaultReversibility: Reversibility;
  defaultScope: 'single_route' | 'single_pod' | 'service' | 'mesh_wide';
  defaultRequiresApproval: boolean;
}

export interface GuardrailBudgetLimitsConfig {
  maxSteps: number;
  maxToolCalls: number;
  maxTokens: number;
  maxWallMs: number;
  maxActionsPerHour: number;
  loopRepeatLimit: number;
}

export interface GuardrailPolicyConfig {
  injectionPatterns: string[];
  allowlistedTools: string[];
  writeTools: string[];
  budgetLimits: GuardrailBudgetLimitsConfig;
}

export interface AdapterOptionsConfig {
  reasoning: string[];
  remediation: string[];
  metrics: string[];
}

export interface DomainDefaultsConfig {
  podObjectKind: string;
  upstreamObjectKind: string;
  latencyBaselineLabel: string;
  healthyStatusLabel: string;
  crashLoopStatusLabel: string;
  saturatedStatusLabel: string;
  systemObservationActor: string;
}

export type MetricsPathId = 'prometheus' | 'collector-exporter';

export interface TelemetryResilienceConfig {
  metricsPathOrder: MetricsPathId[];
  metricNames: string[];
  timeoutMs: number;
  breakerThreshold: number;
  breakerResetMs: number;
  cacheTtlMs: number;
  maxQueriesPerCycle: number;
}

export interface PlatformPolicyConfig {
  telemetry?: TelemetryResilienceConfig;
  defaultRole: OperatorRole;
  defaultActor: string;
  approvalRole: OperatorRole;
  defaultScenarioId: string;
  defaultServiceId: string;
  domainDefaults?: DomainDefaultsConfig;
  roles: RolePolicyConfig[];
  autonomyLevels: AutonomyLevelConfig[];
  severityLevels: SeverityLevelConfig[];
  controlPlaneKinds: ControlPlaneKind[];
  adapterOptions?: AdapterOptionsConfig;
  recoveryLadder: RecoveryLadderStepConfig[];
  guardrails: GuardrailPolicyConfig;
}
