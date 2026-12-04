# ADR-005: Dual Telemetry Paths and Fail-Safe Degraded Mode

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
SLI and burn-rate calculations must work identically from raw `request_observations` and from aggregated `metric_series`, and must handle OpenTelemetry Collector or LLM outages without double-counting or crashing (`R7`, `R13`, `14C`).

## Decision
- `sli-calculator.ts` exposes both `computeSliFromRequests` and `computeSliFromMetrics` using the same `SloSystemConfig` and `evaluateBurnRateTiers`.
- `LiveOtelTelemetryAdapter` and `LlmReasoningAdapter` each wrap outbound calls in a Circuit Breaker (`timeoutMs`, `circuitBreakerThreshold`, `circuitBreakerResetMs`) that fails over to `FixtureTelemetryAdapter` / `RulesReasoningAdapter` and marks `SelfTelemetryService` in labelled degraded mode.
- Remediation execution is fail-closed if `AuditStore.isHealthy()` returns false (`503 STORE_UNAVAILABLE`).

## Consequences
- Telemetry or LLM outages surface a clear read-only/degraded indicator in the UI while preserving all observations and history.
