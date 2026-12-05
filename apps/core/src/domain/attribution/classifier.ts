import type { LocalizedMessage } from '../types/incident';
import type { LogLine, MetricSeries, ResponseFlag, SpanReporter, TraceSpan } from '../types/telemetry';
import { isCanarySeries } from '../slo/metric-path';

export type MeshFailureMode =
  | 'connection_pool_overflow'
  | 'host_ejection'
  | 'deadline_exceeded'
  | 'retry_overflow'
  | 'mesh_rate_limit_shedding'
  | 'connection_termination'
  | 'genuine_upstream_error'
  | 'upstream_load_shedding'
  | 'pod_crash_subset'
  | 'canary_failure'
  | 'latency_gray_failure'
  | 'unknown';

export interface ClassificationResult {
  failureMode: MeshFailureMode;
  responseFlag: ResponseFlag;
  reporter: SpanReporter | 'both' | 'unknown';
  isMeshSidecarCaused: boolean;
  summary: string;
  summaryMessage: LocalizedMessage;
}

export function classifyFailureMode(
  logs: LogLine[],
  spans: TraceSpan[],
  metrics: MetricSeries[],
  latencyThresholdMs = 500
): ClassificationResult {
  const errorLogs = logs.filter((l) => l.level === 'ERROR' || l.level === 'WARN');
  const flagCounts = new Map<ResponseFlag, number>();
  const reporters = new Set<SpanReporter>();

  for (const log of errorLogs) {
    if (log.response_flags && log.response_flags !== 'NONE') {
      flagCounts.set(log.response_flags, (flagCounts.get(log.response_flags) ?? 0) + 1);
    }
    if (log.reporter) {
      reporters.add(log.reporter);
    }
  }

  for (const span of spans) {
    const flag = span.attributes['response_flags'] as ResponseFlag | undefined;
    const rep = span.attributes['reporter'] as SpanReporter | undefined;
    if (flag && flag !== 'NONE') {
      flagCounts.set(flag, (flagCounts.get(flag) ?? 0) + 1);
    }
    if (rep) {
      reporters.add(rep);
    }
  }

  const dominantFlag = Array.from(flagCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'NONE';
  const reporterSummary: SpanReporter | 'both' | 'unknown' =
    reporters.has('source') && reporters.has('destination')
      ? 'both'
      : reporters.has('waypoint')
        ? 'waypoint'
        : reporters.has('source')
          ? 'source'
          : reporters.has('destination')
            ? 'destination'
            : 'unknown';

  const hasCxOverflow = metrics.some((m) => m.name === 'upstream_cx_overflow' && m.value > 0);
  const hasRqPendingOverflow = metrics.some(
    (m) => m.name === 'upstream_rq_pending_overflow' && m.value > 0
  );
  const hasOutlierEjection = metrics.some(
    (m) => m.name === 'outlier_detection.ejections_active' && m.value > 0
  );
  const hasRetryOverflow = metrics.some((m) => m.name === 'upstream_rq_retry_overflow' && m.value > 0);
  const hasPodCrash = metrics.some((m) => m.name === 'kube_pod_status_ready' && m.value === 0);
  const hasCanaryFailure =
    spans.some((s) => s.attributes['canary'] === true && s.status_code >= 500) ||
    (metrics.some((m) => isCanarySeries(m.labels) && m.value > 0) &&
      logs.some((l) => l.message.toLowerCase().includes('canary')));
  const hasLatencyGrayFailure =
    metrics.some((m) => m.name.includes('duration_ms_p99') && m.value > latencyThresholdMs) ||
    spans.some((s) => s.duration_ms > latencyThresholdMs && s.status_code < 500);
  const hasLoadShedding =
    metrics.some(
      (m) =>
        (m.name.includes('load_shed') || m.name.includes('upstream_rq_shed')) && m.value > 0
    ) ||
    errorLogs.some(
      (l) =>
        l.message.toLowerCase().includes('load shed') ||
        l.message.toLowerCase().includes('load_shed') ||
        l.message.toLowerCase().includes('x-envoy-overloaded')
    ) ||
    spans.some(
      (s) =>
        s.attributes['x-envoy-overloaded'] === true ||
        String(s.attributes['shed_reason'] ?? '').length > 0
    );

  if (dominantFlag === 'UO' || hasRqPendingOverflow || hasCxOverflow) {
    return {
      failureMode: 'connection_pool_overflow',
      responseFlag: 'UO',
      reporter: reporterSummary === 'unknown' ? 'source' : reporterSummary,
      isMeshSidecarCaused: true,
      summary: 'attribution.classifier.uo',
      summaryMessage: { key: 'attribution.classifier.uo' },
    };
  }
  if (dominantFlag === 'RL') {
    return {
      failureMode: 'mesh_rate_limit_shedding',
      responseFlag: 'RL',
      reporter: 'source',
      isMeshSidecarCaused: true,
      summary: 'attribution.classifier.rl',
      summaryMessage: { key: 'attribution.classifier.rl' },
    };
  }
  if (dominantFlag === 'UT') {
    return {
      failureMode: 'deadline_exceeded',
      responseFlag: 'UT',
      reporter: reporterSummary,
      isMeshSidecarCaused: true,
      summary: 'attribution.classifier.ut',
      summaryMessage: { key: 'attribution.classifier.ut' },
    };
  }
  if (dominantFlag === 'UH' || hasOutlierEjection) {
    return {
      failureMode: 'host_ejection',
      responseFlag: 'UH',
      reporter: 'source',
      isMeshSidecarCaused: true,
      summary: 'attribution.classifier.uh',
      summaryMessage: { key: 'attribution.classifier.uh' },
    };
  }
  if (dominantFlag === 'URX' || hasRetryOverflow) {
    return {
      failureMode: 'retry_overflow',
      responseFlag: 'URX',
      reporter: 'source',
      isMeshSidecarCaused: true,
      summary: 'attribution.classifier.urx',
      summaryMessage: { key: 'attribution.classifier.urx' },
    };
  }
  if (dominantFlag === 'UC') {
    return {
      failureMode: 'connection_termination',
      responseFlag: 'UC',
      reporter: reporterSummary,
      isMeshSidecarCaused: false,
      summary: 'attribution.classifier.uc',
      summaryMessage: { key: 'attribution.classifier.uc' },
    };
  }
  if (hasPodCrash) {
    return {
      failureMode: 'pod_crash_subset',
      responseFlag: dominantFlag,
      reporter: reporterSummary,
      isMeshSidecarCaused: false,
      summary: 'attribution.classifier.podCrash',
      summaryMessage: { key: 'attribution.classifier.podCrash' },
    };
  }
  if (hasCanaryFailure) {
    return {
      failureMode: 'canary_failure',
      responseFlag: dominantFlag,
      reporter: reporterSummary,
      isMeshSidecarCaused: false,
      summary: 'attribution.classifier.canary',
      summaryMessage: { key: 'attribution.classifier.canary' },
    };
  }
  if (hasLoadShedding) {
    return {
      failureMode: 'upstream_load_shedding',
      responseFlag: dominantFlag,
      reporter: reporterSummary === 'unknown' ? 'destination' : reporterSummary,
      isMeshSidecarCaused: false,
      summary: 'attribution.classifier.loadShedding',
      summaryMessage: { key: 'attribution.classifier.loadShedding' },
    };
  }
  if (hasLatencyGrayFailure) {
    return {
      failureMode: 'latency_gray_failure',
      responseFlag: dominantFlag,
      reporter: reporterSummary,
      isMeshSidecarCaused: false,
      summary: 'attribution.classifier.latencyGray',
      summaryMessage: { key: 'attribution.classifier.latencyGray' },
    };
  }
  if (reporterSummary === 'both' || spans.some((s) => s.span_kind === 'SERVER' && s.status_code >= 500)) {
    return {
      failureMode: 'genuine_upstream_error',
      responseFlag: dominantFlag,
      reporter: reporterSummary,
      isMeshSidecarCaused: false,
      summary: 'attribution.classifier.upstreamError',
      summaryMessage: { key: 'attribution.classifier.upstreamError' },
    };
  }

  return {
    failureMode: 'unknown',
    responseFlag: dominantFlag,
    reporter: reporterSummary,
    isMeshSidecarCaused: false,
    summary: 'attribution.classifier.unknown',
    summaryMessage: { key: 'attribution.classifier.unknown' },
  };
}
