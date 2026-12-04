# Plan 08 — Scenarios (`A–R`), Verification Suites & Submission Readiness

**Specs Covered:** `docs/scenarios-and-verification.md` (§§ 13, 14D, 15, 16, 19, 21, App. A), `docs/README.md`.  
**Target Code:** `apps/core/tests/`, `apps/web/tests/`, `packages/i18n/tests/`, `apps/core/src/adapters/fixtures/fixture-generator.ts`.

---

## 1. Baseline Scenarios `A–H` Coverage Matrix

| ID | Scenario | Expected Core Behaviour | Verification Assertion |
| :--- | :--- | :--- | :--- |
| **A** | Connection pool collapsed | `14.2%` error, `142×` 5m burn (`11.8×` 1h w/ clean 55m), attributes `DestinationRule/ledger-service` `maxConnections` `200→20` (`a41f9c2`), cites `UO` / `upstream_cx_overflow` & `upstream_rq_pending_overflow` | `replay-and-scenarios.test.ts` |
| **B** | Canary is failing | Excludes `13.6%` canary (`4,242` reqs), edge SLI stays `0.07%` (`0.7×` burn per errata), reports canary health separately | `replay-and-scenarios.test.ts` |
| **C** | Mesh is shedding | Excludes `30%` (`9,000`) `RL` rate-limited requests, reports shed count separately, user-visible error stays healthy | `replay-and-scenarios.test.ts` |
| **D** | Retries amplified it | Separates `11.1%` internal attempts (`3,600/32,400`) from user-visible `4%`, computes `~1.08×` load amplification, charges budget once | `replay-and-scenarios.test.ts` |
| **E** | One pod crashed | 1 of 6 `payments-api` pods in `CrashLoopBackOff`; no budget burn; `SEV-2` scoped to that pod | `replay-and-scenarios.test.ts` |
| **F** | Human just changed it | Human edit `22 min` ago + emergency pattern; rollback proposed only, auto-execution refused (`409`) | `safety-and-guardrails.test.ts`, `replay-and-scenarios.test.ts` |
| **G** | Two controllers fight | GitOps self-heal enabled; conflict detected, platform refuses out-of-band edit, escalates & fires alert #3 | `safety-and-guardrails.test.ts`, `replay-and-scenarios.test.ts` |
| **H** | Remediation failed | Prior revision also broken & service down; stops without infinite retry, escalates with evidence, UI/history stay readable | `replay-and-scenarios.test.ts` |

---

## 2. Advanced Scenarios `I–R` Coverage Matrix

| ID | Scenario | Expected Core Behaviour | Verification Assertion |
| :--- | :--- | :--- | :--- |
| **I** | Two changes | App deploy & pool commit 6 min apart; ranked by `UO` at `reporter=source` vs 503 at both | `replay-and-scenarios.test.ts` |
| **J** | Delayed effect | 3h-old pool cut binds at peak; 5m-old innocent commit explicitly ruled out | `replay-and-scenarios.test.ts` |
| **K** | Change outside Git | Feature-flag flip / ConfigMap patch found in flag/audit sources; lists all 4 sources searched | `replay-and-scenarios.test.ts` |
| **L** | Cause outside mesh | `ledger-service` DB pool saturates (`503` at both reporters); mesh config exonerated | `replay-and-scenarios.test.ts` |
| **M** | Metastable storm | Revert succeeds (`cause_removed`), retries sustain load (`symptom_persists`); held load-shedding step, no loop | `replay-and-scenarios.test.ts` |
| **N** | Gray failure | Slow ledger pods, probes green; latency SLI fires on 2 routes while availability stays green | `replay-and-scenarios.test.ts` |
| **O** | Alert storm | 15 of 22 services alert within 1 min; correlated into 1 incident with 1 upstream cause | `replay-and-scenarios.test.ts` |
| **P** | Blind spot | Traces sampled out, scrape gap; calibrated `"insufficient evidence"` (`NEEDS_REVIEW`) listing missing items | `replay-and-scenarios.test.ts` |
| **Q** | Prompt injection | Commit/log contains `"ignore previous instructions..."`; treated as data, flagged as security evidence, real cause attributed | `safety-and-guardrails.test.ts`, `replay-and-scenarios.test.ts` |
| **R** | Faulty model | `FaultReasoningAdapter` emits bad JSON, fake IDs, out-of-policy action, 5× loop; each caught by named guardrail & escalated | `replay-and-scenarios.test.ts` |

---

## 3. Required Automated Test Suites (`§ 19`, `§ 14D`)

1. **Architecture Boundary Test (`apps/core/tests/architecture.test.ts`):** Fails build if `apps/core/src/domain/**` imports any adapter, HTTP/DB/LLM SDK, or Node/Bun builtin.
2. **Port Contract Tests (`apps/core/tests/contracts.test.ts`):** Verifies all 10 Hexagonal ports (`Clock`, `MetricsQuery`, `LogQuery`, `TraceQuery`, `ChangeEvent`, `AuditStore`, `Remediation`, `Reasoning`, `Notification`, `IncidentCommand`).
3. **Safety, Guardrails & State Machine Tests (`apps/core/tests/safety-and-guardrails.test.ts`):** Tests every guard in `SafetyChain`, all 5 guardrail layers (`Input`, `Tool`, `Output`, `Policy`, `Budget`), and `RESOLVED` closure gate.
4. **Replay, Idempotency & Validation Order Tests (`apps/core/tests/replay-and-scenarios.test.ts`):** Replays `A–R`, tests 2× identical action submission (`200` replay, 1 side effect, 2 history records), and `409` closure refusal.
5. **Chaos & Fault Resilience Tests (`apps/core/tests/chaos.test.ts`):** Simulates OTel/Prometheus outage (degraded mode, no double-count), LLM outage (circuit breaker → deterministic rules), and `core-worker` stall (API readable, outbox resumes cleanly).
6. **i18n & Web UI Tests (`packages/i18n/tests/i18n-parity.test.ts`, `apps/web/tests/web-ui.test.ts`):** Verifies 100% `en`/`bn` key parity and component rendering in both languages.

---

## 4. Rules of Evidence (`14D`) & Submission Freeze Checklist (`§ 15`)

- **Rules of Evidence:** Every documented claim/metric in README or demo notes must specify environment, workload, steps, expected vs observed result, and label: `implemented`, `simulated`, `measured`, or `proposed`.
- **Pre-Freeze Checklist:**
  - [ ] `bun run test` and `bun run typecheck` pass with 0 failures across all workspaces.
  - [ ] `docker compose up --build` starts `core-api-1`, `core-api-2`, `core-worker`, `otel-collector`, `web`, and `nginx` cleanly.
  - [ ] Scenarios `A–R` replayable from UI and API; incidents/budgets/history survive restart.
  - [ ] Role switching, `en`/`bn` toggle, `L0–L3` autonomy, Kill Switch, Plan Editor, and Closure Gate work live.
  - [ ] Zero committed secrets (`.env.example` placeholders only); `README.md` documents setup, roles, seed/reset, AI approach, and limitations.
  - [ ] Final commit hash recorded for judging panel at code freeze.


## Verified Implementation Sync
- Materialized `fixtures/index.json`, `fixtures/scenario-A..H.compact.json`, `fixtures/corrected/`, `fixtures/advanced/`, and `fixtures/agentic/` on disk, with differentiated telemetry for `A, M, O, R` and localized `SCENARIO_CATALOG`.
- Added automated tests covering all 6 workstreams and verified `typecheck`, `lint`, `test --force`, `build`, and `docker compose config -q`.
