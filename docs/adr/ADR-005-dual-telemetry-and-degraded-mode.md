# ADR-005: Dual Telemetry Paths and Fail-Safe Degraded Mode

- **Status:** Accepted
- **Date:** 2026-12-04 (revised 2026-12-05 for 14C path independence, fail-closed write-ahead and query budget)

## Context
SLI and burn-rate calculations must work identically from raw `request_observations` and from aggregated `metric_series`, and must handle OpenTelemetry Collector, Prometheus, state-store or LLM outages without double-counting or crashing (`R7`, `R13`, `14C`).

Section 14C asks for three things:
1. Independent telemetry paths with automatic failover. If both fail, analysis stops and the platform goes read-only.
2. Fail-closed remediation unless the state store and audit trail are reachable, plus a clearly labelled read-only degraded mode.
3. Bounded amplification of telemetry polling, with the request rate demonstrated.

## Decision

### Two independent metrics paths
- `sli-calculator.ts` exposes both `computeSliFromRequests` and `computeSliFromMetrics` using the same `SloSystemConfig` and `evaluateBurnRateTiers`.
- `TelemetryPathRouter` implements the `MetricsQuery`, `LogQuery` and `TraceQuery` ports. It tries metrics paths in the order given by `telemetry.metricsPathOrder` in `config/platform.config.json`:
  - `prometheus`: PromQL against Prometheus (`OTEL_PROMETHEUS_ENDPOINT`, default `:9090`).
  - `collector-exporter`: the OTel Collector's own Prometheus exporter (`OTEL_COLLECTOR_EXPORTER_ENDPOINT`, default `:8889`). This path does not go through the Prometheus server, so a Prometheus outage does not take it down.
- Each path, plus Loki and Tempo, has its own circuit breaker (`breakerThreshold`, `breakerResetMs`, `timeoutMs` from config). Every result carries `pathUsed`, `pathErrors` and `degraded`, and the incident records `telemetryPath` and `analysisDegraded`.
- When both live metrics paths fail:
  - **Strict live mode:** the router returns `allPathsFailed`. The Collect stage writes an `analysis_halted_degraded` history event and stops with `503 TELEMETRY_UNAVAILABLE`.
  - **Non-strict mode:** fixture replay is used only as a last resort, labelled `pathUsed: fixture-replay` and `telemetry.degraded.fixtureReplay`.
  - **Both modes:** the telemetry read-only cause is set.

### Fail-closed remediation
- `AuditStore.isWritable()` performs a real write probe. `RemediationGate` runs in front of every side effect:
  - API execute (validation step 4, after the idempotency check).
  - Self-rollback.
  - The agent's `open_revert_pr` tool.
  - The outbox worker.
- If the probe fails, the request gets `503 STORE_UNAVAILABLE` and the store read-only cause is set.
- **Write-ahead:** the idempotency key and an `action_executing` history event are persisted *before* the adapter runs. If recording the outcome fails after the side effect, the response is `503` with `incident.service.actionPersistFailed`. A retry with the same key is replayed and never applies the change twice.
- The worker re-checks the store before it executes a claimed item. If the store is unwritable, it releases the claim (`outbox_deferred_store_unavailable`) instead of executing.

### Labelled read-only mode
- `SelfTelemetryService` tracks read-only causes (`telemetry`, `store`) and degraded reasons. Each reason is stored as an i18n key with params and a `since` timestamp, and is translated for `en`/`bn` at the edge.
- An HTTP middleware returns `503 READ_ONLY_MODE` with `degradedReasons` for every write route: plans, approvals, actions, verification, closure, reopen, self-rollback, agent run/autonomy, emulate, worker tick and outbox retry. Reads stay available.
- Before refusing, the middleware re-probes only the active causes, so the mode clears on its own once the store or a metrics path recovers. Open breakers keep this probe from adding traffic.
- The mode is exposed in several places:
  - `/readyz`: `readOnly`, `writable`, `telemetryPaths`.
  - `/alerts`: `platform.readOnly`, `degradedReasons`, `telemetryPaths`, `telemetryBudget`.
  - `/metrics`: the `cha_bagan_read_only_mode` gauge.
  - The web shell banner, which lists every reason with its start time. The manual degraded toggle cannot clear a server-driven read-only state.

### Bounded polling amplification
- `QueryBudget` wraps the router with:
  - A TTL cache (`cacheTtlMs`, non-degraded results only).
  - In-flight coalescing of identical queries.
  - A per-analysis-cycle cap (`maxQueriesPerCycle`). Over-cap calls return stale or empty data labelled `pathUsed: budget-limited`.
- `IncidentService` brackets each Collect stage and agent loop with `TelemetryCycleTracker.beginCycle`/`endCycle`. Nested cycles count once.
- The rate is demonstrated in two places:
  - `/metrics` series: `cha_bagan_telemetry_outbound_queries_total{path}`, `cha_bagan_telemetry_queries_last_cycle`, `cha_bagan_telemetry_max_queries_per_cycle`, `cha_bagan_telemetry_queries_last_minute` and `cha_bagan_telemetry_cache_hits_total`.
  - The **Telemetry Query Budget** card on the Observability page.
- `LlmReasoningAdapter` keeps its own circuit breaker and falls back to `RulesReasoningAdapter`.

## Consequences
- Losing Prometheus alone does not stop analysis; the collector exporter takes over and the switch is visible per incident.
- Losing every live metrics path, or the state store, puts the platform into a labelled read-only mode instead of guessing or acting blind.
- A separately deployed worker process only enforces the store gate. Telemetry read-only state lives in the API process. This is safe because the worker only drains actions the API already accepted.
- Tests: `telemetry-failover.test.ts`, `fail-closed.test.ts`, `read-only-mode.test.ts`, `query-budget.test.ts`, `chaos.test.ts`.
