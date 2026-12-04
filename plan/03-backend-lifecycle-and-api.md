# Plan 03 — Backend Lifecycle, Data Model, API & Persistence

**Specs Covered:** `docs/backend.md` (§§ 8–12), `docs/diagrams.md` (Figure 5).  
**Target Code:** `apps/core/src/domain/lifecycle/state-machine.ts`, `apps/core/src/domain/types/`, `apps/core/src/application/incident-service.ts`, `apps/core/src/application/worker-service.ts`, `apps/core/src/infrastructure/http/server.ts`, `apps/core/src/adapters/persistence/sqlite-audit-store.ts`.

---

## 1. Identity, Deduplication & Recurrence Policy (§ 8)

- **Observation vs. Incident:** Observations are immutable measurements (request observations, metric samples, log lines, trace spans, config revisions). Incidents are operator-investigated records linked to observations.
- **Deduplication:** Same `(entity, window, underlying_event)` maps to one observation; similar values on *distinct* entities (e.g., `fx-rates-service` vs `fx-rates-cache`) remain strictly separate.
- **Preservation:** Linking observations never mutates, deletes, or re-timestamps observations or commit metadata (`author`, `commit_sha`, `message`).
- **Unknown Identifiers:** Unknown services, mesh objects, repo paths, or incident IDs MUST return `404` / unknown status and enter manual review—never silently aliased to a valid ID.
- **Recurrence & Reopening:**
  - Recurring failure after closure creates a **new** incident (optionally linked as a recurrence), preserving prior closure history.
  - Reopening a resolved incident transitions `RESOLVED → ATTRIBUTING`, preserving original closure and recording the reopen reason.

---

## 2. 10-State Lifecycle State Machine (§ 9)

| Status | Valid Outgoing Transitions & Conditions |
| :--- | :--- |
| `DETECTED` | `→ ATTRIBUTING` |
| `ATTRIBUTING` | `→ ATTRIBUTED` (object, field, values, change event named) \| `→ NEEDS_REVIEW` (evidence insufficient) |
| `ATTRIBUTED` | `→ PLANNING` |
| `NEEDS_REVIEW` | `→ ATTRIBUTING` (human supplies input / correction) |
| `PLANNING` | `→ AWAITING_APPROVAL` (requires human approval) \| `→ EXECUTING` (L3 safe & auto-approved) \| `→ ESCALATED` (safety gate refusal) |
| `AWAITING_APPROVAL` | `→ EXECUTING` (human approves) \| `→ NEEDS_REVIEW` (human rejects) |
| `EXECUTING` | `→ VERIFYING` (action completed) \| `→ ESCALATED` (refused / failed) |
| `VERIFYING` | `→ RESOLVED` (indicator recovered + human closure) \| `→ PLANNING` (indicator did not recover) \| `→ ESCALATED` (recovery failed) |
| `RESOLVED` | `→ ATTRIBUTING` (reopened; preserves prior closure record) |
| `ESCALATED` | `→ PLANNING` (human resumes ownership) |

### Invariants & Event Sourcing
- `RESOLVED` is unreachable without a recorded verification (`recovery_verified`) and closure record (`incident_resolved`).
- Processing state is strictly separated from decision state (proposed attribution ≠ confirmed cause; executed action ≠ verified recovery).
- **13 Required History Event Types:** `incident_detected`, `indicator_computed`, `cause_attributed`, `cause_declined`, `severity_changed`, `plan_proposed`, `approval_requested`, `action_executed`, `action_replayed`, `action_refused`, `recovery_verified`, `incident_resolved`, `incident_escalated` (each with `event_type`, `timestamp` in UTC, `actor`, `entity_id`, `note`).

---

## 3. Core Data Model (9 Record Shapes)

