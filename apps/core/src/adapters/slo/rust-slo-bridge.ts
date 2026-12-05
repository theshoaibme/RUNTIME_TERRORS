import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { dlopen, FFIType, ptr, suffix } from 'bun:ffi';

export interface RustSliInput {
  totalRaw: number;
  rawFailed: number;
  canaryTotal: number;
  canaryFailed: number;
  rateLimited: number;
  retries: number;
  objective: number;
}

export interface RustSliMetrics {
  userVisibleSli: number;
  userVisibleErrorRate: number;
  internalErrorRate: number;
  retryAmplificationFactor: number;
  singleWindowBurnRate5m: number;
  errorBudgetConsumedPercent: number;
  errorBudgetRemainingPercent: number;
  engine: 'rust-ffi' | 'ts-fallback';
}

type NativeLib = {
  symbols: {
    compute_sli_metrics: (
      totalRaw: number,
      rawFailed: number,
      canaryTotal: number,
      canaryFailed: number,
      rateLimited: number,
      retries: number,
      objective: number,
      outPtr: ReturnType<typeof ptr>
    ) => number;
    aggregate_requests_sli: (
      flagsPtr: ReturnType<typeof ptr>,
      len: number,
      objective: number,
      countsOutPtr: ReturnType<typeof ptr>,
      metricsOutPtr: ReturnType<typeof ptr>
    ) => number;
    eval_counter_series: (
      tsPtr: ReturnType<typeof ptr>,
      valsPtr: ReturnType<typeof ptr>,
      len: number,
      windowMinutes: number,
      outPtr: ReturnType<typeof ptr>
    ) => number;
    rust_engine_probe: () => number;
  };
};

let cachedLib: NativeLib | null | undefined;

