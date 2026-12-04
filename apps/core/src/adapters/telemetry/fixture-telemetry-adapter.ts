import type { AuditStore, LogQuery, MetricsQuery, TraceQuery } from '../../domain/ports';
import type { LogLine, MetricSeries, RequestObservation, TraceSpan } from '../../domain/types/telemetry';
import { loadOrGenerateScenario } from '../fixtures/fixture-generator';

export class FixtureTelemetryAdapter implements MetricsQuery, LogQuery, TraceQuery {
  public readonly adapterName = 'fixture';

  constructor(
    private readonly store: AuditStore,
    private readonly fixturesDir?: string
  ) {}

  private async ensureBundle(scenarioId = 'A') {
    const existing = await this.store.getTelemetryBundle(scenarioId);
    if (existing) return existing;
    const generated = loadOrGenerateScenario(scenarioId, this.fixturesDir);
    await this.store.saveTelemetryBundle(generated);
    return generated;
  }

  async queryMetrics(params: {
    scenarioId?: string;
    service?: string;
    metricName?: string;
    promql?: string;
    limit?: number;
  }): Promise<{ series: MetricSeries[]; degraded?: boolean; error?: string }> {
    const bundle = await this.ensureBundle(params.scenarioId);
    let series = bundle.metrics;
    if (params.metricName) {
      series = series.filter((m) => m.name === params.metricName);
    }
    const limit = Math.min(params.limit ?? 500, 1000);
    return { series: series.slice(0, limit) };
  }

  async queryRequests(params: {
    scenarioId?: string;
    service?: string;
    limit?: number;
  }): Promise<{ requests: RequestObservation[]; degraded?: boolean; error?: string }> {
    const bundle = await this.ensureBundle(params.scenarioId);
    let requests = bundle.requests;
    if (params.service) {
      requests = requests.filter((r) => r.service === params.service);
    }
    const limit = Math.min(params.limit ?? 50000, 100000);
    return { requests: requests.slice(0, limit) };
  }

  async queryLogs(params: {
    scenarioId?: string;
    service?: string;
    traceId?: string;
    logql?: string;
    limit?: number;
  }): Promise<{ logs: LogLine[]; degraded?: boolean; error?: string }> {
    const bundle = await this.ensureBundle(params.scenarioId);
    let logs = bundle.logs;
    if (params.service) logs = logs.filter((l) => l.service === params.service);
    if (params.traceId) logs = logs.filter((l) => l.trace_id === params.traceId);
    const limit = Math.min(params.limit ?? 500, 1000);
    return { logs: logs.slice(0, limit) };
  }

  async queryTraces(params: {
    scenarioId?: string;
    service?: string;
    traceId?: string;
    traceql?: string;
    limit?: number;
  }): Promise<{ spans: TraceSpan[]; degraded?: boolean; error?: string }> {
    const bundle = await this.ensureBundle(params.scenarioId);
    let spans = bundle.spans;
    if (params.service) spans = spans.filter((s) => s.service === params.service);
    if (params.traceId) spans = spans.filter((s) => s.trace_id === params.traceId);
    const limit = Math.min(params.limit ?? 500, 1000);
    return { spans: spans.slice(0, limit) };
  }
}
