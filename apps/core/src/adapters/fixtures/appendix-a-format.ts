import type {
  ChangeEventRecord,
  LogLine,
  MetricSeries,
  RequestObservation,
  RequestOutcome,
  TelemetryBundle,
  TraceSpan,
} from '../../domain/types/telemetry';

/**
 * Appendix A fixture format.
 *
 * Request observations are columnar: columns are declared once, every row is
 * an array in that order. Two conventions apply (Appendix A.2):
 *  - `id` is derived, not stored: `REQ-` + one-based row position, five digits.
 *  - `timestamp` is an integer offset in seconds after `window.start`.
 * Every other record type is stored as named-field objects.
 */
export interface AppendixAFixture {
  scenario: string;
  window: { start: string; end: string };
  notes?: Record<string, string>;
  request_observations: { columns: string[]; rows: Array<Array<string | number | boolean | null>> };
  metric_series: MetricSeries[];
  log_lines: LogLine[];
  trace_spans: TraceSpan[];
  config_revisions: ChangeEventRecord[];
  metadata?: Record<string, unknown>;
}

export class FixtureFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FixtureFormatError';
  }
}

const REQUIRED_COLUMNS = [
  'timestamp',
  'route',
  'service',
  'outcome',
  'attempt_number',
  'is_canary',
  'mesh_rejected',
  'latency_ms',
] as const;

/** Optional columns, written only when at least one row carries a value. */
const OPTIONAL_COLUMNS = ['status_code', 'merchant_id', 'response_flag', 'reporter', 'trace_id', 'request_id'] as const;

const STATUS_OUTCOMES: ReadonlySet<string> = new Set(['200', '429', '500', '503', '504']);

const FORMAT_NOTES: Record<string, string> = {
  id: 'Derived, not stored: REQ- followed by the one-based row position, zero-padded to five digits.',
  timestamp: 'Integer number of seconds after window.start.',
};

const MS_PER_SECOND = 1000;

export function isAppendixAFixture(raw: unknown): raw is AppendixAFixture {
  return typeof raw === 'object' && raw !== null && 'request_observations' in raw;
}

export function deriveRequestId(position: number): string {
  return `REQ-${String(position).padStart(5, '0')}`;
}

function toUtcIso(value: string, field: string): string {
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) {
    throw new FixtureFormatError(`Invalid ${field}: ${value}`);
  }
  return new Date(ms).toISOString();
}

function isSuccessStatus(code: string): boolean {
  return /^2\d\d$/.test(code);
}

function normalizeOutcome(rawOutcome: unknown, rawStatus: unknown, rowNumber: number): RequestOutcome {
  if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
    const status = String(rawStatus);
    if (STATUS_OUTCOMES.has(status)) return status as RequestOutcome;
    return isSuccessStatus(status) ? 'success' : 'error';
  }
  const outcome = String(rawOutcome);
  if (outcome === 'success' || outcome === 'error' || STATUS_OUTCOMES.has(outcome)) {
    return outcome as RequestOutcome;
  }
  throw new FixtureFormatError(`Unknown outcome "${outcome}" in request row ${rowNumber}`);
}

function resolveTimestamp(raw: unknown, windowStartMs: number, rowNumber: number): string {
  if (typeof raw === 'number') {
    return new Date(windowStartMs + raw * MS_PER_SECOND).toISOString();
  }
  if (typeof raw === 'string') return toUtcIso(raw, `timestamp in request row ${rowNumber}`);
  throw new FixtureFormatError(`Missing timestamp in request row ${rowNumber}`);
}

function optionalString(value: unknown): string | undefined {
  return value === undefined || value === null || value === '' ? undefined : String(value);
}

function decodeRequests(fixture: AppendixAFixture): RequestObservation[] {
  const { columns, rows } = fixture.request_observations;
  const missing = REQUIRED_COLUMNS.filter((c) => !columns.includes(c));
  if (missing.length > 0) {
    throw new FixtureFormatError(`request_observations is missing columns: ${missing.join(', ')}`);
  }
  const windowStartMs = new Date(fixture.window.start).getTime();
  if (!Number.isFinite(windowStartMs)) {
    throw new FixtureFormatError(`Invalid window.start: ${fixture.window.start}`);
  }

  return rows.map((row, index) => {
    const rowNumber = index + 1;
    if (row.length !== columns.length) {
      throw new FixtureFormatError(`Request row ${rowNumber} has ${row.length} values for ${columns.length} columns`);
    }
    const field = (name: string) => row[columns.indexOf(name)] ?? undefined;
    return {
      id: deriveRequestId(rowNumber),
      timestamp: resolveTimestamp(field('timestamp'), windowStartMs, rowNumber),
      route: String(field('route')),
      service: String(field('service')),
      outcome: normalizeOutcome(field('outcome'), field('status_code'), rowNumber),
      attempt_number: Number(field('attempt_number')),
      is_canary: field('is_canary') === true,
      mesh_rejected: field('mesh_rejected') === true,
      latency_ms: Number(field('latency_ms')),
      merchant_id: optionalString(field('merchant_id')),
      response_flag: optionalString(field('response_flag')) as RequestObservation['response_flag'],
      reporter: optionalString(field('reporter')) as RequestObservation['reporter'],
      trace_id: optionalString(field('trace_id')),
      request_id: optionalString(field('request_id')),
    };
  });
}

