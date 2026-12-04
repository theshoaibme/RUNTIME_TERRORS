# Plan 04 — Attribution, Correlation, Safety Chain & Remediation (`R2–R6`, `R9–R12`, `R14`)

**Specs Covered:** `docs/domain-and-requirements.md`, `docs/backend.md`, `docs/system-architecture.md`, `docs/diagrams.md` (Figures 3, 8, 10).  
**Target Code:** `apps/core/src/domain/attribution/`, `apps/core/src/domain/safety/safety-chain.ts`, `apps/core/src/adapters/change-events/`, `apps/core/src/adapters/remediation/`.

---

## 1. Query-Based Correlation (`R9`)

- **Query Adapters:** Retrieve evidence via structured queries (`PromQL`, `LogQL`, `TraceQL` or fixture equivalents) through `MetricsQuery`, `LogQuery`, and `TraceQuery` ports—never by loading raw dumps into domain logic.
- **Join Keys:** Correlate signals by `trace_id`, `x-request-id`, metric exemplars, and normalized service labels (`fx-rates-service` ≠ `fx-rates-cache`).
- **Orphan Spans & Join Gaps:**
  - Treat an orphan `CLIENT` span (e.g., `payments-api` calling `ledger-service` with no `SERVER` span) as valid evidence of upstream connection/pool rejection.
  - Explicitly report every failed join, sampled-out trace, or scrape gap as a structured `evidence_gap` rather than fabricating links.
- **Bounded Query Load:** Enforce query window/limit bounds in correlation so platform queries do not overload telemetry backends.

---

## 2. Classification & Attribution Engine (`R2`, `R10`)

### 2.1 `response_flags × reporter` Failure Mode Matrix
| HTTP / Flag | Reporter | Failure Mode Classification |
| :--- | :--- | :--- |
| `503` + `UO` | `source` (`payments-api` sidecar) | Upstream pending-request / connection-pool overflow (`DestinationRule` client-side breaker) |
| `503` + `UH` | `source` | Outlier detection host ejection (`outlier_detection.ejections_active`) |
| `504` + `UT` | `source` | Upstream request timeout / deadline exceeded (`VirtualService` route timeout) |
| `503` + `UC` | `source` | Upstream connection termination / reset |
| `503` + `URX` | `source` | Retry attempt limit exhausted |
| `503` + `-` (none) | `source` AND `destination` | Genuine upstream application / database saturation (e.g., Scenario L) |
| `429` + `RL` | `source` / `gateway` | Mesh local rate-limiter shedding (`x-envoy-ratelimited`) |

### 2.2 Four-Source Change Event Ingestion & Mechanism Ranking
- **4 Sources (`MultiSourceChangeAdapter`):**
  1. **Git (`infra/mesh`, `infra/services`):** Commits, diffs, author, merger, commit message.
  2. **GitOps Controller:** Sync timestamps, self-heal status, backoff state (Argo CD 30s vs Flux).
  3. **Kubernetes Audit:** Direct `ConfigMap`, `Deployment`, `Rollout` patches outside Git (Scenario K).
  4. **Feature Flags:** Runtime flag flips (Scenario K).
- **Mechanism-First Ranking (Not Recency):**
  - Rank candidate changes by **causal mechanism match** against the observed `response_flags × reporter` and metric signature (e.g., Scenario J: 3-hour-old pool cut that binds at peak beats an innocent 5-minute-old commit).
  - Separate `author`, `merger`, `bot`, and `service_account` identities.
  - Always attach **≥ 1 metric series**, **≥ 1 log line**, **≥ 1 trace span** (or orphan `CLIENT` span), and **≥ 1 ruled-out alternative**.
  - When evidence is missing/ambiguous (Scenario P), decline to attribute (`NEEDS_REVIEW` / `UNATTRIBUTED`) and list missing evidence.

---

## 3. Blast Radius & Severity (`R3`)

