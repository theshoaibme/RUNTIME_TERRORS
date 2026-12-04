# Plan 01 — Domain Model, Core Decisions & SLO Engine (`R1`, `R8`)

**Specs Covered:** `docs/domain-and-requirements.md` (§§ 2–6, 17–18, App. B–D), `config/slo.config.json`.  
**Target Code:** `apps/core/src/domain/types/`, `apps/core/src/domain/slo/sli-calculator.ts`, `apps/core/src/domain/slo/burn-rate.ts`.

---

## 1. Kolapata Pay Domain Entities (Zero Hardcoding)

All services, routes, journeys, thresholds, and control-plane objects are loaded from `config/slo.config.json` and `config/platform.config.json` (never hardcoded in domain logic).

### 1.1 Services (8 Active of 22 Total)
| Service ID | Owner Team | Edge Path | Role in Scenarios |
| :--- | :--- | :--- | :--- |
| `gateway-edge` | `TEAM-PLATFORM` | Yes | Edge entry point; user-visible SLI measurement point |
| `payments-api` | `TEAM-PAYMENTS` | Yes | Customer-facing API; returns 503s when upstream fails |
| `ledger-service` | `TEAM-LEDGER` | Yes | Double-entry ledger behind `payments-api` |
| `kyc-service` | `TEAM-RISK` | Yes | Pre-authorization identity/KYC dependency |
| `fx-rates-service` | `TEAM-PLATFORM` | Yes | Live edge-path FX rates |
| `fx-rates-cache` | `TEAM-PLATFORM` | **No** | Near-identical sibling name; separate deployment & owner boundary |
| `settlement-service` | `TEAM-SETTLEMENT` | **No** | Batch settlement off the request path |
| `notification-service` | `TEAM-PLATFORM` | **No** | Best-effort SMS/push fan-out off the critical path |

### 1.2 Control-Plane Objects & Repositories
- **Objects:** `DestinationRule/ledger-service`, `DestinationRule/ledger-service-canary`, `DestinationRule/fx-rates-service`, `DestinationRule/fx-rates-cache`, `VirtualService/payments-to-ledger`, `Service/ledger-service`, `Deployment/payments-api` (6 replicas baseline), `Rollout/payments-api` (13.6% canary in Scenario B), `ConfigMap`, `FeatureFlag`.
- **Repositories:** `infra/mesh` (`DestinationRule`, `VirtualService`), `infra/services` (`Deployment`, `Service`), plus `GitOps sync controller` (Argo CD style 30s self-heal / Flux style backoff).

---

## 2. The Three Core Decisions

1. **Decision 1 — Is the SLO actually burning, or is the dashboard lying?**
   - Compute SLI as `successful_user_visible / total_user_visible` at `gateway-edge`.
   - Apply three configurable exclusions and show both excluded counts and indicator recomputed *without* each exclusion.
   - Evaluate burn rate across the 4-tier multi-window ladder.
2. **Decision 2 — Is the failing service the broken thing?**
   - Attribution must name: `object_kind`, `object_name`, `field`, `previous_value`, `current_value`, and `change_event` (commit/revision).
   - Naming only a service is invalid; decline to attribute (`NEEDS_REVIEW` / `UNATTRIBUTED`) when evidence is insufficient.
3. **Decision 3 — Can this be fixed automatically, or does a human own it?**
   - Block auto-revert if target changed by an identified human `< 30 min` ago, matches an emergency pattern (`emergency`, `hotfix`, `sev-1`, `incident-override`, `breakglass`), or is owned by a self-healing GitOps controller.
   - Only idempotent, reversible actions within `L3` guardrails may execute without approval.

---

## 3. Honest SLI & Exclusions (`R1`)

### 3.1 Configurable Exclusions (Strategy + Specification Pattern)
1. **Canary route exclusion (`canary_route`):** Excludes traffic matched by an active canary route (`is_canary === true`). Also reports canary health separately per Part II errata #9.
2. **Mesh local rate-limiter exclusion (`mesh_local_ratelimit`):** Excludes requests rejected by Envoy's local rate limiter (`mesh_rejected === true` / `x-envoy-ratelimited` / `RL` flag). Also reports shed rate separately.
3. **Retry deduplication (`retry_deduplication`):** Excludes retried attempts (`attempt_number > 1`) of a request so a single failed user request is never charged multiple times to the 30-day error budget.

### 3.2 Dual Telemetry Computation Paths
- **Path A (Request Observations):** Compute SLI, exclusions, retry amplification (`total_attempts / unique_requests`), and latency percentiles directly from `request_observations`.
- **Path B (Metric Series):** Compute equivalent SLI, exclusions, and burn rate from labelled `metric_series` (`upstream_rq_total`, `upstream_rq_retry`, `upstream_cx_overflow`, `upstream_rq_pending_overflow`, etc.).
- Both paths must produce consistent results and allow live reconfiguration (e.g., changing objective `0.999 → 0.99`) without code changes or re-ingestion.

---

## 4. Multi-Window Multi-Burn-Rate Ladder (`R1`, `R8`)

