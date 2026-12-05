import type {
  LogQuery,
  LogsQueryParams,
  MetricsQuery,
  MetricsQueryParams,
  RequestsQueryParams,
  TelemetryPathError,
  TelemetryQueryMeta,
  TraceQuery,
  TracesQueryParams,
} from '../../domain/ports';
import type { LogLine, MetricSeries, RequestObservation, TraceSpan } from '../../domain/types/telemetry';
import { CircuitBreaker, type BreakerSnapshot } from './circuit-breaker';
import type { FixtureTelemetryAdapter } from './fixture-telemetry-adapter';
import type { MetricsPath } from './metrics-path';

export const FIXTURE_REPLAY_PATH = 'fixture-replay';
export const NO_PATH = 'none';

export type TelemetrySignal = 'metrics' | 'logs' | 'traces';

export interface TelemetryPathHealth extends BreakerSnapshot {
  id: string;
  signal: TelemetrySignal;
  outboundQueries: number;
}

export interface TelemetryHealth {
  paths: TelemetryPathHealth[];
  allLiveMetricsPathsDown: boolean;
  activeMetricsPath: string | null;
  fixtureFallbackActive: boolean;
}

export interface TelemetryPathRouterOptions {
  metricsPaths: MetricsPath[];
  fetchLogs: (params: LogsQueryParams) => Promise<LogLine[]>;
  fetchTraces: (params: TracesQueryParams) => Promise<TraceSpan[]>;
  fixture: FixtureTelemetryAdapter;
  strictLiveMode: boolean;
  breakerThreshold: number;
  breakerResetMs: number;
  onHealthChange?: (health: TelemetryHealth) => void;
}