- **Blast Radius Calculation:** Enumerate affected services, routes, and user-visible journeys with user-visible request count and error rate.
- **Amplification Side-by-Side:** Display `internal_error_rate` vs `user_visible_error_rate` alongside `retry_amplification_factor = total_attempts / unique_requests` and derived counters (`upstream_rq_retry`, `upstream_rq_total`).
- **Severity Assignment:**
  - `SEV-1`: User-visible burn rate exceeds Tier 1/2 page threshold (`14.4×` / `6×`).
  - `SEV-2`: Degradation confined to a subset (canary, single pod, single route, or single merchant).
  - `SEV-3`: Config/health anomaly with no measured user-visible impact.
  - `UNATTRIBUTED`: Insufficient evidence to claim cause.

---

## 4. Ordered Recovery Ladder & 8-Step Safety Chain (`R4`, `R5`)

### 4.1 7-Level Ordered Recovery Ladder (Least → Most Invasive)
1. `retry_with_backoff` (idempotent, reversible, `single_route`)
2. `refresh` (idempotent, reversible, `single_pod`)
3. `circuit_break` (idempotent, reversible, `single_route`)
4. `fall_back` (idempotent, reversible, `service`)
5. `roll_back` (non-idempotent, reversible, `service`, requires approval)
6. `quarantine` (non-idempotent, partially reversible, `service`, requires approval)
7. `escalate_to_human` (idempotent, reversible, `service`)

### 4.2 8-Step Safety Chain (Chain of Responsibility)
Every action passes through 8 sequential guards before execution:
1. **Human-Recency Guard:** Target changed by an identified human `< 30 min` ago → refuse auto-execution, require approval (`409`).
2. **Emergency Pattern Guard:** Commit/change matches emergency keywords (`emergency`, `hotfix`, `sev-1`, `breakglass`) or change-record ID → require approval.
3. **Self-Heal Ownership Guard:** GitOps self-heal enabled for out-of-band target → refuse & escalate (prevent controller fight, Scenario G).
4. **Sync Window Guard:** Controller currently syncing or in backoff window → hold/defer.
5. **Idempotency Guard:** Check `idempotency_key`; return cached outcome on replay (`200`), never double-apply.
6. **Blast Radius Guard:** Verify action scope matches incident blast radius.
7. **Autonomy Level Guard:** Enforce `L0–L3` (`L0` blocks all writes, `L1` suggest-only, `L2` requires approval, `L3` allows idempotent/reversible actions).
8. **Human Approval Guard:** Verify named human approver recorded when `requires_approval === true`.

---

## 5. GitOps-Native Remediation Saga (`R11`), Verification (`R12`) & Learning (`R14`)

- **Git PR Saga (`R11`):** `Safety Chain → Open Field-Level Revert PR (resolving merge conflicts at field level) → Human Approval & CI Gate → GitOps Sync Confirmed → Verify`. Each step stores a compensation handler executed in reverse order on failure.
- **Two-Part Verification (`R12`):** Record **`cause_removed`** (config/GitOps sync matches desired value) and **`symptom_resolved`** (R8 SLI evaluator confirms burn rate cleared over hold period) separately. Detect metastable retry storms (Scenario M: cause removed, symptom persists) and propose a held load-shedding step rather than looping.
- **Escalate on Failure (`R6`):** If prior revision is also broken (Scenario H), stop and escalate with full evidence bundle—never infinite-retry.
- **Calibration & Learning (`R14`):** Track attribution precision, correct-abstention rate, and evidence-path validity; persist operator corrections (`operator_corrections`) and feed them into subsequent attribution ranking so an earlier correction visibly changes a later decision.


## Verified Implementation Sync
- `AutonomyLevelGuard` allows `L1` execution when `isHumanApproved === true`; `executeAction` matches change events by `incident.attribution?.changeEventId` or `action.target`.
- `correlator.ts` abstains on `hasScrapeGap` and emits pure `LocalizedMessage` structures.
- `GitPrRemediationAdapter` replaces hardcoded `beforeValue` with action parameters, supports field-level merge conflict resolution, and predicts Flux-style 10-minute silent regressions.
- `IncidentService.recordVerification` runs the `R8` evaluator and enforces `verificationHoldPeriodSeconds`.
- `setAutonomyLevel` emits `autonomy_changed` history events; `runAgentLoop` passes `store.listCorrections(incident.serviceId)`.
