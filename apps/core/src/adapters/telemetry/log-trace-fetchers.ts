 import type { LogsQueryParams, TracesQueryParams } from '../../domain/ports';
import type { LogLine, TraceSpan } from '../../domain/types/telemetry';

interface LokiResponse {
  data?: { result?: Array<{ stream?: Record<string, string>; values?: Array<[string, string]> }> };
}

interface TempoSearchResponse {
  traces?: Array<{
    traceID?: string;
    rootServiceName?: string;
    rootTraceName?: string;
    startTimeUnixNano?: string;
    durationMs?: number;
  }>;
}

export function createLokiFetcher(endpoint: string, timeoutMs: number, defaultService: string) {
  return async (params: LogsQueryParams): Promise<LogLine[]> => {
    const logql = encodeURIComponent(params.logql ?? `{service="${params.service ?? defaultService}"}`);
    const res = await fetch(`${endpoint}/loki/api/v1/query_range?query=${logql}&limit=${params.limit ?? 50}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Loki HTTP ${res.status}`);
    const body = (await res.json().catch(() => null)) as LokiResponse | null;
    const logs: LogLine[] = [];
    for (const stream of body?.data?.result ?? []) {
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
    return logs;
  };
}

export function createTempoFetcher(endpoint: string, timeoutMs: number, defaultService: string) {
  return async (params: TracesQueryParams): Promise<TraceSpan[]> => {
    const url = params.traceId
      ? `${endpoint}/api/traces/${encodeURIComponent(params.traceId)}`
      : `${endpoint}/api/search?q=${encodeURIComponent(
          params.traceql ?? `{resource.service.name="${params.service ?? defaultService}"}`
        )}&limit=${params.limit ?? 20}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`Tempo HTTP ${res.status}`);
    const body = (await res.json().catch(() => null)) as TempoSearchResponse | null;
    return (body?.traces ?? []).map((tr, idx) => ({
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
  };
}