const LOKI_PATH = 'loki';
const TEMPO_PATH = 'tempo';
const OUTBOUND_WINDOW_MS = 60_000;

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export class TelemetryPathRouter implements MetricsQuery, LogQuery, TraceQuery {
  public readonly adapterName = 'live-otel';
  private readonly breakers = new Map<string, CircuitBreaker>();
  private readonly signals = new Map<string, TelemetrySignal>();
  private readonly outboundByPath = new Map<string, number>();
  private recentOutbound: number[] = [];
  private activeMetricsPath: string | null = null;
  private fixtureFallbackActive = false;

  constructor(private readonly opts: TelemetryPathRouterOptions) {
    for (const path of opts.metricsPaths) this.register(path.id, 'metrics');
    this.register(LOKI_PATH, 'logs');
    this.register(TEMPO_PATH, 'traces');
  }

  private register(id: string, signal: TelemetrySignal): void {
    this.breakers.set(id, new CircuitBreaker(this.opts.breakerThreshold, this.opts.breakerResetMs));
    this.signals.set(id, signal);
    this.outboundByPath.set(id, 0);
  }

  private breaker(id: string): CircuitBreaker {
    const breaker = this.breakers.get(id);
    if (!breaker) throw new Error(`Unknown telemetry path ${id}`);
    return breaker;
  }

  private countOutbound(id: string): void {
    const now = Date.now();
    this.outboundByPath.set(id, (this.outboundByPath.get(id) ?? 0) + 1);
    this.recentOutbound.push(now);
    this.recentOutbound = this.recentOutbound.filter((ts) => now - ts <= OUTBOUND_WINDOW_MS);
  }

  /** Runs one live attempt through the path's breaker; returns null when skipped or failed. */
  private async attempt<T>(id: string, errors: TelemetryPathError[], run: () => Promise<T>): Promise<T | null> {
    const breaker = this.breaker(id);
    if (!breaker.canAttempt()) {
      errors.push({ path: id, error: breaker.snapshot().lastError ?? 'circuit open' });
      return null;
    }
    this.countOutbound(id);
    try {
      const result = await run();
      breaker.recordSuccess();
      return result;
    } catch (err) {
      breaker.recordFailure(errorMessage(err));
      errors.push({ path: id, error: errorMessage(err) });
      return null;
    } finally {
      this.opts.onHealthChange?.(this.getHealth());
    }
  }

  private failureMeta(errors: TelemetryPathError[], fallbackUsed: boolean): TelemetryQueryMeta {
    return {
      degraded: true,
      error: errors.map((e) => `${e.path}: ${e.error}`).join('; '),
      pathErrors: errors,
      pathUsed: fallbackUsed ? FIXTURE_REPLAY_PATH : NO_PATH,
      allPathsFailed: !fallbackUsed,
    };
  }

  async queryMetrics(params: MetricsQueryParams): Promise<{ series: MetricSeries[] } & TelemetryQueryMeta> {
    const errors: TelemetryPathError[] = [];
    for (const path of this.opts.metricsPaths) {
      const series = await this.attempt(path.id, errors, () => path.fetchSeries(params));
      if (series === null) continue;
      this.setMetricsSource(path.id, false);
      return {
        series,
        pathUsed: path.id,
        pathErrors: errors,
        degraded: errors.length > 0,
        error: errors.length > 0 ? errors.map((e) => `${e.path}: ${e.error}`).join('; ') : undefined,
      };
    }
    if (this.opts.strictLiveMode) {
      this.setMetricsSource(null, false);
      return { series: [], ...this.failureMeta(errors, false) };
    }
    const fb = await this.opts.fixture.queryMetrics(params);
    this.setMetricsSource(FIXTURE_REPLAY_PATH, true);
    return { series: fb.series, ...this.failureMeta(errors, true) };
  }

  private setMetricsSource(pathId: string | null, fixtureFallback: boolean): void {
    this.activeMetricsPath = pathId;
    if (this.fixtureFallbackActive === fixtureFallback) return;
    this.fixtureFallbackActive = fixtureFallback;
    this.opts.onHealthChange?.(this.getHealth());
  }

  async queryRequests(params: RequestsQueryParams): Promise<{ requests: RequestObservation[] } & TelemetryQueryMeta> {
    if (this.opts.strictLiveMode) return { requests: [], pathUsed: NO_PATH };
    const fb = await this.opts.fixture.queryRequests(params);
    return { requests: fb.requests, pathUsed: FIXTURE_REPLAY_PATH };
  }

  async queryLogs(params: LogsQueryParams): Promise<{ logs: LogLine[] } & TelemetryQueryMeta> {
    const errors: TelemetryPathError[] = [];
    const logs = await this.attempt(LOKI_PATH, errors, () => this.opts.fetchLogs(params));
    if (logs !== null) return { logs, pathUsed: LOKI_PATH };
    if (this.opts.strictLiveMode) return { logs: [], ...this.failureMeta(errors, false) };
    const fb = await this.opts.fixture.queryLogs(params);
    return { logs: fb.logs, ...this.failureMeta(errors, true) };
  }

  async queryTraces(params: TracesQueryParams): Promise<{ spans: TraceSpan[] } & TelemetryQueryMeta> {
    const errors: TelemetryPathError[] = [];
    const spans = await this.attempt(TEMPO_PATH, errors, () => this.opts.fetchTraces(params));
    if (spans !== null) return { spans, pathUsed: TEMPO_PATH };
    if (this.opts.strictLiveMode) return { spans: [], ...this.failureMeta(errors, false) };
    const fb = await this.opts.fixture.queryTraces(params);
    return { spans: fb.spans, ...this.failureMeta(errors, true) };
  }

  outboundTotal(): number {
    let total = 0;
    for (const count of this.outboundByPath.values()) total += count;
    return total;
  }

  outboundLastMinute(): number {
    const now = Date.now();
    return this.recentOutbound.filter((ts) => now - ts <= OUTBOUND_WINDOW_MS).length;
  }

  getHealth(): TelemetryHealth {
    const paths: TelemetryPathHealth[] = Array.from(this.breakers.entries()).map(([id, breaker]) => ({
      id,
      signal: this.signals.get(id) ?? 'metrics',
      outboundQueries: this.outboundByPath.get(id) ?? 0,
      ...breaker.snapshot(),
    }));
    const metricsBreakers = this.opts.metricsPaths.map((p) => this.breaker(p.id));
    return {
      paths,
      allLiveMetricsPathsDown: metricsBreakers.length > 0 && metricsBreakers.every((b) => b.isFailing()),
      activeMetricsPath: this.activeMetricsPath,
      fixtureFallbackActive: this.fixtureFallbackActive,
    };
  }
}