function findLibraryPath(): string | null {
  const libName = `libslo_engine.${suffix}`;
  const candidates = [
    resolve(process.cwd(), 'crates/slo-engine/target/release', libName),
    resolve(process.cwd(), '../../crates/slo-engine/target/release', libName),
    resolve(import.meta.dir, '../../../../crates/slo-engine/target/release', libName),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function getNativeLib(): NativeLib | null {
  if (cachedLib !== undefined) return cachedLib;
  const path = findLibraryPath();
  if (!path) {
    cachedLib = null;
    return null;
  }
  try {
    cachedLib = dlopen(path, {
      compute_sli_metrics: {
        args: [
          FFIType.u32,
          FFIType.u32,
          FFIType.u32,
          FFIType.u32,
          FFIType.u32,
          FFIType.u32,
          FFIType.f64,
          FFIType.ptr,
        ],
        returns: FFIType.i32,
      },
      aggregate_requests_sli: {
        args: [FFIType.ptr, FFIType.u32, FFIType.f64, FFIType.ptr, FFIType.ptr],
        returns: FFIType.i32,
      },
      eval_counter_series: {
        args: [FFIType.ptr, FFIType.ptr, FFIType.u32, FFIType.u32, FFIType.ptr],
        returns: FFIType.i32,
      },
      rust_engine_probe: {
        args: [],
        returns: FFIType.u32,
      },
    }) as unknown as NativeLib;
  } catch {
    cachedLib = null;
  }
  return cachedLib;
}

export function isRustEngineLoaded(): boolean {
  return getNativeLib() !== null;
}

export function probeRustEngineUs(): { loaded: boolean; probeUs: number } {
  const lib = getNativeLib();
  if (!lib) {
    return { loaded: false, probeUs: 0 };
  }
  const start = performance.now();
  const ok = lib.symbols.rust_engine_probe();
  const elapsedUs = Math.max(0.1, Number(((performance.now() - start) * 1000).toFixed(2)));
  return { loaded: ok === 1, probeUs: elapsedUs };
}

function roundTo(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function computeSliMetricsNative(input: RustSliInput): RustSliMetrics {
  const lib = getNativeLib();
  if (lib) {
    const outBuffer = new Float64Array(7);
    const rc = lib.symbols.compute_sli_metrics(
      Math.max(0, Math.round(input.totalRaw)) >>> 0,
      Math.max(0, Math.round(input.rawFailed)) >>> 0,
      Math.max(0, Math.round(input.canaryTotal)) >>> 0,
      Math.max(0, Math.round(input.canaryFailed)) >>> 0,
      Math.max(0, Math.round(input.rateLimited)) >>> 0,
      Math.max(0, Math.round(input.retries)) >>> 0,
      input.objective,
      ptr(outBuffer)
    );
    if (rc === 0) {
      return {
        userVisibleSli: outBuffer[0] ?? 1,
        userVisibleErrorRate: outBuffer[1] ?? 0,
        internalErrorRate: outBuffer[2] ?? 0,
        retryAmplificationFactor: outBuffer[3] ?? 1,
        singleWindowBurnRate5m: outBuffer[4] ?? 0,
        errorBudgetConsumedPercent: outBuffer[5] ?? 0,
        errorBudgetRemainingPercent: outBuffer[6] ?? 100,
        engine: 'rust-ffi',
      };
    }
  }

  const rawTotal = Math.max(1, input.totalRaw);
  const rawFailed = Math.min(rawTotal, Math.max(0, input.rawFailed));
  const canaryFailed = Math.min(input.canaryTotal, Math.max(0, input.canaryFailed));
  const effectiveTotal = Math.max(1, rawTotal - input.canaryTotal - input.rateLimited - input.retries);
  const effectiveFailed = Math.max(0, rawFailed - canaryFailed - input.rateLimited - input.retries);
  const userVisibleErrorRate = Math.min(1, Math.max(0, effectiveFailed / effectiveTotal));
  const userVisibleSli = Math.min(1, Math.max(0, 1 - userVisibleErrorRate));
  const internalErrorRate = Math.min(1, Math.max(0, rawFailed / rawTotal));
  const nonRetryTotal = Math.max(1, rawTotal - input.retries);
  const retryAmplificationFactor = rawTotal / nonRetryTotal;
  const errorBudgetFraction = Math.max(1e-6, 1 - input.objective);
  const singleWindowBurnRate5m = userVisibleErrorRate / errorBudgetFraction;
  const errorBudgetConsumedPercent = Math.min(100, Math.max(0, singleWindowBurnRate5m * (5 / 43_200) * 100));
  const errorBudgetRemainingPercent = Math.min(100, Math.max(0, 100 - errorBudgetConsumedPercent));

  return {
    userVisibleSli: roundTo(userVisibleSli, 6),
    userVisibleErrorRate: roundTo(userVisibleErrorRate, 6),
    internalErrorRate: roundTo(internalErrorRate, 6),
    retryAmplificationFactor: roundTo(retryAmplificationFactor, 4),
    singleWindowBurnRate5m: roundTo(singleWindowBurnRate5m, 4),
    errorBudgetConsumedPercent: roundTo(errorBudgetConsumedPercent, 2),
    errorBudgetRemainingPercent: roundTo(errorBudgetRemainingPercent, 2),
    engine: 'ts-fallback',
  };
}

export function aggregateRequestsNative(
  flags: Uint8Array,
  objective: number
): RustSliMetrics & { counts: [number, number, number, number, number, number] } {
  const lib = getNativeLib();
  if (lib && flags.length > 0) {
    const countsBuffer = new Uint32Array(6);
    const outBuffer = new Float64Array(7);
    const rc = lib.symbols.aggregate_requests_sli(
      ptr(flags),
      flags.length >>> 0,
      objective,
      ptr(countsBuffer),
      ptr(outBuffer)
    );
    if (rc === 0) {
      return {
        counts: [
          countsBuffer[0] ?? 0,
          countsBuffer[1] ?? 0,
          countsBuffer[2] ?? 0,
          countsBuffer[3] ?? 0,
          countsBuffer[4] ?? 0,
          countsBuffer[5] ?? 0,
        ],
        userVisibleSli: outBuffer[0] ?? 1,
        userVisibleErrorRate: outBuffer[1] ?? 0,
        internalErrorRate: outBuffer[2] ?? 0,
        retryAmplificationFactor: outBuffer[3] ?? 1,
        singleWindowBurnRate5m: outBuffer[4] ?? 0,
        errorBudgetConsumedPercent: outBuffer[5] ?? 0,
        errorBudgetRemainingPercent: outBuffer[6] ?? 100,
        engine: 'rust-ffi',
      };
    }
  }

  let rawFailed = 0;
  let canary = 0;
  let canaryFailed = 0;
  let ratelimit = 0;
  let retry = 0;
  for (let i = 0; i < flags.length; i++) {
    const f = flags[i]!;
    const isFail = (f & 1) !== 0;
    const isCanary = (f & 2) !== 0;
    if (isFail) rawFailed++;
    if (isCanary) {
      canary++;
      if (isFail) canaryFailed++;
    }
    if ((f & 4) !== 0) ratelimit++;
    if ((f & 8) !== 0) retry++;
  }
  const res = computeSliMetricsNative({
    totalRaw: flags.length,
    rawFailed,
    canaryTotal: canary,
    canaryFailed,
    rateLimited: ratelimit,
    retries: retry,
    objective,
  });
  return {
    ...res,
    counts: [flags.length, rawFailed, canary, canaryFailed, ratelimit, retry],
  };
}

export function evalCounterSeriesNative(
  timestampsMs: Float64Array,
  values: Float64Array,
  windowMinutes: number
): { totalDelta: number; resetsDetected: number; scrapeGapsDetected: number; engine: 'rust-ffi' | 'ts-fallback' } {
  const len = Math.min(timestampsMs.length, values.length);
  if (len === 0) {
    return { totalDelta: 0, resetsDetected: 0, scrapeGapsDetected: 0, engine: 'ts-fallback' };
  }
  const lib = getNativeLib();
  if (lib) {
    const counterEvalBuffer = new ArrayBuffer(16);
    const counterEvalF64 = new Float64Array(counterEvalBuffer);
    const counterEvalU32 = new Uint32Array(counterEvalBuffer);
    const rc = lib.symbols.eval_counter_series(
      ptr(timestampsMs),
      ptr(values),
      len >>> 0,
      Math.max(1, Math.round(windowMinutes)) >>> 0,
      ptr(counterEvalBuffer)
    );
    if (rc === 0) {
      return {
        totalDelta: counterEvalF64[0] ?? 0,
        resetsDetected: counterEvalU32[2] ?? 0,
        scrapeGapsDetected: counterEvalU32[3] ?? 0,
        engine: 'rust-ffi',
      };
    }
  }

  const lastTs = timestampsMs[len - 1]!;
  const cutoff = lastTs - windowMinutes * 60_000;
  let totalDelta = 0;
  let resetsDetected = 0;
  let scrapeGapsDetected = 0;
  let hasPrev = false;
  let prevTs = 0;
  let prevVal = 0;
  for (let i = 0; i < len; i++) {
    const t = timestampsMs[i]!;
    if (t < cutoff) continue;
    const v = values[i]!;
    if (!hasPrev) {
      hasPrev = true;
    } else {
      if (t - prevTs > 60_000) scrapeGapsDetected++;
      const dv = v - prevVal;
      if (dv < 0) {
        resetsDetected++;
        totalDelta += Math.max(0, v);
      } else {
        totalDelta += dv;
      }
    }
    prevTs = t;
    prevVal = v;
  }
  return { totalDelta, resetsDetected, scrapeGapsDetected, engine: 'ts-fallback' };
}
