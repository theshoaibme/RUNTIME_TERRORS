# Plan 06 — Frontend Operator UI, Roles, Controls & Bilingual i18n

**Specs Covered:** `docs/frontend.md` (§§ 2, 7, 14, 14B, 20), `AGENTS.md` (§§ 3–4).  
**Target Code:** `apps/web/src/`, `packages/i18n/src/en.json`, `packages/i18n/src/bn.json`, `packages/i18n/tests/i18n-parity.test.ts`, `apps/web/tests/web-ui.test.ts`.

---

## 1. Strict UI & `AGENTS.md` Engineering Standards

- **Zero Hardcoded Text:** Every heading, button label, placeholder, tooltip, table header, status/severity badge, error message, and empty state MUST use `@cha-bagan/i18n` translation keys (`t(key)`).
- **100% Bilingual Parity (`en` + `bn`):** `en.json` and `bn.json` must have identical key sets, enforced by `packages/i18n/tests/i18n-parity.test.ts`.
- **Clean Flat `shadcn/ui` Surfaces:**
  - Use `shadcn/ui` primitives (`apps/web/src/components/ui/primitives.tsx`: `Button`, `Badge`, `Card`, `Table`, `Tabs`, `Select`, etc.) with default sizes/variants.
  - **No decorative `border` / `border-*` classes** where spacing, typography, or subtle surface contrast already defines hierarchy.
  - **No `shadow-*` / drop-shadow classes.**
  - **No decorative icons** next to headings, labels, cards, or buttons (icons only for functional meaning such as status indicator, collapse toggle, close action).
- **Split Single-Purpose Components:** Never build a monolithic `App.tsx`; decompose into focused components (`TopBar`, `ScenarioRunner`, `SliOverviewPanel`, `AttributionEvidencePanel`, `BlastRadiusPanel`, `RecoveryLadderPanel`, `DecisionHistoryTimeline`, `LiveObservabilityPanel`, `AgentControlPanel`).
- **Time Zone Display:** Render all timestamps in **Bangladesh Standard Time (`UTC+6` / `Asia/Dhaka`)**.

---

## 2. Target User Roles & Role Switching

Role switcher in `TopBar` backed by `config/platform.config.json`:
1. **`sre-on-call` (SRE on call):** Single-screen triage of what is burning, what is broken, what to do, and what is already handled.
2. **`platform-engineer` (Platform engineer — mesh & GitOps owner):** Exact object, field, previous/current value, GitOps self-heal conflict proof, and SLO configuration.
3. **`service-owner` (Service owner of affected team):** Evidence bundle to accept, correct, or reject attribution naming their service.
4. **`engineering-manager` (Engineering manager):** Remaining 30-day error budget, burn rate, and which incidents consume it.

---

## 3. Five Core Operator Views (`§ 7`, `§ 14`)

1. **SLI, Exclusions & Burn Rate (`SliOverviewPanel.tsx`):**
   - Current user-visible indicator, 30-day error budget remaining, multi-window burn rate (all 4 tiers with named long/short windows) alongside single-window rate.
   - Breakdown of each exclusion (`canary_route`, `mesh_local_ratelimit`, `retry_deduplication`), exact count removed, and indicator recomputed *without* each exclusion.
   - Live SLO objective / window / exclusion configurator (`99.9% → 99%`) that recomputes burn rate and tier decisions immediately.
2. **Attribution & Evidence (`AttributionEvidencePanel.tsx`):**
   - Control-plane object (`object_kind`/`object_name`), `field`, `previous_value → current_value`, `commit_sha`/`author`/`committed_at`, and ruled-out alternatives.
   - Clickable evidence links opening supporting metric series, log lines, trace spans (including orphan `CLIENT` spans), and PromQL/LogQL/TraceQL queries.
   - Explicit `evidence_gap` / missing-join banner and AI-outage fallback banner (preserving raw observations + manual review).
   - Operator **Correction** control (`R14`) to edit/override AI suggestion before confirmation.
3. **Blast Radius & Severity (`BlastRadiusPanel.tsx`):**
   - Affected services, routes, and user-visible journeys with user-visible request count and error rate.
   - Side-by-side `internal_error_rate` vs `user_visible_error_rate`, `retry_amplification_factor`, and derived Envoy counters.
   - Severity badge (`SEV-1`–`SEV-3`, `UNATTRIBUTED`) with threshold and reason.
4. **Recovery Ladder & Approval Gate (`RecoveryLadderPanel.tsx`):**
   - Ordered 7-level ladder with idempotency class, reversibility, blast radius, and `SafetyChain` refusal/hold explanations (recent human `< 30 min`, emergency pattern, GitOps self-heal conflict).
   - Role-gated Approve / Reject / Execute / Escalate / Verify / Close controls.
5. **Decision History & Audit Timeline (`DecisionHistoryTimeline.tsx`):**
   - Chronological `UTC+6` audit log of all 13 lifecycle event types, actor/role, before/after values, idempotent replay markers, verification status, and budget consumed on closure.

---

## 4. Bounded Agent & Live Observability UI (`14B`, `14C`, `R13`, `R15–R16`)

### 4.1 Bounded Agent Controls (`AgentControlPanel.tsx`)
- **Trajectory Viewer:** Step-by-step replay (`input_digest`, `reasoning_summary`, `tool`, `arguments`, `result`, `guardrail_decisions`, `duration_ms`, `tokens`).
- **Autonomy Level Selector (`L0–L3`):** Switch autonomy level live (e.g., demonstrate hold at `L2` vs execution at `L3`).
- **Kill Switch:** Immediately drops all incidents to `L0` (Observe) within one step.
- **Plan Editor:** Modify proposed ladder actions before approval/execution; saves edit as an `R14` operator correction.
- **Take Over:** Human takes direct ownership of a running agent at any step.
- **Clarification Prompt (`NEEDS_REVIEW`):** Single focused question for human input when evidence is ambiguous.
- **Closure Gate:** Disables/refuses closure until `VERIFYING` records recovery.

### 4.2 Live Observability & Degraded Mode (`LiveObservabilityPanel.tsx`)
- Per-service request rate, user-visible error rate, burn rate, budget remaining, and excluded counts.
- Platform health: worker status, outbox queue depth & age, action success/failure counts, API request rate & latency.
- **Three Required `14B` Alerts** with firing & clearing evidence: (1) indicator crosses page burn threshold, (2) worker stalls / queue age exceeds threshold, (3) self-healing controller reverts a platform action.
- **Degraded Mode Banner (`14C`):** Clearly labelled read-only mode when telemetry backend, OTel Collector, or LLM adapter is unavailable.


## Verified Implementation Sync
- Consolidated `apps/web` onto `App.tsx` + `components/ui/*`, removed orphaned `pages/`, `OpsShell.tsx`, `OpsContext.tsx`, `src/i18n/`, and `types/ops.ts`, and resolved both `react-hooks/set-state-in-effect` ESLint errors.
- Fixed `AttributionEvidencePanel` resync on incident switch (`key={activeIncident.id}`), localized all remaining strings in `@cha-bagan/i18n` (`en`/`bn`), and added Plan Editor, Agent Take Over, Clarification Prompt, Latency SLI + `/slo/export`, PIR Viewer, Platform Self-Rollback, and `14B` live observability metrics/alert windows.
