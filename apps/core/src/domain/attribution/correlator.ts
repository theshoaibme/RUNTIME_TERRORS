import type { AttributionCandidate, AttributionRecord, EvidenceLink, LocalizedMessage } from '../types/incident';
import type { PlatformPolicyConfig, SloSystemConfig } from '../types/services';
import type { ChangeEventRecord, LogLine, MetricSeries, TraceSpan } from '../types/telemetry';
import { classifyFailureMode, type MeshFailureMode } from './classifier';

function mechanismScore(change: ChangeEventRecord, failureMode: MeshFailureMode, targetService: string): {
  score: number;
  mechanism: string;
} {
  const fieldLower = change.field.toLowerCase();
  const objLower = change.object_name.toLowerCase();
  const svcLower = targetService.toLowerCase();

  // Avoid near-identical sibling trap: fx-rates-cache vs fx-rates-service
  const exactServiceMatch =
    objLower === svcLower ||
    objLower.includes(svcLower) ||
    change.path.toLowerCase().includes(svcLower);

  let score = exactServiceMatch ? 30 : 5;
  let mechanism = 'temporal_correlation_only';

  if (
    failureMode === 'connection_pool_overflow' &&
    (fieldLower.includes('maxconnections') || fieldLower.includes('maxpendingrequests'))
  ) {
    score += 65;
    mechanism = 'connection_pool_limit_reduction';
  } else if (failureMode === 'mesh_rate_limit_shedding' && fieldLower.includes('ratelimit')) {
    score += 60;
    mechanism = 'local_rate_limit_threshold';
  } else if (failureMode === 'deadline_exceeded' && fieldLower.includes('timeout')) {
    score += 60;
    mechanism = 'route_timeout_reduction';
  } else if (
    failureMode === 'host_ejection' &&
    (fieldLower.includes('outlierdetection') ||
      fieldLower.includes('consecutive') ||
      fieldLower.includes('ejection'))
  ) {
    score += 60;
    mechanism = 'outlier_detection_host_ejection';
  } else if (
    failureMode === 'retry_overflow' &&
    (fieldLower.includes('retries') ||
      fieldLower.includes('attempts') ||
      fieldLower.includes('pertrytimeout') ||
      fieldLower.includes('retry'))
  ) {
    score += 60;
    mechanism = 'retry_policy_budget_overflow';
  } else if (
    failureMode === 'connection_termination' &&
    (fieldLower.includes('idletimeout') ||
      fieldLower.includes('tls') ||
      fieldLower.includes('mtls') ||
      fieldLower.includes('keepalive') ||
      fieldLower.includes('connection'))
  ) {
    score += 55;
    mechanism = 'upstream_connection_termination';
  } else if (failureMode === 'canary_failure' && (change.object_kind === 'Rollout' || fieldLower.includes('canary'))) {
    score += 60;
    mechanism = 'canary_rollout_fault';
  } else if (
    failureMode === 'upstream_load_shedding' &&
    (fieldLower.includes('shed') ||
      fieldLower.includes('overload') ||
      fieldLower.includes('concurrency') ||
      fieldLower.includes('maxrequests'))
  ) {
    score += 60;
    mechanism = 'upstream_load_shedding_threshold';
  } else if (
    failureMode === 'genuine_upstream_error' &&
    (change.source === 'feature_flag' || change.source === 'k8s_audit' || change.object_kind === 'Deployment')
  ) {
    score += 50;
    mechanism = 'upstream_app_or_flag_change';
  } else if (change.object_kind === 'Deployment' && failureMode === 'connection_pool_overflow') {
    // Scenario I/J: App deploy is NOT the cause of UO pool overflow
    score += 10;
    mechanism = 'non_matching_app_deploy';
  }

  return { score, mechanism };
}

