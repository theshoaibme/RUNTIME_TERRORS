/**
 * Request outcome. Appendix A fixtures carry the coarse `success` / `error` form;
 * richer sources carry the HTTP status code. Both are accepted.
 */
export type RequestOutcome = 'success' | 'error' | '200' | '429' | '500' | '503' | '504';

export type ResponseFlag = 'NONE' | 'UO' | 'UT' | 'UH' | 'URX' | 'RL' | 'UC';

export type SpanReporter = 'source' | 'destination' | 'waypoint';

export interface RequestObservation {
  id: string;
  timestamp: string; // ISO 8601 normalized UTC
  route: string;
  service: string;
  outcome: RequestOutcome;
  attempt_number: number;
  is_canary: boolean;
  mesh_rejected: boolean;
  latency_ms: number;
  response_flag?: ResponseFlag;
  reporter?: SpanReporter;
  merchant_id?: string;
  trace_id?: string;
  request_id?: string;
}

export interface MetricSeries {
  id: string;
  name: string;
  labels: Record<string, string>;
  window_start: string;
  window_end: string;
  value: number;
  is_counter_reset?: boolean;
  is_scrape_gap?: boolean;
}

export interface LogLine {
  id: string;
  timestamp: string;
  service: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  message: string;
  trace_id?: string;
  request_id?: string;
  response_flags?: ResponseFlag;
  reporter?: SpanReporter;
}

export interface TraceSpan {
  id: string;
  trace_id: string;
  span_id: string;
  parent_span_id: string | null;
  service: string;
  span_kind: 'CLIENT' | 'SERVER' | 'INTERNAL';
  status_code: number;
  duration_ms: number;
  attributes: Record<string, string | number | boolean>;
  is_orphan?: boolean;
}

export type ChangeSource = 'git' | 'gitops' | 'k8s_audit' | 'feature_flag';

export interface ChangeEventRecord {
  id: string;
  source: ChangeSource;
  repository: string;
  path: string;
  object_kind: string;
  object_name: string;
  field: string;
  previous_value: string;
  current_value: string;
  commit_sha: string;
  author: string;
  merger?: string;
  actor_type?: 'human' | 'bot' | 'service_account';
  committed_at: string;
  merged_at?: string;
  synced_at?: string;
  message: string;
  is_emergency: boolean;
  self_heal_enabled?: boolean;
  sync_window_active?: boolean;
}

export interface TelemetryBundle {
  scenarioId: string;
  windowStart: string;
  windowEnd: string;
  requests: RequestObservation[];
  metrics: MetricSeries[];
  logs: LogLine[];
  spans: TraceSpan[];
  changes: ChangeEventRecord[];
  metadata?: Record<string, unknown>;
}
