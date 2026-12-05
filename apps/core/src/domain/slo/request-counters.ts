import type { RequestObservation } from '../types/telemetry';
import { isMeshRateLimited, isSuccessOutcome } from './outcome';
import type { CounterPoint } from './sli-calculator';

interface MinuteCounts {
  total: number;
  failed: number;
  canary: number;
  canaryFailed: number;
  ratelimit: number;
  retry: number;
  retryFailed: number;
}

const SCRAPE_INTERVAL_MS = 60_000;

const COUNTER_KEYS: Array<keyof MinuteCounts> = [
  'total',
  'failed',
  'canary',
  'canaryFailed',
  'ratelimit',
  'retry',
  'retryFailed',
];

export interface RequestCounterSeries {
  totalPoints: CounterPoint[];
  failedPoints: CounterPoint[];
  canaryPoints: CounterPoint[];
  canaryFailedPoints: CounterPoint[];
  ratelimitPoints: CounterPoint[];
  retryPoints: CounterPoint[];
  retryFailedPoints: CounterPoint[];
  /** Final cumulative value of every counter. */
  cumulative: MinuteCounts;
}

function emptyCounts(): MinuteCounts {
  return { total: 0, failed: 0, canary: 0, canaryFailed: 0, ratelimit: 0, retry: 0, retryFailed: 0 };
}

function minuteKey(timestamp: string): string {
  return `${timestamp.slice(0, 16)}:00Z`;
}

/** Folds request observations into cumulative 1-minute counters, as a scraper would see them (R8). */
export function buildRequestCounterSeries(requests: RequestObservation[]): RequestCounterSeries {
  const perMinute = new Map<string, MinuteCounts>();
  for (const r of requests) {
    const key = minuteKey(r.timestamp);
    const bucket = perMinute.get(key) ?? emptyCounts();
    const failed = !isSuccessOutcome(r.outcome);
    bucket.total++;
    if (failed) bucket.failed++;
    if (r.is_canary) {
      bucket.canary++;
      if (failed) bucket.canaryFailed++;
    }
    if (isMeshRateLimited(r)) bucket.ratelimit++;
    if (r.attempt_number > 1) {
      bucket.retry++;
      if (failed) bucket.retryFailed++;
    }
    perMinute.set(key, bucket);
  }

  const cumulative = emptyCounts();
  const series: Record<keyof MinuteCounts, CounterPoint[]> = {
    total: [],
    failed: [],
    canary: [],
    canaryFailed: [],
    ratelimit: [],
    retry: [],
    retryFailed: [],
  };
  const minutes = Array.from(perMinute.keys()).sort();
  // Counters start at zero one scrape before the first observed minute; without this
  // baseline the first minute's increase would be lost to the delta computation.
  if (minutes.length > 0) {
    const baseline = new Date(new Date(minutes[0]).getTime() - SCRAPE_INTERVAL_MS).toISOString();
    for (const key of COUNTER_KEYS) series[key].push({ timestamp: minuteKey(baseline), value: 0 });
  }
  for (const minute of minutes) {
    const bucket = perMinute.get(minute) ?? emptyCounts();
    for (const key of COUNTER_KEYS) {
      cumulative[key] += bucket[key];
      series[key].push({ timestamp: minute, value: cumulative[key] });
    }
  }

  return {
    totalPoints: series.total,
    failedPoints: series.failed,
    canaryPoints: series.canary,
    canaryFailedPoints: series.canaryFailed,
    ratelimitPoints: series.ratelimit,
    retryPoints: series.retry,
    retryFailedPoints: series.retryFailed,
    cumulative,
  };
}