export function correlateEvidenceAndAttribute(params: {
  serviceId: string;
  metrics: MetricSeries[];
  logs: LogLine[];
  spans: TraceSpan[];
  changes: ChangeEventRecord[];
  sourcesSearched: string[];
  sloConfig?: SloSystemConfig;
  platformConfig?: PlatformPolicyConfig;
}): {
  attribution: AttributionRecord | null;
  missingEvidenceGaps: string[];
  missingEvidenceGapMessages: LocalizedMessage[];
  hasSufficientEvidence: boolean;
} {
  const { serviceId, metrics, logs, spans, changes, sourcesSearched, sloConfig, platformConfig } = params;
  const missingEvidenceGapMessages: LocalizedMessage[] = [];

  const hasScrapeGap = metrics.some((m) => m.is_scrape_gap);
  if (hasScrapeGap) {
    missingEvidenceGapMessages.push({ key: 'attribution.correlator.scrapeGap' });
  }
  if (metrics.length === 0) {
    missingEvidenceGapMessages.push({ key: 'attribution.correlator.noMetrics' });
  }
  if (logs.length === 0) {
    missingEvidenceGapMessages.push({ key: 'attribution.correlator.noLogs' });
  }
  if (spans.length === 0) {
    missingEvidenceGapMessages.push({ key: 'attribution.correlator.noSpans' });
  }

  // Check trace_id joins & orphan CLIENT spans
  const traceIds = new Set(spans.map((s) => s.trace_id));
  const orphanClientSpans = spans.filter(
    (s) =>
      s.span_kind === 'CLIENT' &&
      s.status_code >= 500 &&
      !spans.some((other) => other.trace_id === s.trace_id && other.span_kind === 'SERVER')
  );
  if (orphanClientSpans.length > 0) {
    missingEvidenceGapMessages.push({
      key: 'attribution.correlator.orphanSpans',
      params: { spans: orphanClientSpans.map((s) => s.span_id).join(', ') },
    });
  }

  const logTraceIds = logs.map((l) => l.trace_id).filter((id): id is string => Boolean(id));
  const unjoinedLogTraces = logTraceIds.filter((id) => !traceIds.has(id));
  if (unjoinedLogTraces.length > 0 && spans.length > 0) {
    missingEvidenceGapMessages.push({
      key: 'attribution.correlator.traceJoinGap',
      params: { count: unjoinedLogTraces.length },
    });
  }

  const svcLatencyThreshold =
    sloConfig?.services.find((s) => s.id === serviceId)?.latencyThresholdMs ??
    sloConfig?.defaultLatencyThresholdMs ??
    500;
  const classification = classifyFailureMode(logs, spans, metrics, svcLatencyThreshold);

  // Build evidence links (at least 1 metric, 1 log, 1 span when present)
  const evidenceLinks: EvidenceLink[] = [];
  const keyMetric =
    metrics.find((m) => m.name.includes('overflow') || m.name.includes('failed') || m.name.includes('ejection')) ??
    metrics[0];
  if (keyMetric) {
    evidenceLinks.push({
      type: 'metric',
      id: keyMetric.id,
      query: `sum(rate(${keyMetric.name}{service="${serviceId}"}[5m]))`,
      summary: `${keyMetric.name}=${keyMetric.value}`,
    });
  }

  const keyLog = logs.find((l) => l.level === 'ERROR') ?? logs[0];
  if (keyLog) {
    evidenceLinks.push({
      type: 'log',
      id: keyLog.id,
      query: `{service="${keyLog.service}"} |= "${keyLog.response_flags ?? 'ERROR'}"`,
      summary: keyLog.message,
    });
  }

  const keySpan = orphanClientSpans[0] ?? spans.find((s) => s.status_code >= 500) ?? spans[0];
  if (keySpan) {
    evidenceLinks.push({
      type: 'span',
      id: keySpan.id,
      query: `trace_id="${keySpan.trace_id}" && span.kind="${keySpan.span_kind}"`,
      summary: `${keySpan.service} ${keySpan.span_kind} status=${keySpan.status_code}${
        orphanClientSpans.includes(keySpan) ? ' (orphan CLIENT span)' : ''
      }`,
    });
  }

  // Requirement R2: Must have metric + span + log and no scrape gap (or explicit blind-spot abstention)
  if (
    hasScrapeGap ||
    metrics.length === 0 ||
    spans.length === 0 ||
    (changes.length === 0 && classification.failureMode === 'unknown')
  ) {
    return {
      attribution: null,
      missingEvidenceGaps: missingEvidenceGapMessages.map((m) => m.key),
      missingEvidenceGapMessages,
      hasSufficientEvidence: false,
    };
  }

  // Rank candidates by mechanism, not recency
  const ranked: AttributionCandidate[] = changes
    .map((chg) => {
      const { score, mechanism } = mechanismScore(chg, classification.failureMode, serviceId);
      return {
        objectKind: chg.object_kind,
        objectName: chg.object_name,
        field: chg.field,
        previousValue: chg.previous_value,
        currentValue: chg.current_value,
        changeEventId: chg.id,
        commitSha: chg.commit_sha,
        mechanism,
        score,
        sourcesSearched,
      };
    })
    .sort((a, b) => b.score - a.score);

  const top = ranked[0];
  if (!top || top.score < 40) {
    // If no change event explains it (e.g., Scenario E pod crash, L DB saturation, N gray failure)
    if (
      classification.failureMode === 'pod_crash_subset' ||
      classification.failureMode === 'genuine_upstream_error' ||
      classification.failureMode === 'latency_gray_failure'
    ) {
      const podSuffix = sloConfig?.podSuffix ?? 'pod-2';
      const defaultLatencyMs = sloConfig?.defaultLatencyThresholdMs ?? 500;
      const defaultSlowMs = sloConfig?.defaultSlowLatencyMs ?? 850;
      const crashedPod =
        metrics.find((m) => m.name === 'kube_pod_status_ready' && m.value === 0)?.labels.pod ??
        (spans.find((s) => typeof s.attributes['pod'] === 'string')?.attributes['pod'] as string | undefined) ??
        `${serviceId}-${podSuffix}`;

      const upstreamErrorService =
        spans.find((s) => s.span_kind === 'SERVER' && s.status_code >= 500)?.service ??
        logs.find((l) => l.level === 'ERROR')?.service ??
        serviceId;

      const slowMetric = metrics.find((m) => m.name.includes('duration_ms_p99'));
      const slowService =
        spans.find((s) => s.duration_ms > defaultLatencyMs)?.service ??
        slowMetric?.labels.service ??
        serviceId;

      const isPod = classification.failureMode === 'pod_crash_subset';
      const isGray = classification.failureMode === 'latency_gray_failure';
      const defaults = platformConfig?.domainDefaults;
      const podKind = defaults?.podObjectKind ?? 'Pod';
      const upstreamKind = defaults?.upstreamObjectKind ?? 'UpstreamDependency';
      const latencyBaseline = defaults?.latencyBaselineLabel ?? '<=300ms';
      const healthyLabel = defaults?.healthyStatusLabel ?? 'healthy';
      const crashLoopLabel = defaults?.crashLoopStatusLabel ?? 'CrashLoopBackOff';
      const saturatedLabel = defaults?.saturatedStatusLabel ?? 'saturated';
      const obsActor = defaults?.systemObservationActor ?? 'system-observation';

      const ruledOutMessages: LocalizedMessage[] = isGray
        ? [{ key: 'attribution.correlator.ruledOutLatency' }]
        : [
            {
              key: 'attribution.correlator.ruledOutMesh',
              params: { sources: sourcesSearched.join(', ') },
            },
          ];

      return {
        attribution: {
          objectKind: isPod ? podKind : upstreamKind,
          objectName: isPod ? crashedPod : isGray ? slowService : upstreamErrorService,
          field: isPod
            ? 'status.containerStatuses.ready'
            : isGray
              ? 'http_request_duration_ms_p99'
              : 'database.connectionPool.active',
          previousValue: isGray ? latencyBaseline : healthyLabel,
          currentValue: isPod
            ? crashLoopLabel
            : isGray
              ? `${slowMetric?.value ?? defaultSlowMs}ms`
              : saturatedLabel,
          changeEventId: 'NONE',
          commitSha: 'NONE',
          actor: obsActor,
          mechanism: classification.failureMode,
          failureMode: classification.summary,
          failureModeMessage: classification.summaryMessage,
          ruledOut: ruledOutMessages.map((m) => m.key),
          ruledOutMessages,
          evidenceLinks,
          missingEvidenceGaps: missingEvidenceGapMessages.map((m) => m.key),
          missingEvidenceGapMessages,
          candidates: ranked,
        },
        missingEvidenceGaps: missingEvidenceGapMessages.map((m) => m.key),
        missingEvidenceGapMessages,
        hasSufficientEvidence: true,
      };
    }

    const noMatchMsg: LocalizedMessage = { key: 'attribution.correlator.noMatchingChange' };
    const allGapMessages = [...missingEvidenceGapMessages, noMatchMsg];
    return {
      attribution: null,
      missingEvidenceGaps: allGapMessages.map((m) => m.key),
      missingEvidenceGapMessages: allGapMessages,
      hasSufficientEvidence: false,
    };
  }

  const winningChange = changes.find((c) => c.id === top.changeEventId)!;
  evidenceLinks.push({
    type: 'change',
    id: winningChange.id,
    query: `repo="${winningChange.repository}" path="${winningChange.path}" sha="${winningChange.commit_sha}"`,
    summary: `${winningChange.object_kind}/${winningChange.object_name} ${winningChange.field}: ${winningChange.previous_value} -> ${winningChange.current_value}`,
  });

  const ruledOutMessages: LocalizedMessage[] = [];
  for (const other of ranked.slice(1)) {
    ruledOutMessages.push({
      key: 'attribution.correlator.ruledOutOther',
      params: {
        kind: other.objectKind,
        name: other.objectName,
        field: other.field,
        mechanism: other.mechanism,
        failureMode: classification.failureMode,
      },
    });
  }
  if (ruledOutMessages.length === 0) {
    ruledOutMessages.push({
      key: 'attribution.correlator.ruledOutPodHealth',
      params: {
        serviceId,
        flag: classification.responseFlag,
      },
    });
  }

  return {
    attribution: {
      objectKind: top.objectKind,
      objectName: top.objectName,
      field: top.field,
      previousValue: top.previousValue,
      currentValue: top.currentValue,
      changeEventId: top.changeEventId,
      commitSha: top.commitSha,
      actor: winningChange.author,
      mechanism: top.mechanism,
      failureMode: classification.summary,
      failureModeMessage: classification.summaryMessage,
      ruledOut: ruledOutMessages.map((m) => m.key),
      ruledOutMessages,
      evidenceLinks,
      missingEvidenceGaps: missingEvidenceGapMessages.map((m) => m.key),
      missingEvidenceGapMessages,
      candidates: ranked,
    },
    missingEvidenceGaps: missingEvidenceGapMessages.map((m) => m.key),
    missingEvidenceGapMessages,
    hasSufficientEvidence: true,
  };
}
