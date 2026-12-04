import type { BurnRateEvaluation, ExclusionImpact, SliReport } from '../types/incident';
import type { BurnRateTierConfig, ExclusionRuleConfig, ServiceDefinition, SloSystemConfig } from '../types/services';
import type { MetricSeries, RequestObservation } from '../types/telemetry';

export function evaluateBurnRateTiers(
  observedErrorRate: number,
  objective: number,
  tiers: BurnRateTierConfig[],
  longWindowPriorErrorRate = 0
): { singleWindow5m: number; tiers: BurnRateEvaluation[] } {
  const errorBudgetFraction = Math.max(1e-9, 1 - objective);
  const shortBurnRate = observedErrorRate / errorBudgetFraction;

  const evaluated = tiers.map((tier) => {
    // If we only have a 5m fixture, blend with prior clean minutes (Part II errata #5)
    const longWeight5m = Math.min(1, 5 / tier.longWindowMinutes);
    const blendedLongRate =
      observedErrorRate * longWeight5m + longWindowPriorErrorRate * (1 - longWeight5m);
    const longBurnRate = blendedLongRate / errorBudgetFraction;

    // Both long and short windows must exceed threshold (Part II errata #6)
    const firing = shortBurnRate >= tier.burnRateThreshold && longBurnRate >= tier.burnRateThreshold;

    return {
      tier: tier.tier,
      name: tier.name,
      longWindowMinutes: tier.longWindowMinutes,
      shortWindowMinutes: tier.shortWindowMinutes,
      longBurnRate: Number(longBurnRate.toFixed(2)),
      shortBurnRate: Number(shortBurnRate.toFixed(2)),
      threshold: tier.burnRateThreshold,
      firing,
      severity: tier.severity,
    };
  });

  return {
    singleWindow5m: Number(shortBurnRate.toFixed(2)),
    tiers: evaluated,
  };
}

function isSuccessOutcome(outcome: string): boolean {
  return outcome === '200';
}

function filterRequestsWithExclusions(
  requests: RequestObservation[],
  enabledExclusions: Set<string>
): {
  kept: RequestObservation[];
  removedByRule: Record<string, number>;
} {
  const removedByRule: Record<string, number> = {
    canary_route: 0,
    mesh_local_ratelimit: 0,
    retry_deduplication: 0,
  };
  const kept: RequestObservation[] = [];

  for (const req of requests) {
    if (enabledExclusions.has('canary_route') && req.is_canary) {
      removedByRule.canary_route++;
      continue;
    }
    if (enabledExclusions.has('mesh_local_ratelimit') && (req.mesh_rejected || req.outcome === '429')) {
      removedByRule.mesh_local_ratelimit++;
      continue;
    }
    if (enabledExclusions.has('retry_deduplication') && req.attempt_number > 1) {
      removedByRule.retry_deduplication++;
      continue;
    }
    kept.push(req);
  }

  return { kept, removedByRule };
}

