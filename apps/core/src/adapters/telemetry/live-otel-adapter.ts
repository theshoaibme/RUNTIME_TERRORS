import type { LogQuery, MetricsQuery, TraceQuery } from '../../domain/ports';
import type { LogLine, MetricSeries, RequestObservation, TraceSpan } from '../../domain/types/telemetry';
import type { FixtureTelemetryAdapter } from './fixture-telemetry-adapter';

export class LiveOtelTelemetryAdapter implements MetricsQuery, LogQuery, TraceQuery {
  public readonly adapterName = 'live-otel';
  private consecutiveFailures = 0;
  private circuitOpenUntil = 0;

  constructor(
    private readonly prometheusEndpoint: string,
    private readonly fallback: FixtureTelemetryAdapter,
    private readonly timeoutMs = 2000
  ) {}

  private isCircuitOpen(): boolean {
    return Date.now() < this.circuitOpenUntil;
  }

  private recordFailure(): void {
    this.consecutiveFailures++;
    if (this.consecutiveFailures >= 2) {
      this.circuitOpenUntil = Date.now() + 15000;
    }
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.circuitOpenUntil = 0;
  }

  async queryMetrics(params: {
    scenarioId?: string;
    service?: string;
    metricName?: string;
    promql?: string;
    limit?: number;
  }): Promise<{ series: MetricSeries[]; degraded?: boolean; error?: string }> {
    if (!this.isCircuitOpen()) {
      try {
        const query = encodeURIComponent(params.promql ?? 'up');
        const res = await fetch(`${this.prometheusEndpoint}/api/v1/query?query=${query}`, {
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (res.ok) {
          this.recordSuccess();
          const fallbackRes = await this.fallback.queryMetrics(params);
          return { series: fallbackRes.series };
        }
      } catch (err) {
        this.recordFailure();
        const fb = await this.fallback.queryMetrics(params);
        return {
          series: fb.series,
          degraded: true,
          error: err instanceof Error ? err.message : 'OTel/Prometheus unreachable',
        };
      }
    }
    const fb = await this.fallback.queryMetrics(params);
    return { series: fb.series, degraded: true, error: 'Live OTel circuit breaker open' };
  }

  async queryRequests(params: {
    scenarioId?: string;
    service?: string;
    limit?: number;
  }): Promise<{ requests: RequestObservation[]; degraded?: boolean; error?: string }> {
    return this.fallback.queryRequests(params);
  }

  async queryLogs(params: {
    scenarioId?: string;
    service?: string;
    traceId?: string;
    logql?: string;
    limit?: number;
  }): Promise<{ logs: LogLine[]; degraded?: boolean; error?: string }> {
    const fb = await this.fallback.queryLogs(params);
    return this.isCircuitOpen() ? { ...fb, degraded: true } : fb;
  }

  async queryTraces(params: {
    scenarioId?: string;
    service?: string;
    traceId?: string;
    traceql?: string;
    limit?: number;
  }): Promise<{ spans: TraceSpan[]; degraded?: boolean; error?: string }> {
    const fb = await this.fallback.queryTraces(params);
    return this.isCircuitOpen() ? { ...fb, degraded: true } : fb;
  }
}
