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
    private readonly timeoutMs = 2000,
    private readonly lokiEndpoint = 'http://localhost:3100',
    private readonly tempoEndpoint = 'http://localhost:3200',
    private readonly strictLiveMode = false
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
          const body = (await res.json().catch(() => null)) as {
            status?: string;
            data?: {
              result?: Array<{
                metric?: Record<string, string>;
                value?: [number, string];
              }>;
            };
          } | null;
          const results = body?.data?.result ?? [];
          if (results.length > 0) {
            const series: MetricSeries[] = results.map((item, idx) => {
              const labels = item.metric ?? {};
              const ts = item.value?.[0]
                ? new Date(item.value[0] * 1000).toISOString()
                : new Date().toISOString();
              const val = Number(item.value?.[1] ?? 0);
              return {
                id: `prom-${idx}-${labels.__name__ ?? params.metricName ?? 'metric'}`,
                name: labels.__name__ ?? params.metricName ?? params.promql ?? 'prom_metric',
                labels: {
                  ...labels,
                  service: labels.service ?? params.service ?? 'unknown',
                },
                window_start: ts,
                window_end: ts,
                value: Number.isFinite(val) ? val : 0,
              };
            });
            return { series };
          }
          return { series: [] };
        }
        this.recordFailure();
      } catch (err) {
        this.recordFailure();
        if (this.strictLiveMode) {
          return {
            series: [],
            degraded: true,
            error: err instanceof Error ? err.message : 'OTel/Prometheus unreachable',
          };
        }
        const fb = await this.fallback.queryMetrics(params);
        return {
          series: fb.series,
          degraded: true,
          error: err instanceof Error ? err.message : 'OTel/Prometheus unreachable',
        };
      }
    }
    if (this.strictLiveMode) {
      return { series: [], degraded: true, error: 'Live OTel circuit breaker open' };
    }
    const fb = await this.fallback.queryMetrics(params);
    return { series: fb.series, degraded: true, error: 'Live OTel circuit breaker open' };
  }

  async queryRequests(params: {
    scenarioId?: string;
    service?: string;
    limit?: number;
  }): Promise<{ requests: RequestObservation[]; degraded?: boolean; error?: string }> {
    if (this.strictLiveMode) {
      return { requests: [] };
    }
    return this.fallback.queryRequests(params);
  }

  async queryLogs(params: {
    scenarioId?: string;
    service?: string;
    traceId?: string;
    logql?: string;
    limit?: number;
  }): Promise<{ logs: LogLine[]; degraded?: boolean; error?: string }> {
    if (!this.isCircuitOpen()) {
      try {
        const logql = encodeURIComponent(
          params.logql ?? `{service="${params.service ?? 'payments-api'}"}`
        );
        const res = await fetch(
          `${this.lokiEndpoint}/loki/api/v1/query_range?query=${logql}&limit=${params.limit ?? 50}`,
          { signal: AbortSignal.timeout(this.timeoutMs) }
        );
        if (res.ok) {
          this.recordSuccess();
          const body = (await res.json().catch(() => null)) as {
            data?: {
              result?: Array<{
                stream?: Record<string, string>;
                values?: Array<[string, string]>;
              }>;
            };
          } | null;
          const streams = body?.data?.result ?? [];
          if (streams.length > 0) {
            const logs: LogLine[] = [];
            for (const stream of streams) {
              const labels = stream.stream ?? {};
              for (const [tsNs, line] of stream.values ?? []) {
                logs.push({
                  id: `loki-${tsNs}-${logs.length}`,
                  timestamp: new Date(Number(tsNs) / 1e6).toISOString(),
                  service: labels.service ?? params.service ?? 'unknown',
                  level: (labels.level as LogLine['level']) ?? 'ERROR',
                  message: line,
                  trace_id: labels.trace_id,
                  response_flags: labels.response_flags as LogLine['response_flags'],
                  reporter: labels.reporter as LogLine['reporter'],
                });
              }
            }
            if (logs.length > 0) return { logs };
          }
          return { logs: [] };
        }
        this.recordFailure();
      } catch (err) {
        this.recordFailure();
        if (this.strictLiveMode) {
          return {
            logs: [],
            degraded: true,
            error: err instanceof Error ? err.message : 'Loki unreachable',
          };
        }
        const fb = await this.fallback.queryLogs(params);
        return {
          logs: fb.logs,
          degraded: true,
          error: err instanceof Error ? err.message : 'Loki unreachable',
        };
      }
    }
    if (this.strictLiveMode) {
      return { logs: [], degraded: true, error: 'Live OTel circuit breaker open' };
    }
    const fb = await this.fallback.queryLogs(params);
    return { logs: fb.logs, degraded: true, error: 'Live OTel circuit breaker open' };
  }

  async queryTraces(params: {
    scenarioId?: string;
    service?: string;
    traceId?: string;
    traceql?: string;
    limit?: number;
  }): Promise<{ spans: TraceSpan[]; degraded?: boolean; error?: string }> {
    if (!this.isCircuitOpen()) {
      try {
        const url = params.traceId
          ? `${this.tempoEndpoint}/api/traces/${encodeURIComponent(params.traceId)}`
          : `${this.tempoEndpoint}/api/search?q=${encodeURIComponent(
              params.traceql ?? `{resource.service.name="${params.service ?? 'payments-api'}"}`
            )}&limit=${params.limit ?? 20}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(this.timeoutMs) });
        if (res.ok) {
          this.recordSuccess();
          const body = (await res.json().catch(() => null)) as {
            traces?: Array<{
              traceID?: string;
              rootServiceName?: string;
              rootTraceName?: string;
              startTimeUnixNano?: string;
              durationMs?: number;
            }>;
          } | null;
          const traces = body?.traces ?? [];
          if (traces.length > 0) {
            const spans: TraceSpan[] = traces.map((tr, idx) => ({
              id: `tempo-${idx}-${tr.traceID ?? idx}`,
              trace_id: tr.traceID ?? `tempo-trace-${idx}`,
              span_id: `tempo-span-${idx}`,
              parent_span_id: null,
              service: tr.rootServiceName ?? params.service ?? 'unknown',
              span_kind: 'CLIENT',
              status_code: 500,
              duration_ms: tr.durationMs ?? 0,
              timestamp: tr.startTimeUnixNano
                ? new Date(Number(tr.startTimeUnixNano) / 1e6).toISOString()
                : new Date().toISOString(),
              attributes: { operation: tr.rootTraceName ?? 'http.request' },
            }));
            return { spans };
          }
          return { spans: [] };
        }
        this.recordFailure();
      } catch (err) {
        this.recordFailure();
        if (this.strictLiveMode) {
          return {
            spans: [],
            degraded: true,
            error: err instanceof Error ? err.message : 'Tempo unreachable',
          };
        }
        const fb = await this.fallback.queryTraces(params);
        return {
          spans: fb.spans,
          degraded: true,
          error: err instanceof Error ? err.message : 'Tempo unreachable',
        };
      }
    }
    if (this.strictLiveMode) {
      return { spans: [], degraded: true, error: 'Live OTel circuit breaker open' };
    }
    const fb = await this.fallback.queryTraces(params);
    return { spans: fb.spans, degraded: true, error: 'Live OTel circuit breaker open' };
  }
}
