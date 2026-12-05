import type { MetricSeries } from '../../domain/types/telemetry';
import { applyLimit, toMetricSeries, wantedMetricNames, type MetricsPath, type MetricsPathQuery } from './metrics-path';

interface PromQueryResponse {
  status?: string;
  error?: string;
  data?: {
    result?: Array<{ metric?: Record<string, string>; value?: [number, string] }>;
  };
}

function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildPromQl(query: MetricsPathQuery, metricNames: string[]): string {
  if (query.promql) return query.promql;
  const names = wantedMetricNames(query, metricNames).join('|');
  const serviceMatcher = query.service ? `,service="${escapeLabelValue(query.service)}"` : '';
  return `{__name__=~"${names}"${serviceMatcher}}`;
}

export class PrometheusQueryPath implements MetricsPath {
  public readonly id = 'prometheus' as const;

  constructor(
    private readonly endpoint: string,
    private readonly metricNames: string[],
    private readonly timeoutMs: number
  ) {}

  async fetchSeries(query: MetricsPathQuery): Promise<MetricSeries[]> {
    const promql = encodeURIComponent(buildPromQl(query, this.metricNames));
    const res = await fetch(`${this.endpoint}/api/v1/query?query=${promql}`, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`Prometheus HTTP ${res.status}`);
    const body = (await res.json().catch(() => null)) as PromQueryResponse | null;
    if (!body || body.status !== 'success') {
      throw new Error(body?.error ?? 'Prometheus returned an invalid response');
    }
    const series = (body.data?.result ?? []).map((item, idx) => {
      const ts = item.value?.[0] ? new Date(item.value[0] * 1000).toISOString() : new Date().toISOString();
      return toMetricSeries(this.id, idx, item.metric ?? {}, Number(item.value?.[1] ?? 0), ts, query.service);
    });
    return applyLimit(series, query.limit);
  }
}
