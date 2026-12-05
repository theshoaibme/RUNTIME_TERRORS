import type { MetricSeries } from '../../domain/types/telemetry';
import type { MetricsPathId } from '../../domain/types/services';

export interface MetricsPathQuery {
  service?: string;
  metricName?: string;
  promql?: string;
  limit?: number;
}

export interface MetricsPath {
  readonly id: MetricsPathId;
  /** Resolves with series on success; rejects when the path is unreachable or answers with an error. */
  fetchSeries(query: MetricsPathQuery): Promise<MetricSeries[]>;
}

export function wantedMetricNames(query: MetricsPathQuery, configured: string[]): string[] {
  return query.metricName ? [query.metricName] : configured;
}

export function toMetricSeries(
  pathId: MetricsPathId,
  index: number,
  labels: Record<string, string>,
  value: number,
  timestampIso: string,
  fallbackService?: string
): MetricSeries {
  const name = labels.__name__ ?? 'metric';
  return {
    id: `${pathId}-${index}-${name}`,
    name,
    labels: { ...labels, service: labels.service ?? fallbackService ?? 'unknown' },
    window_start: timestampIso,
    window_end: timestampIso,
    value: Number.isFinite(value) ? value : 0,
  };
}

export function applyLimit<T>(items: T[], limit?: number): T[] {
  return limit && limit > 0 ? items.slice(0, limit) : items;
}
