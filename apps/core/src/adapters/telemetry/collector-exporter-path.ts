import type { MetricSeries } from '../../domain/types/telemetry';
import { applyLimit, toMetricSeries, wantedMetricNames, type MetricsPath, type MetricsPathQuery } from './metrics-path';

const SAMPLE_LINE = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{(.*)\})?\s+(\S+)(\s+\d+)?$/;
const LABEL_PAIR = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:[^"\\]|\\.)*)"/g;

export interface ExpositionSample {
  name: string;
  labels: Record<string, string>;
  value: number;
}

export function parseExpositionText(text: string): ExpositionSample[] {
  const samples: ExpositionSample[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = SAMPLE_LINE.exec(line);
    if (!match) continue;
    const labels: Record<string, string> = {};
    for (const pair of (match[3] ?? '').matchAll(LABEL_PAIR)) {
      labels[pair[1]] = pair[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    samples.push({ name: match[1], labels, value: Number(match[4]) });
  }
  return samples;
}

export class CollectorExporterPath implements MetricsPath {
  public readonly id = 'collector-exporter' as const;

  constructor(
    private readonly endpoint: string,
    private readonly metricNames: string[],
    private readonly timeoutMs: number
  ) {}

  async fetchSeries(query: MetricsPathQuery): Promise<MetricSeries[]> {
    const res = await fetch(`${this.endpoint}/metrics`, { signal: AbortSignal.timeout(this.timeoutMs) });
    if (!res.ok) throw new Error(`Collector exporter HTTP ${res.status}`);
    const wanted = new Set(wantedMetricNames(query, this.metricNames));
    const nowIso = new Date().toISOString();
    const series = parseExpositionText(await res.text())
      .filter((s) => wanted.has(s.name))
      .filter((s) => !query.service || s.labels.service === query.service)
      .map((s, idx) =>
        toMetricSeries(this.id, idx, { ...s.labels, __name__: s.name }, s.value, nowIso, query.service)
      );
    return applyLimit(series, query.limit);
  }
}