function decodeMetrics(fixture: AppendixAFixture): MetricSeries[] {
  return (fixture.metric_series ?? []).map((m, index) => ({
    ...m,
    id: m.id ?? `MET-${fixture.scenario}-${index + 1}`,
    labels: m.labels ?? {},
    window_start: toUtcIso(m.window_start ?? fixture.window.start, 'metric window_start'),
    window_end: toUtcIso(m.window_end ?? fixture.window.end, 'metric window_end'),
    value: Number(m.value),
  }));
}

function decodeLogs(fixture: AppendixAFixture): LogLine[] {
  return (fixture.log_lines ?? []).map((l, index) => ({
    ...l,
    id: l.id ?? `LOG-${fixture.scenario}-${index + 1}`,
    timestamp: toUtcIso(l.timestamp ?? fixture.window.start, 'log timestamp'),
  }));
}

function decodeSpans(fixture: AppendixAFixture): TraceSpan[] {
  return (fixture.trace_spans ?? []).map((s, index) => ({
    ...s,
    id: s.id ?? `SPN-${fixture.scenario}-${index + 1}`,
    parent_span_id: s.parent_span_id ?? null,
    attributes: s.attributes ?? {},
  }));
}

function decodeChanges(fixture: AppendixAFixture): ChangeEventRecord[] {
  return (fixture.config_revisions ?? []).map((c) => ({
    ...c,
    committed_at: toUtcIso(c.committed_at, 'config revision committed_at'),
    merged_at: c.merged_at ? toUtcIso(c.merged_at, 'config revision merged_at') : undefined,
    synced_at: c.synced_at ? toUtcIso(c.synced_at, 'config revision synced_at') : undefined,
  }));
}

/** Decodes an Appendix A fixture into the platform's named-field telemetry bundle. */
export function decodeAppendixAFixture(fixture: AppendixAFixture): TelemetryBundle {
  if (!fixture.window?.start || !fixture.window?.end) {
    throw new FixtureFormatError('Fixture is missing window.start / window.end');
  }
  return {
    scenarioId: fixture.scenario,
    windowStart: toUtcIso(fixture.window.start, 'window.start'),
    windowEnd: toUtcIso(fixture.window.end, 'window.end'),
    requests: decodeRequests(fixture),
    metrics: decodeMetrics(fixture),
    logs: decodeLogs(fixture),
    spans: decodeSpans(fixture),
    changes: decodeChanges(fixture),
    metadata: fixture.metadata,
  };
}

function encodeOutcome(outcome: RequestOutcome): 'success' | 'error' {
  return outcome === 'success' || isSuccessStatus(outcome) ? 'success' : 'error';
}

function encodeStatus(outcome: RequestOutcome): number | null {
  return STATUS_OUTCOMES.has(outcome) ? Number(outcome) : null;
}

/** Encodes a telemetry bundle into the Appendix A columnar form. */
export function encodeAppendixAFixture(bundle: TelemetryBundle): AppendixAFixture {
  const windowStartMs = new Date(bundle.windowStart).getTime();
  const optionalValue: Record<(typeof OPTIONAL_COLUMNS)[number], (r: RequestObservation) => string | number | null> = {
    status_code: (r) => encodeStatus(r.outcome),
    merchant_id: (r) => r.merchant_id ?? null,
    response_flag: (r) => r.response_flag ?? null,
    reporter: (r) => r.reporter ?? null,
    trace_id: (r) => r.trace_id ?? null,
    request_id: (r) => r.request_id ?? null,
  };
  const usedOptional = OPTIONAL_COLUMNS.filter((column) =>
    bundle.requests.some((r) => optionalValue[column](r) !== null)
  );

  const rows = bundle.requests.map((r) => [
    Math.round((new Date(r.timestamp).getTime() - windowStartMs) / MS_PER_SECOND),
    r.route,
    r.service,
    encodeOutcome(r.outcome),
    r.attempt_number,
    r.is_canary,
    r.mesh_rejected,
    r.latency_ms,
    ...usedOptional.map((column) => optionalValue[column](r)),
  ]);

  return {
    scenario: bundle.scenarioId,
    window: { start: bundle.windowStart, end: bundle.windowEnd },
    notes: FORMAT_NOTES,
    request_observations: { columns: [...REQUIRED_COLUMNS, ...usedOptional], rows },
    metric_series: bundle.metrics,
    log_lines: bundle.logs,
    trace_spans: bundle.spans,
    config_revisions: bundle.changes,
    metadata: bundle.metadata,
  };
}
