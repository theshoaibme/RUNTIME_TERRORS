# Backend Specification

**Source:** [CHA-BAGAN-OPS-AI-statement.docx.md](../CHA-BAGAN-OPS-AI-statement.docx.md) (Sections 7–12, 20, Appendix A).

---

## 1. Identity, Deduplication & Recurrence Policy (Section 8)

- **Observation vs. Incident:** An **observation** is one measurement of one service at one moment (series sample, log line, trace span, or configuration revision). An **incident** is the record a human investigates and closes. Several observations support one incident; one observation may support several candidate incidents.
- **Deduplication:** Same entity + same window + same underlying event → one observation (a second sample of the same series is not a new observation). Similar values on *different* entities (e.g., `fx-rates-service` vs `fx-rates-cache`) → separate observations.
- **Preservation:** Linking observations into an incident never removes, rewrites, or re-timestamps observations, and never discards existing evidence links. Configuration revisions keep their original commit, author, and message.
- **Unknown Identifiers:** An unknown service, mesh object, repository path, or incident identifier must **never** be silently converted into a valid one; report as unknown and keep the record in manual review.
- **Recurrence & Reopening:**
  - Same failure recurring after closure → a new incident (optionally linked as a recurrence), preserving the previous incident's history.
  - Evidence that a recovery never worked → operator may reopen the previous incident, preserving original closure and reopen reason.
  - Ambiguous entity identity or window → request review; do not force an automatic match.

---

## 2. Lifecycle State Machine & History (Section 9)

### Statuses (10 States)

| Status | Meaning and Expected Transition |
| :--- | :--- |
| `DETECTED` | Anomaly found; cause not yet claimed. Moves to `ATTRIBUTING`. |
| `ATTRIBUTING` | Evidence is being correlated. Moves to `ATTRIBUTED` (object, field & value named) or `NEEDS_REVIEW` (evidence insufficient). |
| `ATTRIBUTED` | Specific cause claimed with evidence and ≥ 1 ruled-out alternative. Moves to `PLANNING`. |
| `NEEDS_REVIEW` | Could not attribute, or asking a human to choose between candidates. Moves to `ATTRIBUTING` when reviewer supplies input. |
| `PLANNING` | Remediation ladder plan is being assembled. Moves to `AWAITING_APPROVAL`, `EXECUTING`, or `ESCALATED`. |
| `AWAITING_APPROVAL` | Plan contains an action requiring human approval. Moves to `EXECUTING` on approval, or `NEEDS_REVIEW` on rejection. |
| `EXECUTING` | Approved action is being applied. Moves to `VERIFYING` on completion (or `ESCALATED` on refusal/failure). |
| `VERIFYING` | Waiting to observe indicator recover. Moves to `RESOLVED` when recovered + closed, back to `PLANNING` when not recovered, or `ESCALATED` when recovery failed. |
| `RESOLVED` | Indicator recovered, recovery recorded, and a human closed the incident. Reached only from `VERIFYING` with a closure record. |
| `ESCALATED` | Automatic handling stopped and a human owns the outcome. Entered from `PLANNING`, `EXECUTING`, or `VERIFYING`. Moves back to `PLANNING` when a human resumes. |

### Transition & State Separation Rules
- Verification that does not recover the indicator returns to `PLANNING` with a recorded reason.
- Escalation returns to `PLANNING` when a human resumes ownership, preserving the escalating reason.
- Reopened incident returns to `ATTRIBUTING`, preserving original closure and reopen reason.
- `RESOLVED` cannot be reached without a recorded verification and a recorded closure; closure attempts without verification are refused and recorded.
- Closure records the recovery and the error budget consumed.
- **Preserve prior history:** never silently reset timestamps or remove previous resolution entries.
- **Separate processing state from decision state:** generated attribution ≠ confirmed cause; executed action ≠ confirmed recovery.
- **Persistence:** Data must persist across page refreshes and application restarts (database or documented local storage).

### Minimum History Fields & Event Types
Each meaningful decision records: `event_type`, `timestamp`, `actor` or `role`, `entity_id`, and a short `note` (or before/after values).

| Event Type | When Written |
| :--- | :--- |
| `incident_detected` | An anomaly is first observed |
| `indicator_computed` | Indicator, exclusions, and burn rate are recomputed |
| `cause_attributed` | A cause is claimed, with evidence links |
| `cause_declined` | The platform refuses to attribute |
| `severity_changed` | Severity is set or changed, with reason |
| `plan_proposed` | A ladder plan is created |
| `approval_requested` | An action requiring approval is raised |
| `action_executed` | An approved action is applied, with before/after values |
| `action_replayed` | A duplicate submission was received and suppressed |
| `action_refused` | An action was declined, with reason |
| `recovery_verified` | The indicator recovered |
| `incident_resolved` | A human closed the incident |
| `incident_escalated` | Automatic handling stopped |

---

## 3. Data Model & Suggested Records (Section 10)