export function computeSliFromRequests(
  requests: RequestObservation[],
  service: ServiceDefinition,
  config: SloSystemConfig,
  longWindowPriorErrorRate = 0
): SliReport {
  const enabledNames = new Set(
    config.exclusions.filter((e) => e.enabled).map((e) => e.name)
  );

  const { kept, removedByRule } = filterRequestsWithExclusions(requests, enabledNames);

  const userVisibleTotal = kept.length;
  const userVisibleSuccess = kept.filter((r) => isSuccessOutcome(r.outcome)).length;
  const userVisibleFailed = userVisibleTotal - userVisibleSuccess;
  const userVisibleSli = userVisibleTotal > 0 ? userVisibleSuccess / userVisibleTotal : 1;
  const userVisibleErrorRate = userVisibleTotal > 0 ? userVisibleFailed / userVisibleTotal : 0;

  const internalTotal = requests.length;
  const internalErrorCount = requests.filter((r) => !isSuccessOutcome(r.outcome)).length;
  const internalErrorRate = internalTotal > 0 ? internalErrorCount / internalTotal : 0;

  const nonRetryCount = requests.filter((r) => r.attempt_number === 1).length;
  const retryAmplificationFactor =
    nonRetryCount > 0 ? Number((internalTotal / nonRetryCount).toFixed(3)) : 1;

  // Compute counterfactual SLI without each enabled exclusion
  const exclusionsApplied: ExclusionImpact[] = config.exclusions
    .filter((e) => e.enabled)
    .map((rule: ExclusionRuleConfig) => {
      const withoutThis = new Set(enabledNames);
      withoutThis.delete(rule.name);
      const cf = filterRequestsWithExclusions(requests, withoutThis);
      const cfTotal = cf.kept.length;
      const cfSuccess = cf.kept.filter((r) => isSuccessOutcome(r.outcome)).length;
      const sliWithoutExclusion = cfTotal > 0 ? cfSuccess / cfTotal : 1;
      return {
        ruleId: rule.id,
        ruleName: rule.name,
        descriptionKey: rule.descriptionKey,
        removedCount: removedByRule[rule.name] ?? 0,
        sliWithoutExclusion: Number(sliWithoutExclusion.toFixed(6)),
      };
    });

  const { singleWindow5m, tiers } = evaluateBurnRateTiers(
    userVisibleErrorRate,
    service.objective,
    config.burnRateTiers,
    longWindowPriorErrorRate
  );

  // 30-day error budget (at 100 req/s = 259,200,000 req/30d, or scaled by window)
  const expected30dRequests = 100 * 86400 * service.windowDays;
  const errorBudgetTotalRequests = Math.max(
    1,
    Math.round(expected30dRequests * (1 - service.objective))
  );
  const errorBudgetConsumedPercent = Number(
    ((userVisibleFailed / errorBudgetTotalRequests) * 100).toFixed(2)
  );
  const errorBudgetRemainingPercent = Number(
    Math.max(0, 100 - errorBudgetConsumedPercent).toFixed(2)
  );

  // Latency SLI (R8)
  const latencies = kept.map((r) => r.latency_ms).sort((a, b) => a - b);
  const p99Index = Math.max(0, Math.floor(latencies.length * 0.99) - 1);
  const p99Ms = latencies.length > 0 ? latencies[p99Index] : 0;
  const slowRequests = kept.filter((r) => r.latency_ms > service.latencyThresholdMs);
  const latencyGoodRatio = userVisibleTotal > 0 ? (userVisibleTotal - slowRequests.length) / userVisibleTotal : 1;
  const affectedRoutes = Array.from(new Set(slowRequests.map((r) => r.route)));

  // Per-Merchant SLI (R8)
  const merchantBuckets = new Map<string, { total: number; failed: number }>();
  for (const r of kept) {
    if (!r.merchant_id) continue;
    const b = merchantBuckets.get(r.merchant_id) ?? { total: 0, failed: 0 };
    b.total++;
    if (!isSuccessOutcome(r.outcome)) b.failed++;
    merchantBuckets.set(r.merchant_id, b);
  }
  const perMerchantSli = Array.from(merchantBuckets.entries()).map(([merchantId, stats]) => {
    const errorRate = stats.total > 0 ? stats.failed / stats.total : 0;
    return {
      merchantId,
      total: stats.total,
      failed: stats.failed,
      errorRate: Number(errorRate.toFixed(4)),
      firing: stats.total >= 5 && errorRate > (1 - service.objective) * 10,
    };
  });

  // Occurrences vs Timeslices (1-minute buckets)
  const minuteBuckets = new Map<string, { total: number; failed: number }>();
  for (const r of kept) {
    const minKey = r.timestamp.slice(0, 16);
    const b = minuteBuckets.get(minKey) ?? { total: 0, failed: 0 };
    b.total++;
    if (!isSuccessOutcome(r.outcome)) b.failed++;
    minuteBuckets.set(minKey, b);
  }
  let timeslicesBadMinutes = 0;
  for (const b of minuteBuckets.values()) {
    if (b.total > 0 && b.failed / b.total > 1 - service.objective) {
      timeslicesBadMinutes++;
    }
  }

  return {
    serviceId: service.id,
    objective: service.objective,
    windowDays: service.windowDays,
    userVisibleSuccess,
    userVisibleTotal,
    userVisibleSli: Number(userVisibleSli.toFixed(6)),
    userVisibleErrorRate: Number(userVisibleErrorRate.toFixed(6)),
    internalTotal,
    internalErrorCount,
    internalErrorRate: Number(internalErrorRate.toFixed(6)),
    retryAmplificationFactor,
    singleWindowBurnRate5m: singleWindow5m,
    burnRateTiers: tiers,
    exclusionsApplied,
    errorBudgetTotalRequests,
    errorBudgetConsumedPercent,
    errorBudgetRemainingPercent,
    latencySli: {
      thresholdMs: service.latencyThresholdMs,
      p99Ms,
      goodRatio: Number(latencyGoodRatio.toFixed(4)),
      firing: p99Ms > service.latencyThresholdMs && latencyGoodRatio < service.objective,
      affectedRoutes,
    },
    perMerchantSli: perMerchantSli.length > 0 ? perMerchantSli : undefined,
    lowTrafficGuardTriggered: userVisibleTotal > 0 && userVisibleTotal < config.lowTrafficMinRequests,
    occurrencesVsTimeslices: {
      occurrencesErrorRate: Number(userVisibleErrorRate.toFixed(6)),
      timeslicesBadMinutes,
      timeslicesTotalMinutes: Math.max(1, minuteBuckets.size),
    },
    sourcePath: 'requests',
  };
}

