import type { BurnRateEvaluation, ExclusionImpact, SliReport } from '../types/incident';
import type { BurnRateTierConfig, ExclusionRuleConfig, ServiceDefinition, SloSystemConfig } from '../types/services';
import type { MetricSeries, RequestObservation } from '../types/telemetry';
import {
  groupMetricsByWindow,
  resolveMetricFamilies,
  summarizeMetricPath,
  type MetricFamilies,
  type MetricPathCounts,
} from './metric-path';
import { EXCLUSION_CANARY, EXCLUSION_RATE_LIMIT, EXCLUSION_RETRY } from './exclusion-names';
import { isMeshRateLimited, isSuccessOutcome } from './outcome';

const SECONDS_PER_DAY = 86_400;
const DEFAULT_EXPECTED_RPS = 100;
const DEFAULT_PER_MERCHANT_MIN_REQUESTS = 5;
const DEFAULT_PER_MERCHANT_BUDGET_MULTIPLIER = 10;
const MAX_COUNTER_WINDOW_MINUTES = 4320; // 72 h of 1-minute counters (R8)
const SCRAPE_INTERVAL_MS = 60_000;

// ---------------------------------------------------------------------------
// Shared arithmetic
// ---------------------------------------------------------------------------

function round(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

function ratio(numerator: number, denominator: number, empty: number): number {
  return denominator > 0 ? numerator / denominator : empty;
}

function enabledExclusionNames(config: SloSystemConfig): Set<string> {
  return new Set(config.exclusions.filter((e) => e.enabled).map((e) => e.name));
}

/** Error budget over the service window (Appendix C): budget = expected requests × (1 − objective). */
function computeErrorBudget(userVisibleFailed: number, service: ServiceDefinition, config: SloSystemConfig) {
  const expectedRps = config.expectedRequestsPerSecond ?? DEFAULT_EXPECTED_RPS;
  const expectedWindowRequests = expectedRps * SECONDS_PER_DAY * service.windowDays;
  const errorBudgetTotalRequests = Math.max(1, Math.round(expectedWindowRequests * (1 - service.objective)));
  const errorBudgetConsumedPercent = round((userVisibleFailed / errorBudgetTotalRequests) * 100, 2);
  return {
    errorBudgetTotalRequests,
    errorBudgetConsumedPercent,
    errorBudgetRemainingPercent: round(Math.max(0, 100 - errorBudgetConsumedPercent), 2),
  };
}

/** A counterfactual: the SLI the platform would report had this one exclusion been disabled. */
interface Counterfactual {
  removedCount: number;
  total: number;
  failed: number;
}

function toExclusionImpact(rule: ExclusionRuleConfig, cf: Counterfactual): ExclusionImpact {
  return {
    ruleId: rule.id,
    ruleName: rule.name,
    descriptionKey: rule.descriptionKey,
    removedCount: cf.removedCount,
    sliWithoutExclusion: round(ratio(Math.max(0, cf.total - cf.failed), cf.total, 1), 6),
  };
}

interface Totals {
  userVisibleTotal: number;
  userVisibleFailed: number;
  internalTotal: number;
  internalErrorCount: number;
}

/** Fields every SLI source path reports identically once the totals are known. */
function buildCommonReport(
  totals: Totals,
  service: ServiceDefinition,
  config: SloSystemConfig,
  longWindowPriorErrorRate = 0
) {
  const userVisibleSuccess = Math.max(0, totals.userVisibleTotal - totals.userVisibleFailed);
  const userVisibleErrorRate = ratio(totals.userVisibleFailed, totals.userVisibleTotal, 0);
  const { singleWindow5m, tiers } = evaluateBurnRateTiers(
    userVisibleErrorRate,
    service.objective,
    config.burnRateTiers,
    longWindowPriorErrorRate
  );
  return {
    serviceId: service.id,
    objective: service.objective,
    windowDays: service.windowDays,
    userVisibleSuccess,
    userVisibleTotal: totals.userVisibleTotal,
    userVisibleSli: round(ratio(userVisibleSuccess, totals.userVisibleTotal, 1), 6),
    userVisibleErrorRate: round(userVisibleErrorRate, 6),
    internalTotal: totals.internalTotal,
    internalErrorCount: totals.internalErrorCount,
    internalErrorRate: round(ratio(totals.internalErrorCount, totals.internalTotal, 0), 6),
    singleWindowBurnRate5m: singleWindow5m,
    burnRateTiers: tiers,
    ...computeErrorBudget(totals.userVisibleFailed, service, config),
  };
}

function isBadTimeslice(total: number, failed: number, objective: number): boolean {
  return total > 0 && failed / total > 1 - objective;
}

// ---------------------------------------------------------------------------
// Burn rate (Appendix C, Part II errata #5 and #6)
// ---------------------------------------------------------------------------

/**
 * burn rate = observed error rate / (1 − objective).
 * A 5-minute fixture has no long window: the long window blends the observed
 * rate with `longWindowPriorErrorRate` for the remaining minutes (errata #5).
 * A tier fires only when the long AND short windows both exceed it (errata #6).
 */
export function evaluateBurnRateTiers(
  observedErrorRate: number,
  objective: number,
  tiers: BurnRateTierConfig[],
  longWindowPriorErrorRate = 0
): { singleWindow5m: number; tiers: BurnRateEvaluation[] } {
  const errorBudgetFraction = Math.max(1e-9, 1 - objective);
  const shortBurnRate = observedErrorRate / errorBudgetFraction;

  const evaluated = tiers.map((tier) => {
    const longWeight5m = Math.min(1, 5 / tier.longWindowMinutes);
    const blendedLongRate = observedErrorRate * longWeight5m + longWindowPriorErrorRate * (1 - longWeight5m);
    const longBurnRate = blendedLongRate / errorBudgetFraction;
    const firing = shortBurnRate >= tier.burnRateThreshold && longBurnRate >= tier.burnRateThreshold;

    return {
      tier: tier.tier,
      name: tier.name,
      longWindowMinutes: tier.longWindowMinutes,
      shortWindowMinutes: tier.shortWindowMinutes,
      longBurnRate: round(longBurnRate, 2),
      shortBurnRate: round(shortBurnRate, 2),
      threshold: tier.burnRateThreshold,
      firing,
      severity: tier.severity,
    };
  });

  return { singleWindow5m: round(shortBurnRate, 2), tiers: evaluated };
}

// ---------------------------------------------------------------------------
// Request path
// ---------------------------------------------------------------------------

function filterRequestsWithExclusions(
  requests: RequestObservation[],
  enabledExclusions: Set<string>
): { kept: RequestObservation[]; removedByRule: Record<string, number> } {
  const removedByRule: Record<string, number> = {
    [EXCLUSION_CANARY]: 0,
    [EXCLUSION_RATE_LIMIT]: 0,
    [EXCLUSION_RETRY]: 0,
  };
  const kept: RequestObservation[] = [];

  for (const req of requests) {
    if (enabledExclusions.has(EXCLUSION_CANARY) && req.is_canary) {
      removedByRule[EXCLUSION_CANARY]++;
      continue;
    }
    if (enabledExclusions.has(EXCLUSION_RATE_LIMIT) && isMeshRateLimited(req)) {
      removedByRule[EXCLUSION_RATE_LIMIT]++;
      continue;
    }
    if (enabledExclusions.has(EXCLUSION_RETRY) && req.attempt_number > 1) {
      removedByRule[EXCLUSION_RETRY]++;
      continue;
    }
    kept.push(req);
  }

  return { kept, removedByRule };
}

function countFailed(requests: RequestObservation[]): number {
  return requests.reduce((acc, r) => acc + (isSuccessOutcome(r.outcome) ? 0 : 1), 0);
}

function computeLatencySliFromRequests(kept: RequestObservation[], service: ServiceDefinition) {
  const latencies = kept.map((r) => r.latency_ms).sort((a, b) => a - b);
  const p99Index = Math.max(0, Math.ceil(latencies.length * 0.99) - 1);
  const p99Ms = latencies.length > 0 ? latencies[p99Index] : 0;
  const slowRequests = kept.filter((r) => r.latency_ms > service.latencyThresholdMs);
  const goodRatio = ratio(kept.length - slowRequests.length, kept.length, 1);
  return {
    thresholdMs: service.latencyThresholdMs,
    p99Ms,
    goodRatio: round(goodRatio, 4),
    firing: p99Ms > service.latencyThresholdMs && goodRatio < service.objective,
    affectedRoutes: Array.from(new Set(slowRequests.map((r) => r.route))),
  };
}

type MerchantBuckets = Map<string, { total: number; failed: number }>;

function evaluateMerchantBuckets(buckets: MerchantBuckets, service: ServiceDefinition, config: SloSystemConfig) {
  const minRequests = config.perMerchantMinRequests ?? DEFAULT_PER_MERCHANT_MIN_REQUESTS;
  const multiplier = config.perMerchantErrorBudgetMultiplier ?? DEFAULT_PER_MERCHANT_BUDGET_MULTIPLIER;
  const report = Array.from(buckets.entries()).map(([merchantId, stats]) => {
    const errorRate = ratio(stats.failed, stats.total, 0);
    return {
      merchantId,
      total: stats.total,
      failed: stats.failed,
      errorRate: round(errorRate, 4),
      firing: stats.total >= minRequests && errorRate > (1 - service.objective) * multiplier,
    };
  });
  return report.length > 0 ? report : undefined;
}

export function computeSliFromRequests(
  requests: RequestObservation[],
  service: ServiceDefinition,
  config: SloSystemConfig,
  longWindowPriorErrorRate = 0
): SliReport {
  const enabledNames = enabledExclusionNames(config);
  const { kept, removedByRule } = filterRequestsWithExclusions(requests, enabledNames);
  const userVisibleFailed = countFailed(kept);

  const firstAttempts = requests.filter((r) => r.attempt_number === 1).length;
  const retryAmplificationFactor = firstAttempts > 0 ? round(requests.length / firstAttempts, 3) : 1;

  const exclusionsApplied = config.exclusions
    .filter((e) => e.enabled)
    .map((rule) => {
      const withoutRule = new Set(enabledNames);
      withoutRule.delete(rule.name);
      const cf = filterRequestsWithExclusions(requests, withoutRule).kept;
      return toExclusionImpact(rule, {
        removedCount: removedByRule[rule.name] ?? 0,
        total: cf.length,
        failed: countFailed(cf),
      });
    });

  const merchantBuckets: MerchantBuckets = new Map();
  const minuteBuckets = new Map<string, { total: number; failed: number }>();
  for (const r of kept) {
    const failed = isSuccessOutcome(r.outcome) ? 0 : 1;
    const minute = minuteBuckets.get(r.timestamp.slice(0, 16)) ?? { total: 0, failed: 0 };
    minute.total++;
    minute.failed += failed;
    minuteBuckets.set(r.timestamp.slice(0, 16), minute);
    if (!r.merchant_id) continue;
    const merchant = merchantBuckets.get(r.merchant_id) ?? { total: 0, failed: 0 };
    merchant.total++;
    merchant.failed += failed;
    merchantBuckets.set(r.merchant_id, merchant);
  }
  const timeslicesBadMinutes = Array.from(minuteBuckets.values()).filter((b) =>
    isBadTimeslice(b.total, b.failed, service.objective)
  ).length;

  const common = buildCommonReport(
    {
      userVisibleTotal: kept.length,
      userVisibleFailed,
      internalTotal: requests.length,
      internalErrorCount: countFailed(requests),
    },
    service,
    config,
    longWindowPriorErrorRate
  );

  return {
    ...common,
    retryAmplificationFactor,
    exclusionsApplied,
    latencySli: computeLatencySliFromRequests(kept, service),
    perMerchantSli: evaluateMerchantBuckets(merchantBuckets, service, config),
    lowTrafficGuardTriggered: kept.length > 0 && kept.length < config.lowTrafficMinRequests,
    occurrencesVsTimeslices: {
      occurrencesErrorRate: common.userVisibleErrorRate,
      timeslicesBadMinutes,
      timeslicesTotalMinutes: Math.max(1, minuteBuckets.size),
    },
    sourcePath: 'requests',
  };
}

// ---------------------------------------------------------------------------
// Metric path (Appendix A.3: a second, independent route to the same answers)
// ---------------------------------------------------------------------------

interface MetricPathTotals extends Totals {
  counts: MetricPathCounts;
}

/**
 * Applies the enabled exclusions to metric counts. Edge counters count user
 * requests, so retries never reach them; retry deduplication only matters for
 * the internal (attempt) view.
 */
function applyMetricExclusions(counts: MetricPathCounts, enabled: Set<string>): MetricPathTotals {
  const canary = enabled.has(EXCLUSION_CANARY);
  const rateLimit = enabled.has(EXCLUSION_RATE_LIMIT);
  const userVisibleTotal = Math.max(
    0,
    counts.edgeTotal - (canary ? counts.canaryTotal : 0) - (rateLimit ? counts.rateLimitedTotal : 0)
  );
  const userVisibleFailed = Math.min(
    userVisibleTotal,
    Math.max(0, counts.edgeErrors - (canary ? counts.canaryErrors : 0) - (rateLimit ? counts.rateLimitedErrors : 0))
  );
  const hasAttempts = counts.attemptsTotal > 0;
  return {
    counts,
    userVisibleTotal,
    userVisibleFailed,
    internalTotal: hasAttempts ? counts.attemptsTotal : counts.edgeTotal,
    internalErrorCount: hasAttempts && counts.attemptsFailed > 0 ? counts.attemptsFailed : counts.edgeErrors,
  };
}

function metricCounterfactual(rule: ExclusionRuleConfig, totals: MetricPathTotals): Counterfactual {
  const { counts } = totals;
  switch (rule.name) {
    case EXCLUSION_CANARY:
      return {
        removedCount: counts.canaryTotal,
        total: totals.userVisibleTotal + counts.canaryTotal,
        failed: totals.userVisibleFailed + counts.canaryErrors,
      };
    case EXCLUSION_RATE_LIMIT:
      return {
        removedCount: counts.rateLimitedTotal,
        total: totals.userVisibleTotal + counts.rateLimitedTotal,
        failed: totals.userVisibleFailed + counts.rateLimitedErrors,
      };
    case EXCLUSION_RETRY: {
      const failedRetries = Math.max(0, counts.attemptsFailed - counts.edgeErrors);
      return {
        removedCount: counts.attemptsRetried,
        total: totals.userVisibleTotal + counts.attemptsRetried,
        failed: totals.userVisibleFailed + failedRetries,
      };
    }
    default:
      return { removedCount: 0, total: totals.userVisibleTotal, failed: totals.userVisibleFailed };
  }
}

function computeLatencySliFromMetrics(metrics: MetricSeries[], service: ServiceDefinition) {
  const latencyMetrics = metrics.filter((m) => m.name.includes('duration_ms_p99') || m.name === 'latency_p99_ms');
  if (latencyMetrics.length === 0) return undefined;
  const p99Ms = latencyMetrics.reduce((max, m) => Math.max(max, m.value), 0);
  const affectedRoutes = latencyMetrics
    .filter((m) => m.value > service.latencyThresholdMs && m.labels.route)
    .map((m) => m.labels.route);
  // A p99 gauge bounds the slow share but cannot give the good-event ratio, so it is omitted.
  return {
    thresholdMs: service.latencyThresholdMs,
    p99Ms,
    firing: p99Ms > service.latencyThresholdMs,
    affectedRoutes: Array.from(new Set(affectedRoutes)),
  };
}

function computeMerchantSliFromMetrics(metrics: MetricSeries[], service: ServiceDefinition, config: SloSystemConfig) {
  const buckets: MerchantBuckets = new Map();
  for (const m of metrics) {
    const merchantId = m.labels.merchant_id;
    if (!merchantId) continue;
    const bucket = buckets.get(merchantId) ?? { total: 0, failed: 0 };
    if (m.name.includes('failed') || m.name.includes('error')) {
      bucket.failed += m.value;
    } else if (m.name.includes('total') || m.name.includes('requests')) {
      bucket.total += m.value;
    }
    buckets.set(merchantId, bucket);
  }
  return evaluateMerchantBuckets(buckets, service, config);
}

export function computeSliFromMetrics(
  metrics: MetricSeries[],
  service: ServiceDefinition,
  config: SloSystemConfig
): SliReport {
  const families: MetricFamilies = resolveMetricFamilies(config.metricFamilies);
  const enabled = enabledExclusionNames(config);
  const counts = summarizeMetricPath(metrics, families);
  const noDataAlert = !counts.hasEdgeSeries;
  const totals = applyMetricExclusions(counts, enabled);

  const timeslices = groupMetricsByWindow(metrics)
    .map((bucket) => applyMetricExclusions(summarizeMetricPath(bucket, families), enabled))
    .filter((t) => t.counts.hasEdgeSeries);
  const retryAmplificationFactor =
    counts.attemptsTotal > counts.attemptsRetried
      ? round(counts.attemptsTotal / (counts.attemptsTotal - counts.attemptsRetried), 3)
      : 1;

  const common = buildCommonReport(totals, service, config);
  return {
    ...common,
    retryAmplificationFactor,
    exclusionsApplied: config.exclusions
      .filter((e) => e.enabled)
      .map((rule) => toExclusionImpact(rule, metricCounterfactual(rule, totals))),
    latencySli: computeLatencySliFromMetrics(metrics, service),
    perMerchantSli: computeMerchantSliFromMetrics(metrics, service, config),
    lowTrafficGuardTriggered: noDataAlert || totals.userVisibleTotal < config.lowTrafficMinRequests,
    noDataAlert,
    occurrencesVsTimeslices: {
      occurrencesErrorRate: common.userVisibleErrorRate,
      timeslicesBadMinutes: timeslices.filter((t) =>
        isBadTimeslice(t.userVisibleTotal, t.userVisibleFailed, service.objective)
      ).length,
      timeslicesTotalMinutes: Math.max(1, timeslices.length),
    },
    sourcePath: 'metrics',
  };
}

// ---------------------------------------------------------------------------
// 72 h counter path (R8)
// ---------------------------------------------------------------------------

export interface CounterPoint {
  timestamp: string;
  value: number;
}

export interface CounterRolloverResult {
  totalDelta: number;
  resetsDetected: number;
  scrapeGapsDetected: number;
  missingMinutes: string[];
  buckets: Array<{ minute: string; delta: number; resetOccurred: boolean; gapBefore?: boolean }>;
}

/**
 * Evaluates monotonic 1-minute counter samples over up to 72 h (4320 minutes),
 * handling counter resets (curr < prev ⇒ delta = curr) and detecting
 * scrape gaps (Δt > 60 s).
 */
export function evaluateCounterSeriesWithRollover(
  points: CounterPoint[],
  maxWindowMinutes = MAX_COUNTER_WINDOW_MINUTES
): CounterRolloverResult {
  const empty: CounterRolloverResult = {
    totalDelta: 0,
    resetsDetected: 0,
    scrapeGapsDetected: 0,
    missingMinutes: [],
    buckets: [],
  };
  if (points.length === 0) return empty;

  const sorted = [...points]
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .slice(-maxWindowMinutes);

  const result = { ...empty, missingMinutes: [] as string[], buckets: [] as CounterRolloverResult['buckets'] };
  result.buckets.push({ minute: sorted[0].timestamp.slice(0, 16), delta: 0, resetOccurred: false });

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const gapBefore = new Date(curr.timestamp).getTime() - new Date(prev.timestamp).getTime() > SCRAPE_INTERVAL_MS;
    if (gapBefore) {
      result.scrapeGapsDetected++;
      result.missingMinutes.push(`${prev.timestamp.slice(0, 16)}..${curr.timestamp.slice(0, 16)}`);
    }
    const resetOccurred = curr.value < prev.value;
    const delta = resetOccurred ? Math.max(0, curr.value) : curr.value - prev.value;
    if (resetOccurred) result.resetsDetected++;
    result.totalDelta += delta;
    result.buckets.push({ minute: curr.timestamp.slice(0, 16), delta, resetOccurred, gapBefore });
  }

  return result;
}