*(Field names are examples, not a mandated schema; preserve their meaning.)*

| Record | Suggested Fields |
| :--- | :--- |
| **Request observation** | `id`, `timestamp`, `route`, `service`, `outcome`, `attempt_number`, `is_canary`, `mesh_rejected`, `latency_ms` |
| **Metric series** | `id`, `name`, `labels`, `window_start`, `window_end`, `value` |
| **Log line** | `id`, `timestamp`, `service`, `level`, `message`, `trace_id` |
| **Trace span** | `id`, `trace_id`, `span_id`, `parent_span_id`, `service`, `span_kind`, `status_code`, `attributes` |
| **Configuration revision** | `id`, `repository`, `path`, `object_kind`, `object_name`, `field`, `previous_value`, `current_value`, `commit_sha`, `author`, `committed_at`, `message`, `is_emergency` |
| **Service level objective** | `id`, `service`, `objective`, `window_days`, `exclusions`, `page_burn_rate`, `page_windows` |
| **Incident** | `id`, `summary`, `severity`, `severity_reason`, `status`, `attributed_cause`, `blast_radius`, `error_budget_consumed`, `error_budget_remaining` |
| **Remediation plan** | `id`, `incident_id`, `actions`, `ladder_level`, `idempotency_class`, `reversibility`, `blast_radius`, `requires_approval`, `approval_state` |
| **History event** | `id`, `entity_id`, `event_type`, `actor`, `timestamp`, `note` |

### Worked Example Record (`CFG-014`)

```json
{
  "id": "CFG-014",
  "repository": "infra/mesh",
  "path": "destinationrules/ledger-service.yaml",
  "object_kind": "DestinationRule",
  "object_name": "ledger-service",
  "field": "trafficPolicy.connectionPool.tcp.maxConnections",
  "previous_value": "200",
  "current_value": "20",
  "commit_sha": "a41f9c2",
  "author": "farhana.akter@kolapata.example",
  "committed_at": "2026-12-03T02:01:00+06:00",
  "message": "hotfix: cap ledger upstream connections during freeze",
  "is_emergency": false
}
```

### Data Handling Rules
- Use synthetic identities; no real personal, customer, or production data.
- Do not hard-code secrets.
- Document external/generated data and attribute reused resources.

---

## 4. Suggested API Reference & Error Semantics (Sections 11 & 12)

*(Equivalent server actions, internal functions, or another architecture are acceptable. Exact HTTP codes and routes are not separately scored.)*

