# Frontend / Operator Interface Specification

**Source:** [CHA-BAGAN-OPS-AI-statement.docx.md](../CHA-BAGAN-OPS-AI-statement.docx.md) (Sections 2, 7, 14, 14B, 20).

*(Interface form factor: working interactive application—web, desktop, or mobile is acceptable.)*

---

## 1. Target Users & Role Views (Section 2)

Role switching or seeded demo accounts are sufficient (production identity management is out of scope). Role labels must make the decision flow clear: what the machine proposed, what the human confirmed, and what the system refused to do on its own.

| Role | What They Need from the System |
| :--- | :--- |
| **Site reliability engineer on call** | A single screen showing what is burning, what is broken, what to do, and what is already being handled. |
| **Platform engineer (mesh and GitOps owner)** | The exact object, field, and value to change, and proof that changing it will not fight another controller. |
| **Service owner of the affected team** | Enough evidence to accept or reject an attribution that names their service as the cause. |
| **Engineering manager** | The remaining error budget, and which incidents are consuming it. |

---

## 2. Core Operator Interface Requirements (Sections 7 & 14)

### Minimum Complete Build Views
1. **SLI, Exclusions & Burn Rate (`R1`, `R8`):**
   - Current user-visible indicator, error budget remaining, and multi-window burn rate with both windows named (plus single-window rate shown beside it).
   - Breakdown of each exclusion applied, count of requests removed per exclusion, and the indicator recomputed without each exclusion.
   - Configurable SLO/window/exclusions in UI/config so judges can change an objective (e.g., `99.9% → 99%`) and see burn rate and tier decisions recompute.
2. **Attribution & Evidence (`R2`, `R7`, `R9`, `R10`):**
   - Named control-plane object, field, previous value, current value, change event/commit, and at least one ruled-out alternative.
   - Clickable evidence links opening the supporting metric series, log line, trace span, or real query (PromQL/LogQL/TraceQL).
   - Plain statement of any unresolved information / missing evidence / failed joins.
   - Operator control to **correct** the AI's suggestion before confirming, with the correction recorded (`R14`).
   - Clear status when AI processing is unavailable or unsuccessful, with original input preserved and manual-review options shown.
3. **Blast Radius & Severity (`R3`):**
   - Affected services, routes, and user-visible journeys with user-visible request count and error rate.
   - Internal error rate vs. user-visible error rate side by side, with retry amplification factor and derived counters.
   - Assigned severity (`SEV-1`–`SEV-3`, `UNATTRIBUTED`) with threshold and reason.
4. **Recovery Ladder & Approval Gate (`R4`, `R5`, `R11`):**
   - Proposed remediation plan ordered least-to-most invasive, with ladder level, idempotency class, reversibility assessment, and blast radius on each action.
   - Explicit refusal/hold explanations when an action requires approval, targets a recent human (< 30 min) or emergency change, or conflicts with a self-healing GitOps controller.
   - Approval / rejection / escalation controls.
5. **Decision History & Audit Timeline (`R5`, `R6`, Section 9):**
   - Persistent timeline of all lifecycle transitions, actor/role, timestamps (displayed in `UTC+6`), before/after values, idempotent replay records, verification status, and error budget consumed upon closure.

---

## 3. Live Observability Dashboard & Alerts (Section 14B, `R13`)

- **Per-Service Metrics:** Request rate, user-visible error rate, burn rate with windows, error budget remaining, and count of observations excluded by each rule.
- **Platform Health Metrics:** Worker health, queue depth and age, action success/failure counts, and platform's own request rate and latency (if latency is reported, state route, percentile, concurrency, duration, and method).
- **Three Required Alerts (`R13` / `14B`):** Each with condition, observation window, recovery condition, and evidence of firing **and** clearing:
  1. Indicator crosses page burn threshold.
  2. Worker stalls or action queue age exceeds threshold.
  3. Self-healing controller reverts a platform action.
- **Degraded Mode Indicator:** Clearly labelled read-only degraded mode when a telemetry backend, Collector, or LLM adapter is unavailable (`14C`, `R7`, `R13`).

---

## 4. Bounded Agent & Human-in-the-Loop Controls (Section 20, `R15–R16`)

Judges must be able to observe and operate the following human checkpoints in the UI (all recorded with person, role, time, and rationale):
- **Trajectory Viewer:** Step-by-step replay of an incident's agent trajectory (input digest, reasoning summary, tool, arguments, result, guardrail decisions, duration, tokens).
- **Autonomy Level Selector (`L0–L3`):** Lower or change autonomy level (e.g., demonstrate an action held at `L2` and executed at `L3` after operator change).
- **Kill Switch:** Drops every incident to `L0` (Observe) within one step, stopping any running agent.
- **Plan Editor:** Edit a proposed plan before approval/execution, with the edit stored as a correction.
- **Take Over:** Take over a running agent at any step.
- **Clarification Prompt (`NEEDS_REVIEW`):** Answer a single specific question when the agent is unsure, rather than letting it guess.
- **Closure Gate:** Close an incident only after `VERIFYING` records recovery; UI/API must refuse closure while indicator is still burning.
