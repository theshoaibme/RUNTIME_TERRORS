#![allow(clippy::missing_safety_doc)]

/// Output metrics computed by the native Rust SLO engine.
#[repr(C)]
pub struct SliMetricsOut {
    pub user_visible_sli: f64,
    pub user_visible_error_rate: f64,
    pub internal_error_rate: f64,
    pub retry_amplification_factor: f64,
    pub single_window_burn_rate_5m: f64,
    pub error_budget_consumed_percent: f64,
    pub error_budget_remaining_percent: f64,
}

#[inline]
fn round_to(val: f64, decimals: i32) -> f64 {
    let factor = 10_f64.powi(decimals);
    (val * factor).round() / factor
}

/// Computes SLI, error rates, retry amplification, burn rate, and error budget consumption.
/// Returns 0 on success, -1 if `out` is null.
#[no_mangle]
pub unsafe extern "C" fn compute_sli_metrics(
    total_raw: u32,
    raw_failed: u32,
    canary_total: u32,
    canary_failed: u32,
    rate_limited: u32,
    retries: u32,
    objective: f64,
    out: *mut SliMetricsOut,
) -> i32 {
    if out.is_null() {
        return -1;
    }

    let raw_total_f = f64::from(total_raw.max(1));
    let raw_failed_f = f64::from(raw_failed.min(total_raw));
    let canary_total_f = f64::from(canary_total);
    let canary_failed_f = f64::from(canary_failed.min(canary_total));
    let rate_limited_f = f64::from(rate_limited);
    let retries_f = f64::from(retries);

    let effective_total = (raw_total_f - canary_total_f - rate_limited_f - retries_f).max(1.0);
    let effective_failed = (raw_failed_f - canary_failed_f - rate_limited_f - retries_f).max(0.0);

    let user_visible_error_rate = (effective_failed / effective_total).clamp(0.0, 1.0);
    let user_visible_sli = (1.0 - user_visible_error_rate).clamp(0.0, 1.0);
    let internal_error_rate = (raw_failed_f / raw_total_f).clamp(0.0, 1.0);
    let non_retry_total = (raw_total_f - retries_f).max(1.0);
    let retry_amplification_factor = raw_total_f / non_retry_total;

    let error_budget_fraction = (1.0 - objective).max(1e-6);
    let single_window_burn_rate_5m = user_visible_error_rate / error_budget_fraction;
    // Scale 5-minute window burn rate against 30-day (43,200-minute) error budget
    let error_budget_consumed_percent = (single_window_burn_rate_5m * (5.0 / 43_200.0) * 100.0).clamp(0.0, 100.0);
    let error_budget_remaining_percent = (100.0 - error_budget_consumed_percent).clamp(0.0, 100.0);

    let target = &mut *out;
    target.user_visible_sli = round_to(user_visible_sli, 6);
    target.user_visible_error_rate = round_to(user_visible_error_rate, 6);
    target.internal_error_rate = round_to(internal_error_rate, 6);
    target.retry_amplification_factor = round_to(retry_amplification_factor, 4);
    target.single_window_burn_rate_5m = round_to(single_window_burn_rate_5m, 4);
    target.error_budget_consumed_percent = round_to(error_budget_consumed_percent, 2);
    target.error_budget_remaining_percent = round_to(error_budget_remaining_percent, 2);

    0
}

