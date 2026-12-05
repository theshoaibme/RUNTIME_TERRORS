import type { MetricSeries } from '../types/telemetry';

/**
 * Metric families the metric path reads (Appendix A.3 / Appendix B).
 * Each family lists accepted series names; the first entries are the
 * Appendix A names, later entries are accepted aliases.
 */
export interface MetricFamilies {
  /** User-facing request counter at the edge (one count per user request). */
  edgeTotal: string[];
  /** User-facing failed request counter at the edge. */
  edgeErrors: string[];
  /** Requests shed by the mesh local rate limiter. */
  rateLimited: string[];
  /** Upstream attempts, including retries. */
  attemptsTotal: string[];
  /** Upstream retried attempts. */
  attemptsRetried: string[];
  /** Upstream failed attempts, including failed retries. */
  attemptsFailed: string[];
}

export const DEFAULT_METRIC_FAMILIES: MetricFamilies = {
  edgeTotal: ['http_requests_total', 'edge_requests_total'],
  edgeErrors: ['http_requests_errors_total', 'edge_requests_failed'],
  rateLimited: ['envoy_http_local_rate_limited', 'mesh_ratelimited_total'],
  attemptsTotal: ['upstream_rq_total'],
  attemptsRetried: ['upstream_rq_retry'],
  attemptsFailed: ['upstream_rq_5xx'],
};

/** Labels that split a family into a breakdown; an unlabelled series of the same family is the aggregate. */
const BREAKDOWN_LABELS = ['rollout', 'canary', 'status'] as const;
const CANARY_ROLLOUT_VALUE = 'canary';
const RATE_LIMITED_STATUS = '429';

export interface MetricPathCounts {
  hasEdgeSeries: boolean;
  edgeTotal: number;
  edgeErrors: number;
  canaryTotal: number;
  canaryErrors: number;
  rateLimitedTotal: number;
  rateLimitedErrors: number;
  attemptsTotal: number;
  attemptsRetried: number;
  attemptsFailed: number;
}

export function isCanarySeries(labels: Record<string, string>): boolean {
  return labels.rollout === CANARY_ROLLOUT_VALUE || labels.canary === 'true';
}

function isBreakdownSeries(series: MetricSeries): boolean {
  return BREAKDOWN_LABELS.some((label) => series.labels[label] !== undefined);
}

/**
 * Series of one family. When the family carries a labelled breakdown, the
 * unlabelled aggregate is dropped so the same requests are not counted twice.
 */
function familySeries(metrics: MetricSeries[], names: string[]): MetricSeries[] {
  const members = metrics.filter((m) => names.includes(m.name));
  const breakdown = members.filter(isBreakdownSeries);
  return breakdown.length > 0 ? breakdown : members;
}

function sumValues(series: MetricSeries[], predicate: (s: MetricSeries) => boolean = () => true): number {
  return series.filter(predicate).reduce((acc, s) => acc + s.value, 0);
}

export function resolveMetricFamilies(overrides?: Partial<MetricFamilies>): MetricFamilies {
  return { ...DEFAULT_METRIC_FAMILIES, ...overrides };
}

/** Reduces raw metric series to the counts the SLI needs. Pure; no exclusion policy applied here. */
export function summarizeMetricPath(metrics: MetricSeries[], families: MetricFamilies): MetricPathCounts {
  const edgeTotalSeries = familySeries(metrics, families.edgeTotal);
  const edgeErrorSeries = familySeries(metrics, families.edgeErrors);
  const isCanary = (s: MetricSeries) => isCanarySeries(s.labels);
  const isRateLimitedStatus = (s: MetricSeries) => s.labels.status === RATE_LIMITED_STATUS;

  const rateLimitedErrors = sumValues(edgeErrorSeries, isRateLimitedStatus);
  const shedCounter = sumValues(familySeries(metrics, families.rateLimited));

  return {
    hasEdgeSeries: edgeTotalSeries.length > 0,
    edgeTotal: sumValues(edgeTotalSeries),
    edgeErrors: sumValues(edgeErrorSeries),
    canaryTotal: sumValues(edgeTotalSeries, isCanary),
    canaryErrors: sumValues(edgeErrorSeries, isCanary),
    rateLimitedTotal: Math.max(rateLimitedErrors, shedCounter),
    rateLimitedErrors,
    attemptsTotal: sumValues(familySeries(metrics, families.attemptsTotal)),
    attemptsRetried: sumValues(familySeries(metrics, families.attemptsRetried)),
    attemptsFailed: sumValues(familySeries(metrics, families.attemptsFailed)),
  };
}

/** Groups series by their window start so timeslices can be evaluated per bucket. */
export function groupMetricsByWindow(metrics: MetricSeries[]): MetricSeries[][] {
  const buckets = new Map<string, MetricSeries[]>();
  for (const m of metrics) {
    const bucket = buckets.get(m.window_start) ?? [];
    bucket.push(m);
    buckets.set(m.window_start, bucket);
  }
  return Array.from(buckets.keys())
    .sort()
    .map((key) => buckets.get(key) ?? []);
}