1. **RequestObservation:** `id`, `timestamp`, `route`, `service`, `outcome`, `attempt_number`, `is_canary`, `mesh_rejected`, `latency_ms`, `merchant_id?`.
2. **MetricSeries:** `id`, `name`, `labels`, `window_start`, `window_end`, `value`.
3. **LogLine:** `id`, `timestamp`, `service`, `level`, `message`, `trace_id`, `response_flags?`, `reporter?`.
4. **TraceSpan:** `id`, `trace_id`, `span_id`, `parent_span_id`, `service`, `span_kind`, `status_code`, `attributes`.
5. **ConfigurationRevision:** `id` (e.g., `CFG-014`), `repository`, `path`, `object_kind`, `object_name`, `field`, `previous_value`, `current_value`, `commit_sha`, `author`, `committed_at`, `message`, `is_emergency`, `source` (`git` | `gitops` | `k8s_audit` | `feature_flag`).
6. **ServiceLevelObjective:** `id`, `service`, `objective`, `window_days`, `exclusions`, `page_burn_rate`, `page_windows`.
7. **Incident:** `id`, `summary`, `severity`, `severity_reason`, `status`, `attributed_cause`, `blast_radius`, `error_budget_consumed`, `error_budget_remaining`.
8. **RemediationPlan:** `id`, `incident_id`, `actions`, `ladder_level`, `idempotency_class`, `reversibility`, `blast_radius`, `requires_approval`, `approval_state`.
9. **HistoryEvent:** `id`, `entity_id`, `event_type`, `actor`, `timestamp`, `note`.

---

## 4. REST API Endpoints & Strict 5-Step Validation Order (§§ 11–12)

### 4.1 Core & Platform REST Endpoints (`apps/core/src/infrastructure/http/server.ts`)
- **Directory, Config & SLOs:** `GET /services`, `GET /slo`, `PATCH /slo/config`, `GET /slo/export`, `GET /config/platform`, `GET /observations`, `GET /revisions`
- **Incidents & Lifecycle:** `GET /incidents`, `GET /incidents/:id`, `POST /incidents/:id/attribution`, `PATCH /incidents/:id`, `POST /incidents/:id/plans`, `POST /incidents/:id/approvals`, `POST /incidents/:id/actions`, `POST /incidents/:id/verification`, `POST /incidents/:id/closure`, `POST /incidents/:id/reopen`, `GET /history/:entity_id`
- **Bounded Agent & Learning:** `POST /incidents/:id/agent/run`, `GET /incidents/:id/agent/trajectory`, `POST /incidents/:id/agent/autonomy`, `GET /agent/kill-switch`, `POST /agent/kill-switch`, `GET /calibration`
- **Scenarios, Health & Ops:** `GET /scenarios`, `POST /scenarios/:id/replay`, `GET /healthz`, `GET /readyz`, `GET /metrics`, `GET /alerts`, `GET /adapter-switch`, `POST /adapter-switch`, `POST /admin/reset`

### 4.2 Strict 5-Step Validation Order
Every mutating endpoint (`POST /incidents/:id/actions`, etc.) executes validation in this exact order:
1. **Field presence and type** (`400` / `422` on invalid payload).
2. **Identifier resolution** (`404` on unknown incident, service, plan, or action—never substitute).
3. **Idempotency check** (*BEFORE* state preconditions: if `idempotency_key` already executed, return `200` with original outcome and append `action_replayed` event—even if incident already moved to `VERIFYING` or `RESOLVED`).
4. **Authorisation and approval** (`403` if role lacks permission; `409` if approval missing).
5. **State preconditions** (`409` with distinct reason: invalid state transition, target changed by human `< 30 min`, emergency pattern, GitOps self-heal conflict, or closure attempted without verification).

### 4.3 Standard Error Shape
```json
{
  "error": "<CODE>",
  "message": "<human readable>",
  "detail": "<actionable context>"
}
```

---

## 5. Persistence, Transactional Outbox & Worker (`SqliteAuditStore`)

- **SQLite WAL Mode (`data/cha-bagan.db`):** Shared across `core-api-1`, `core-api-2`, and `core-worker`.
- **Tables (`sqlite-audit-store.ts`):** `incidents`, `telemetry_bundles`, `history_events` (append-only), `idempotency_keys`, `outbox`, `trajectories`, `calibrations`, `corrections`, `system_flags`.
- **Outbox Pattern:** Enqueue remediation execution and notifications in `outbox` inside the same DB transaction as the state transition; `core-worker` polls and claims jobs with optimistic locking (`status = 'PENDING' → 'PROCESSING'`) and executes idempotently.


## Verified Implementation Sync
- Added `PATCH /incidents/:id/plans/:planId`, `POST /incidents/:id/agent/takeover`, `POST /incidents/:id/clarification`, `POST /incidents/:id/self-rollback`, and `GET /slo/counters`.
- `WorkerService` persists heartbeats to `SqliteAuditStore` (`system_flags`) so `core-api-1`/`core-api-2` `GET /alerts` observes cross-process worker health.
- `14C` fail-closed `AuditStore.isHealthy()` check enforced before remediation execution, plus dual-path telemetry failover (`request_observations` ↔ `metric_series`).