| Tier | Long Window | Short Window | Burn Rate Threshold | Exhausts 30-Day Budget In | Action |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | 1 hour (`60m`) | 5 minutes (`5m`) | `14.4×` | ~2 days | Page (`SEV-1`) |
| **2** | 6 hours (`360m`) | 30 minutes (`30m`) | `6.0×` | ~5 days | Page (`SEV-1`) |
| **3** | 1 day (`1440m`) | 2 hours (`120m`) | `3.0×` | ~10 days | Ticket |
| **4** | 3 days (`4320m`) | 6 hours (`360m`) | `1.0×` | ~30 days | Ticket |

- **Formula:** `burn_rate = observed_error_rate / (1 - objective)`.
- **AND Gate:** Both long window AND short window must exceed the tier threshold to fire (long window ensures statistical significance; short window ensures fast alert reset).
- **Short-Fixture Assumption (Errata #5):** When evaluating a 5-minute fixture with no prior 55 minutes, explicitly state the assumption (e.g., clean prior 55 min yields `11.8×` on 1h vs `142×` on 5m) and display both single-window and multi-window rates.

---

## 5. Advanced SLO Evaluation (`R8`)

- **72-Hour 1-Minute Counters:** Evaluate rolling windows over 72h of 1-minute counter buckets.
- **Counter Resets & Scrape Gaps:** Detect monotonic counter resets (`curr < prev` → treat `curr` as delta) and emit a **no-data alert** during scrape gaps rather than falsely reporting 0% errors.
- **Latency SLI:** Evaluate `latency_ms > service.latencyThresholdMs` (e.g., `400ms`–`500ms`) per route so gray failures (Scenario N) trigger latency SLI even when HTTP availability is 100%.
- **Per-Merchant SLI:** Slice SLI by `merchant_id` so a single merchant at 100% failure (e.g., `M-1007`) is detected inside a healthy aggregate.
- **Low-Traffic Guard:** Suppress noisy burn-rate paging when `total_requests < lowTrafficMinRequests` (configured `100`).
- **Occurrences vs. Timeslices:** Support both occurrence-based error budgets (`failed / total`) and timeslice-based budgets (`bad_minutes / total_minutes`).
- **OpenSLO / Prometheus Rule Export:** Provide exportable OpenSLO YAML and Prometheus alerting rule definitions derived from `config/slo.config.json`.

---

## 6. Part I Errata Compliance (Section 17) & Appendix C Budget Math

- **Errata #1 (Scenario B):** `4,242` failing canary + `18 / 25,758` stable (`0.07%`) = `4,260 / 30,000` (`14.2%` raw), edge burn `0.7×`.
- **Errata #2 & #3 (Scenario A):** `upstream_cx_overflow` fires first and queues; `upstream_rq_pending_overflow` counts the 503s (`UO` flag); commit lowered both `maxConnections` (`200→20`) and `http1MaxPendingRequests`.
- **Errata #4 (Scenario D):** `3,600 / 32,400 = 11.1%` failed attempts, `3` attempts/failed request, load amplification `total / (total - retry) ≈ 1.08×`.
- **Errata #6 (Window Semantics):** Long window gives statistical significance; short window (ANDed) ensures fast alert reset.
- **Errata #7 & #8 (Mesh Semantics):** `504 UT` = deadline exceeded; `503 UH` = outlier ejection; `503 UO` = pending overflow; `503 UC` = connection termination; `429 RL` = local rate limit; `URX` = retry limit exhausted; missing `ledger-service` `SERVER` span alongside `payments-api` `CLIENT` span is valid evidence.
- **Errata #9 (GitOps Flap & Canary/Shed Reporting):** Git holds the bad value, so self-heal flap is `~0.7% ↔ 14%` with growing backoff; canary and rate-limited requests are real failures for those callers, so report canary health and shed rate separately.
- **Errata #10 (Separate Timestamps):** Record commit, merge, and sync timestamps separately so `02:01` commit / `02:05` onset does not contradict a `02:00–02:05` fixture window.
- **Errata #11 (Additional Clarifications):** `22 min` at `14.2%` ≈ `7%` of 30d budget; tiers 3–4 usually ticket; `"30 s"` holds for Argo CD (not Flux); `fx-rates` trap is label normalization.
- **Appendix C Worked Budget:** `99.9%` over 30 days = `0.1%` budget (`~259,200` failed of `259,200,000` requests at `100 req/s`). A 5-minute window (`30,000` reqs) at `14.2%` = `4,260` failed (`1.64%` of 30d budget in 5 min, `142×` burn).


## Verified Implementation Sync
- `computeSliFromCounterWindow` wired into `IncidentService.computeCounterWindowSli` and exposed via `GET /slo/counters` with full exclusion counterfactuals (`canary_route`, `mesh_local_ratelimit`, `retry_deduplication`).
- `evaluateCounterSeriesWithRollover` detects missing-minute scrape gaps (`delta_t > 60s`), and `computeSliFromMetrics` sets `noDataAlert: true` when metric series are empty (no silent `30000` fallback).
- `perMerchantMinRequests`, `perMerchantErrorBudgetMultiplier`, and `verificationHoldPeriodSeconds` externalized in `config/slo.config.json`.