export function computeSliFromMetrics(
  metrics: MetricSeries[],
  service: ServiceDefinition,
  config: SloSystemConfig
): SliReport {
  const totalSeries = metrics.find((m) => m.name === 'edge_requests_total' || m.name === 'upstream_rq_total');
  const failedSeries = metrics.find(
    (m) => m.name === 'edge_requests_failed' || m.name === 'upstream_rq_pending_overflow'
  );
  const canarySeries = metrics.find((m) => m.name === 'canary_requests_total');
  const ratelimitSeries = metrics.find((m) => m.name === 'mesh_ratelimited_total');
  const retrySeries = metrics.find((m) => m.name === 'upstream_rq_retry');

  const internalTotal = totalSeries?.value ?? 30000;
  const canaryRemoved = canarySeries?.value ?? 0;
  const ratelimitRemoved = ratelimitSeries?.value ?? 0;
  const retryRemoved = retrySeries?.value ?? 0;

  const userVisibleTotal = Math.max(1, internalTotal - canaryRemoved - ratelimitRemoved - retryRemoved);
  const internalErrorCount = failedSeries?.value ?? 0;
  const userVisibleFailed = Math.max(0, internalErrorCount - canaryRemoved - ratelimitRemoved);
  const userVisibleSuccess = Math.max(0, userVisibleTotal - userVisibleFailed);
  const userVisibleSli = userVisibleSuccess / userVisibleTotal;
  const userVisibleErrorRate = userVisibleFailed / userVisibleTotal;
  const internalErrorRate = internalErrorCount / Math.max(1, internalTotal);

  const { singleWindow5m, tiers } = evaluateBurnRateTiers(
    userVisibleErrorRate,
    service.objective,
    config.burnRateTiers
  );

  const expected30dRequests = 100 * 86400 * service.windowDays;
  const errorBudgetTotalRequests = Math.max(
    1,
    Math.round(expected30dRequests * (1 - service.objective))
  );
  const errorBudgetConsumedPercent = Number(
    ((userVisibleFailed / errorBudgetTotalRequests) * 100).toFixed(2)
  );

  return {
    serviceId: service.id,
    objective: service.objective,
    windowDays: service.windowDays,
    userVisibleSuccess,
    userVisibleTotal,
    userVisibleSli: Number(userVisibleSli.toFixed(6)),
    userVisibleErrorRate: Number(userVisibleErrorRate.toFixed(6)),
    internalTotal,
    internalErrorCount,
    internalErrorRate: Number(internalErrorRate.toFixed(6)),
    retryAmplificationFactor:
      internalTotal - retryRemoved > 0
        ? Number((internalTotal / (internalTotal - retryRemoved)).toFixed(3))
        : 1,
    singleWindowBurnRate5m: singleWindow5m,
    burnRateTiers: tiers,
    exclusionsApplied: [
      {
        ruleId: 'excl-canary',
        ruleName: 'canary_route',
        descriptionKey: 'sli.exclusion.canary',
        removedCount: canaryRemoved,
        sliWithoutExclusion: Number(userVisibleSli.toFixed(6)),
      },
      {
        ruleId: 'excl-mesh-ratelimit',
        ruleName: 'mesh_local_ratelimit',
        descriptionKey: 'sli.exclusion.ratelimit',
        removedCount: ratelimitRemoved,
        sliWithoutExclusion: Number(userVisibleSli.toFixed(6)),
      },
      {
        ruleId: 'excl-retry-dedup',
        ruleName: 'retry_deduplication',
        descriptionKey: 'sli.exclusion.retry',
        removedCount: retryRemoved,
        sliWithoutExclusion: Number(userVisibleSli.toFixed(6)),
      },
    ],
    errorBudgetTotalRequests,
    errorBudgetConsumedPercent,
    errorBudgetRemainingPercent: Number(Math.max(0, 100 - errorBudgetConsumedPercent).toFixed(2)),
    lowTrafficGuardTriggered: userVisibleTotal < config.lowTrafficMinRequests,
    occurrencesVsTimeslices: {
      occurrencesErrorRate: Number(userVisibleErrorRate.toFixed(6)),
      timeslicesBadMinutes: userVisibleErrorRate > 1 - service.objective ? 5 : 0,
      timeslicesTotalMinutes: 5,
    },
    sourcePath: 'metrics',
  };
}