export interface CounterWindowParams {
  totalPoints: CounterPoint[];
  failedPoints: CounterPoint[];
  canaryPoints?: CounterPoint[];
  /** Failed canary requests. When absent, every canary request is assumed failed. */
  canaryFailedPoints?: CounterPoint[];
  ratelimitPoints?: CounterPoint[];
  retryPoints?: CounterPoint[];
  /** Failed retry attempts. When absent, retries are assumed to carry no failures. */
  retryFailedPoints?: CounterPoint[];
  service: ServiceDefinition;
  config: SloSystemConfig;
  windowMinutes?: number;
}

export function computeSliFromCounterWindow(
  params: CounterWindowParams
): SliReport & { resetsDetected: number; scrapeGapsDetected: number } {
  const windowMinutes = params.windowMinutes ?? MAX_COUNTER_WINDOW_MINUTES;
  const evaluate = (points?: CounterPoint[]) => evaluateCounterSeriesWithRollover(points ?? [], windowMinutes);
  const totalEval = evaluate(params.totalPoints);
  const failedEval = evaluate(params.failedPoints);
  const canaryEval = evaluate(params.canaryPoints);
  const ratelimitEval = evaluate(params.ratelimitPoints);
  const retryEval = evaluate(params.retryPoints);

  const enabled = enabledExclusionNames(params.config);
  const canaryRemoved = enabled.has(EXCLUSION_CANARY) ? canaryEval.totalDelta : 0;
  const canaryFailedRemoved = !enabled.has(EXCLUSION_CANARY)
    ? 0
    : params.canaryFailedPoints
      ? evaluate(params.canaryFailedPoints).totalDelta
      : canaryRemoved;
  const ratelimitRemoved = enabled.has(EXCLUSION_RATE_LIMIT) ? ratelimitEval.totalDelta : 0;
  const retryRemoved = enabled.has(EXCLUSION_RETRY) ? retryEval.totalDelta : 0;
  const retryFailedRemoved = enabled.has(EXCLUSION_RETRY) ? evaluate(params.retryFailedPoints).totalDelta : 0;

  const internalTotal = totalEval.totalDelta;
  const internalErrorCount = failedEval.totalDelta;
  const noDataAlert = params.totalPoints.length === 0;
  const userVisibleTotal = noDataAlert
    ? 0
    : Math.max(1, internalTotal - canaryRemoved - ratelimitRemoved - retryRemoved);
  const userVisibleFailed = noDataAlert
    ? 0
    : Math.min(
        userVisibleTotal,
        Math.max(0, internalErrorCount - canaryFailedRemoved - ratelimitRemoved - retryFailedRemoved)
      );

  const removedFor = (rule: ExclusionRuleConfig): Counterfactual => {
    if (rule.name === EXCLUSION_CANARY) {
      return { removedCount: canaryRemoved, total: userVisibleTotal + canaryRemoved, failed: userVisibleFailed + canaryFailedRemoved };
    }
    if (rule.name === EXCLUSION_RATE_LIMIT) {
      return { removedCount: ratelimitRemoved, total: userVisibleTotal + ratelimitRemoved, failed: userVisibleFailed + ratelimitRemoved };
    }
    if (rule.name === EXCLUSION_RETRY) {
      return { removedCount: retryRemoved, total: userVisibleTotal + retryRemoved, failed: userVisibleFailed + retryFailedRemoved };
    }
    return { removedCount: 0, total: userVisibleTotal, failed: userVisibleFailed };
  };

  const badMinutes = totalEval.buckets.filter((bucket, i) =>
    isBadTimeslice(bucket.delta, failedEval.buckets[i]?.delta ?? 0, params.service.objective)
  ).length;

  const common = buildCommonReport(
    { userVisibleTotal, userVisibleFailed, internalTotal, internalErrorCount },
    params.service,
    params.config
  );

  return {
    ...common,
    retryAmplificationFactor:
      internalTotal - retryRemoved > 0 ? round(internalTotal / (internalTotal - retryRemoved), 3) : 1,
    exclusionsApplied: params.config.exclusions
      .filter((e) => e.enabled)
      .map((rule) => toExclusionImpact(rule, removedFor(rule))),
    lowTrafficGuardTriggered: noDataAlert || userVisibleTotal < params.config.lowTrafficMinRequests,
    noDataAlert,
    scrapeGapsDetected: totalEval.scrapeGapsDetected + failedEval.scrapeGapsDetected,
    occurrencesVsTimeslices: {
      occurrencesErrorRate: common.userVisibleErrorRate,
      timeslicesBadMinutes: badMinutes,
      timeslicesTotalMinutes: Math.max(1, totalEval.buckets.length),
    },
    sourcePath: 'metrics',
    resetsDetected: totalEval.resetsDetected + failedEval.resetsDetected,
  };
}
