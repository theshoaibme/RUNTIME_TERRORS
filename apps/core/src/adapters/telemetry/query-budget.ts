import type {
  LogQuery,
  LogsQueryParams,
  MetricsQuery,
  MetricsQueryParams,
  RequestsQueryParams,
  TelemetryCycleTracker,
  TelemetryQueryMeta,
  TraceQuery,
  TracesQueryParams,
} from '../../domain/ports';
import type { LogLine, MetricSeries, RequestObservation, TraceSpan } from '../../domain/types/telemetry';
import type { TelemetryHealth, TelemetryPathRouter } from './telemetry-path-router';

export const BUDGET_LIMITED_PATH = 'budget-limited';

export interface QueryBudgetConfig {
  cacheTtlMs: number;
  maxQueriesPerCycle: number;
}

export interface TelemetryCycleRecord {
  label: string;
  outboundQueries: number;
  cacheHits: number;
  durationMs: number;
  endedAt: string;
}

export interface TelemetryBudgetSnapshot {
  cacheTtlMs: number;
  maxQueriesPerCycle: number;
  outboundQueriesTotal: number;
  outboundQueriesLastMinute: number;
  cacheHits: number;
  cacheMisses: number;
  budgetRejections: number;
  activeMetricsPath: string | null;
  fixtureFallbackActive: boolean;
  currentCycle: { label: string; outboundQueries: number } | null;
  lastCycle: TelemetryCycleRecord | null;
}

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

interface ActiveCycle {
  label: string;
  depth: number;
  startedAt: number;
  startOutbound: number;
  startCacheHits: number;
}

export class QueryBudget implements MetricsQuery, LogQuery, TraceQuery, TelemetryCycleTracker {
  public readonly adapterName = 'live-otel';
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private cacheHits = 0;
  private cacheMisses = 0;
  private budgetRejections = 0;
  private cycle: ActiveCycle | null = null;
  private lastCycle: TelemetryCycleRecord | null = null;

  constructor(
    private readonly inner: TelemetryPathRouter,
    private readonly config: QueryBudgetConfig
  ) {}

  beginCycle(label: string): void {
    if (this.cycle) {
      this.cycle.depth++;
      return;
    }
    this.cycle = {
      label,
      depth: 1,
      startedAt: Date.now(),
      startOutbound: this.inner.outboundTotal(),
      startCacheHits: this.cacheHits,
    };
  }

  endCycle(): void {
    if (!this.cycle) return;
    this.cycle.depth--;
    if (this.cycle.depth > 0) return;
    this.lastCycle = {
      label: this.cycle.label,
      outboundQueries: this.inner.outboundTotal() - this.cycle.startOutbound,
      cacheHits: this.cacheHits - this.cycle.startCacheHits,
      durationMs: Date.now() - this.cycle.startedAt,
      endedAt: new Date().toISOString(),
    };
    this.cycle = null;
  }

  private cycleOutbound(): number {
    return this.cycle ? this.inner.outboundTotal() - this.cycle.startOutbound : 0;
  }

  private async run<T extends TelemetryQueryMeta>(
    signal: string,
    params: object,
    fetcher: () => Promise<T>,
    empty: () => T
  ): Promise<T> {
    const key = `${signal}:${JSON.stringify(params)}`;
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > now) {
      this.cacheHits++;
      return cached.value as T;
    }
    const pending = this.inflight.get(key);
    if (pending) {
      this.cacheHits++;
      return pending as Promise<T>;
    }
    if (this.cycle && this.cycleOutbound() >= this.config.maxQueriesPerCycle) {
      this.budgetRejections++;
      const stale = cached ? (cached.value as T) : empty();
      return { ...stale, degraded: true, pathUsed: BUDGET_LIMITED_PATH, error: 'telemetry query budget exceeded' };
    }
    this.cacheMisses++;
    const request = fetcher()
      .then((value) => {
        if (!value.degraded) this.cache.set(key, { expiresAt: Date.now() + this.config.cacheTtlMs, value });
        return value;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, request);
    return request;
  }

  queryMetrics(params: MetricsQueryParams): Promise<{ series: MetricSeries[] } & TelemetryQueryMeta> {
    return this.run('metrics', params, () => this.inner.queryMetrics(params), () => ({ series: [] }));
  }

  queryRequests(params: RequestsQueryParams): Promise<{ requests: RequestObservation[] } & TelemetryQueryMeta> {
    return this.inner.queryRequests(params);
  }

  queryLogs(params: LogsQueryParams): Promise<{ logs: LogLine[] } & TelemetryQueryMeta> {
    return this.run('logs', params, () => this.inner.queryLogs(params), () => ({ logs: [] }));
  }

  queryTraces(params: TracesQueryParams): Promise<{ spans: TraceSpan[] } & TelemetryQueryMeta> {
    return this.run('traces', params, () => this.inner.queryTraces(params), () => ({ spans: [] }));
  }

  getHealth(): TelemetryHealth {
    return this.inner.getHealth();
  }

  snapshot(): TelemetryBudgetSnapshot {
    const health = this.inner.getHealth();
    return {
      cacheTtlMs: this.config.cacheTtlMs,
      maxQueriesPerCycle: this.config.maxQueriesPerCycle,
      outboundQueriesTotal: this.inner.outboundTotal(),
      outboundQueriesLastMinute: this.inner.outboundLastMinute(),
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      budgetRejections: this.budgetRejections,
      activeMetricsPath: health.activeMetricsPath,
      fixtureFallbackActive: health.fixtureFallbackActive,
      currentCycle: this.cycle ? { label: this.cycle.label, outboundQueries: this.cycleOutbound() } : null,
      lastCycle: this.lastCycle,
    };
  }
}