| Method | Suggested Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/services` | Return the service directory, owning team, and edge-path membership |
| `GET` | `/slo` | Return each service's objective, window, exclusion rules, and page threshold |
| `GET` | `/observations` | List request observations, metric series, log lines, and spans for a window |
| `GET` | `/incidents` | List incidents; filters may include severity, status, service |
| `GET` | `/incidents/{id}` | Show indicator, attribution, evidence, blast radius, plan, and history |
| `POST` | `/incidents/{id}/attribution` | Confirm an attributed cause, or decline and request review |
| `PATCH` | `/incidents/{id}` | Change severity with a reason, or move an incident back to review |
| `POST` | `/incidents/{id}/plans` | Create a remediation plan from the recovery ladder |
| `POST` | `/incidents/{id}/approvals` | Approve, reject, or escalate a plan or a single action |
| `POST` | `/incidents/{id}/actions` | Execute an approved action; must be idempotent on replay |
| `POST` | `/incidents/{id}/verification` | Record a verified recovery, or return the incident to planning |
| `POST` | `/incidents/{id}/closure` | Close the incident, stating recovery and budget consumed; refuses if no verification |
| `GET` | `/revisions` | Return configuration revisions for a repository path, with author and message |
| `GET` | `/history/{entity_id}` | Return decision history for an incident, plan, or action |

### Worked Request Bodies (Section 12)

**Succeeds — `POST /incidents/INC-004/attribution`:**
```json
{
  "object_kind": "DestinationRule",
  "object_name": "ledger-service",
  "field": "trafficPolicy.connectionPool.tcp.maxConnections",
  "previous_value": "200",
  "current_value": "20",
  "change_event": "a41f9c2",
  "actor": "sre-demo",
  "ruled_out": [
    "ledger-service pod failure: all 8 replicas Ready, no restarts in window",
    "client-side timeout: p99 latency 380ms, no deadline breach in traces"
  ]
}
```

**Fails — `POST /incidents/INC-004/actions`:**
```json
{
  "plan_id": "PLAN-009",
  "action_id": "ACT-003",
  "action": "roll_back",
  "target": "DestinationRule/ledger-service",
  "actor": "auto-agent",
  "idempotency_key": "revert-ledger-maxconn"
}
```
*(Refused because human approval is missing AND the target was changed by an identified human principal 22 minutes earlier; incident remains in current state and refusal is recorded.)*

### Error Statuses, Shape & Validation Order

**Error Body Shape:**
```json
{
  "error": "<CODE>",
  "message": "<human readable>",
  "detail": "<what the caller can act on>"
}
```

**Validation Order (strict):**
1. Field presence and type
2. Identifier resolution
3. **Idempotency** *(checked before state preconditions so legitimate retries of already-applied actions return `200` with the original outcome even if the incident moved to `VERIFYING` or `RESOLVED`)*
4. Authorisation and approval
5. State preconditions

| Situation | Example Status | Useful Response |
| :--- | :--- | :--- |
| Empty or invalid input | `400` or `422` | Explain which field needs correction |
| Unknown service, mesh object, revision, or incident | `404` | State referenced record not found; do not substitute a valid identifier |
| Caller not permitted to perform action | `403` | State permission required and who holds it |
| Action requires approval not granted | `409` | Explain approval is missing, name approver role, retain prior state |
| Transition invalid from current status | `409` | Explain conflict, name current status, retain prior state |
| Target changed by human too recently (< 30 min) | `409` | Name human, time of change, state left in; offer review instead of acting |
| Closure attempted with no recorded verification | `409` | State verification must be recorded first |
| Replay of already-applied idempotent action | `200` | Return original outcome and record replay; do not apply side effect twice |
| AI or telemetry source unavailable | `503` (or processing failure) | Preserve input and show manual-review options |

---

## 5. AI Integration, Bounded Agent & Guardrails (Sections 7 & 20)

### Four Load-Bearing AI Tasks (Section 7)
1. Reading unstructured proxy logs and matching them to mesh failure modes.
2. Reading a configuration diff and commit message/author/discussion to reason about intent.
3. Correlating a trace to the right owning service (e.g., caller vs callee, near-identical sibling names).
4. Producing the operator-facing causal narrative with calibrated uncertainty.

*Disqualifying clarification:* Using an AI coding assistant during development or wrapping a general-purpose chatbot around a dashboard does not satisfy the AI requirement.  
*Confidence rule:* Do **not** present an invented percentage or an LLM's stated confidence as a calibrated probability. If uncertain, preserve input and mark for manual review.  
*Outage fallback:* If the AI service fails, preserve observations, surface the failure, and route to manual review.

### Bounded Agent (`R15`) & Autonomy Levels (Section 20)
- Works only through **typed allowlisted tools** (e.g., `query_metrics`, `query_logs`, `get_trace`, `list_changes`, `propose_attribution`, `propose_plan`, `open_revert_pr`). Never writes incident state directly.
- Every step recorded as a **trajectory**: input digest, reasoning summary, tool, arguments, result, guardrail decisions, duration, tokens.

| Autonomy Level | The Agent May | Default For |
| :--- | :--- | :--- |
| `L0` Observe | Read telemetry and explain | Any incident while kill switch is on |
| `L1` Suggest | Propose attributions and plans; human confirms each | Attribution, every `R11` Git remediation |
| `L2` Act with approval | Execute an action after a named human approves exact action & arguments | Non-idempotent/irreversible actions, recent-human or emergency targets |
| `L3` Act within guardrails | Execute idempotent, reversible, allowlisted actions, then report | Retry with backoff, refresh, circuit-break on a single route |

### Five Guardrail Layers Outside the Model (`R16`)
*(Guardrails are code outside the model; a prompt is not a guardrail.)*

| Layer | Required Behaviour |
| :--- | :--- |
| **Input** | Logs, commit messages, PR text, and span attributes are **untrusted data**. Instructions inside them are never followed; suspected prompt injection is flagged as evidence and recorded. |
| **Tool** | Allowlisted tools only, least privilege, schema-validated arguments, no shell or raw cluster write; every write tool supports dry-run and an idempotency key. |
| **Output** | Must parse against JSON schema; every cited evidence ID must exist in the store; unknown IDs rejected; no invented probability. |
| **Policy** | Safety chain (Figure 10) decides whether an action may run; model cannot override it or raise autonomy level. |
| **Budget** | Per incident: max agent steps, tool calls, tokens, wall-clock time; per hour: max executed actions; repeated identical action/plan detected as a loop. Breach stops agent and escalates with trajectory. |

---

## 6. Telemetry Fixtures & Replay Format (Appendix A)

- **Shipped files:** `fixtures/index.json` + `fixtures/scenario-A.compact.json` … `scenario-H.compact.json` (plus Part II `fixtures/corrected/`, `fixtures/advanced/`, `advanced/variants/`, `fixtures/agentic/`).
- **Window:** `2026-12-03T02:00:00+06:00` to `2026-12-03T02:05:00+06:00` at `100 req/s` (Bangladesh Standard Time).
- **Compact columnar format:** `request_observations` stores `columns` once and `rows` as arrays. `id` is derived (`REQ-00001` from 1-based row index) and `timestamp` is an integer second offset from `window.start`. `make_fixtures.py` converts between compact and verbose JSON.
- **Dual telemetry paths:** `metric_series` is labelled so exclusions and burn rates can be computed from metrics *or* from `request_observations`. Platforms must support both paths.
