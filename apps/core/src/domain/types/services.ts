export type Severity = 'SEV-1' | 'SEV-2' | 'SEV-3' | 'UNATTRIBUTED';

export type AutonomyLevel = 'L0' | 'L1' | 'L2' | 'L3';

export type IdempotencyClass = 'idempotent' | 'non_idempotent' | 'irreversible';

export type Reversibility = 'reversible' | 'partially_reversible' | 'irreversible';

export type RecoveryLadderStep =
  | 'retry_with_backoff'
  | 'refresh'
  | 'circuit_break'
  | 'fall_back'
  | 'roll_back'
  | 'quarantine'
  | 'escalate_to_human';

export const RECOVERY_LADDER_ORDER: readonly RecoveryLadderStep[] = [
  'retry_with_backoff',
  'refresh',
  'circuit_break',
  'fall_back',
  'roll_back',
  'quarantine',
  'escalate_to_human',
] as const;

export type OperatorRole =
  | 'sre-on-call'
  | 'platform-engineer'
  | 'service-owner'
  | 'engineering-manager';

export interface ServiceDefinition {
  id: string;
  name: string;
  ownerTeam: string;
  onEdgePath: boolean;
  objective: number;
  latencyThresholdMs: number;
  windowDays: number;
}

export interface ControlPlaneObject {
  kind: 'DestinationRule' | 'VirtualService' | 'Service' | 'Deployment' | 'Rollout' | 'ConfigMap' | 'FeatureFlag';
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
  name: 'canary_route' | 'mesh_local_ratelimit' | 'retry_deduplication';
  enabled: boolean;
  descriptionKey: string;
}

export interface SloSystemConfig {
  timezone: string;
  utcOffsetMinutes: number;
  defaultWindowDays: number;
  lowTrafficMinRequests: number;
  humanRecencyMinutes: number;
  gitopsSyncWindowSeconds: number;
  emergencyPatterns: string[];
  burnRateTiers: BurnRateTierConfig[];
  exclusions: ExclusionRuleConfig[];
  services: ServiceDefinition[];
}