/// Aggregates a packed bitmask array of request flags in a single pass and computes SLI metrics.
/// Flag bits: bit 0 (1) = failed, bit 1 (2) = canary, bit 2 (4) = ratelimit/429, bit 3 (8) = retry.
/// `counts_out` must point to a buffer of at least 6 u32s:
/// [total, failed, canary, canary_failed, ratelimit, retry].
#[no_mangle]
pub unsafe extern "C" fn aggregate_requests_sli(
    flags: *const u8,
    len: u32,
    objective: f64,
    counts_out: *mut u32,
    metrics_out: *mut SliMetricsOut,
) -> i32 {
    if flags.is_null() || counts_out.is_null() || metrics_out.is_null() {
        return -1;
    }
    let slice = core::slice::from_raw_parts(flags, len as usize);
    let mut raw_failed: u32 = 0;
    let mut canary: u32 = 0;
    let mut canary_failed: u32 = 0;
    let mut ratelimit: u32 = 0;
    let mut retry: u32 = 0;

    for &f in slice {
        let is_fail = (f & 1) != 0;
        let is_canary = (f & 2) != 0;
        if is_fail {
            raw_failed += 1;
        }
        if is_canary {
            canary += 1;
            if is_fail {
                canary_failed += 1;
            }
        }
        if (f & 4) != 0 {
            ratelimit += 1;
        }
        if (f & 8) != 0 {
            retry += 1;
        }
    }

    let counts = core::slice::from_raw_parts_mut(counts_out, 6);
    counts[0] = len;
    counts[1] = raw_failed;
    counts[2] = canary;
    counts[3] = canary_failed;
    counts[4] = ratelimit;
    counts[5] = retry;

    compute_sli_metrics(len, raw_failed, canary, canary_failed, ratelimit, retry, objective, metrics_out)
}

#[repr(C)]
pub struct CounterSeriesEvalOut {
    pub total_delta: f64,
    pub resets_detected: u32,
    pub scrape_gaps_detected: u32,
}

/// Evaluates a monotonic counter series with rollover/reset detection (`delta < 0` => counter reset)
/// and scrape-gap detection (`dt > 65_000 ms`) within `window_minutes`.
#[no_mangle]
pub unsafe extern "C" fn eval_counter_series(
    timestamps_ms: *const f64,
    values: *const f64,
    len: u32,
    window_minutes: u32,
    out: *mut CounterSeriesEvalOut,
) -> i32 {
    if out.is_null() {
        return -1;
    }
    let target = &mut *out;
    if len == 0 || timestamps_ms.is_null() || values.is_null() {
        target.total_delta = 0.0;
        target.resets_detected = 0;
        target.scrape_gaps_detected = 0;
        return 0;
    }

    let ts = core::slice::from_raw_parts(timestamps_ms, len as usize);
    let vals = core::slice::from_raw_parts(values, len as usize);

    let last_ts = ts[ts.len() - 1];
    let cutoff = last_ts - f64::from(window_minutes) * 60_000.0;

    let mut total_delta: f64 = 0.0;
    let mut resets: u32 = 0;
    let mut scrape_gaps: u32 = 0;
    let mut has_prev = false;
    let mut prev_ts: f64 = 0.0;
    let mut prev_val: f64 = 0.0;

    for i in 0..ts.len() {
        let t = ts[i];
        if t < cutoff {
            continue;
        }
        let v = vals[i];
        if !has_prev {
            has_prev = true;
        } else {
            let dt = t - prev_ts;
            if dt > 60_000.0 {
                scrape_gaps += 1;
            }
            let dv = v - prev_val;
            if dv < 0.0 {
                resets += 1;
                total_delta += v.max(0.0);
            } else {
                total_delta += dv;
            }
        }
        prev_ts = t;
        prev_val = v;
    }

    target.total_delta = total_delta;
    target.resets_detected = resets;
    target.scrape_gaps_detected = scrape_gaps;
    0
}

#[no_mangle]
pub extern "C" fn rust_engine_probe() -> u32 {
    1
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rust_engine_probe_returns_one() {
        assert_eq!(rust_engine_probe(), 1);
    }

    #[test]
    fn computes_expected_sli_with_exclusions() {
        let mut out = SliMetricsOut {
            user_visible_sli: 0.0,
            user_visible_error_rate: 0.0,
            internal_error_rate: 0.0,
            retry_amplification_factor: 1.0,
            single_window_burn_rate_5m: 0.0,
            error_budget_consumed_percent: 0.0,
            error_budget_remaining_percent: 100.0,
        };
        let rc = unsafe { compute_sli_metrics(1000, 50, 100, 20, 10, 10, 0.999, &mut out) };
        assert_eq!(rc, 0);
        assert!(out.user_visible_sli > 0.98);
        assert_eq!(out.internal_error_rate, 0.05);
        assert!(out.single_window_burn_rate_5m > 1.0);
    }
}
