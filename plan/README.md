# CHA-BAGAN OPS AI — Master Implementation Plan

**Workspace:** `/Users/theshoaibme/Desktop/RUNTIME_TERRORS`  
**Authoritative Specifications:** [`docs/README.md`](../docs/README.md), [`docs/domain-and-requirements.md`](../docs/domain-and-requirements.md), [`docs/system-architecture.md`](../docs/system-architecture.md), [`docs/backend.md`](../docs/backend.md), [`docs/frontend.md`](../docs/frontend.md), [`docs/scenarios-and-verification.md`](../docs/scenarios-and-verification.md), [`docs/diagrams.md`](../docs/diagrams.md), [`docs/adr/`](../docs/adr/), [`docs/c4/c4-architecture.md`](../docs/c4/c4-architecture.md), and [`AGENTS.md`](../AGENTS.md).

---

## 1. Mission & Precedence Rules

Build **CHA-BAGAN OPS AI**, a service-mesh incident platform for the fictional **Kolapata Pay** domain that:
1. Decides whether an SLO is actually burning (or if canary/rate-limit/retry noise is distorting the dashboard).
2. Attributes the failure to a specific control-plane object, field, value transition, and change event with concrete evidence.
3. Proposes a safe recovery action from an ordered ladder and refuses to act when a human or a second controller (e.g., GitOps self-heal) already owns the outcome.

### Governing Precedence
- **Part II (`R1–R17`, Scenarios `A–R`) takes precedence over Part I (`R1–R6`, Scenarios `A–H`)** wherever they overlap, including Part II Section 17 Errata (`fixtures/corrected/`).
- **Sections `14A–14D`** are stretch scope except where Part II makes them mandatory: **`R13`** requires the three `14B` alerts, and **`R17`** requires `14A`'s multi-instance load-balanced API + separate worker + shared store.
- **Time Zone Convention:** Store all timestamps normalized to **UTC**; display all UI and operator timestamps in **Bangladesh Standard Time (`UTC+6` / `Asia/Dhaka`)**.
- **Zero Hardcoding & Bilingual i18n:** Zero hardcoded user-facing text (100% `en` + `bn` key parity in `@cha-bagan/i18n`), zero hardcoded SLO thresholds/exclusions/IDs/scenario outcomes.

---

## 2. Plan Directory Structure (Separate Detailed Plans)

| Plan File | Scope & Responsibilities | Primary Spec References |
| :--- | :--- | :--- |
| [01-domain-and-slo-engine.md](./01-domain-and-slo-engine.md) | Kolapata Pay domain model, 3 core decisions, `R1` & `R8` SLI/exclusions/4-tier burn-rate ladder, 72h 1-min counters, latency & per-merchant SLIs, low-traffic guard, Part I errata, config-driven rules | `domain-and-requirements.md`, `config/slo.config.json` |
| [02-hexagonal-architecture-and-patterns.md](./02-hexagonal-architecture-and-patterns.md) | Hexagonal Ports & Adapters (10 ports), adapter swappability, 10 mandatory design patterns, 5 ADRs, C4 Context & Container architecture, boundary enforcement | `system-architecture.md`, `docs/adr/*`, `docs/c4/*` |
| [03-backend-lifecycle-and-api.md](./03-backend-lifecycle-and-api.md) | Identity/deduplication/recurrence policy, 10-state lifecycle state machine, 9 core data records & `CFG-014`, 14 REST endpoints, strict 5-step validation order, `409` conflict semantics, SQLite WAL & Outbox worker | `backend.md`, `apps/core` |
| [04-attribution-correlator-and-remediation.md](./04-attribution-correlator-and-remediation.md) | `R2`, `R3`, `R4`, `R5`, `R6`, `R9`, `R10`, `R11`, `R12`, `R14`: query correlation, `response_flags × reporter`, 4-source change events, blast radius & amplification, 7-level recovery ladder, 8-step safety chain, GitOps Saga, verification & learning loop | `domain-and-requirements.md`, `backend.md`, `system-architecture.md` |
| [05-bounded-agent-and-guardrails.md](./05-bounded-agent-and-guardrails.md) | AI integration (`§ 7`), Bounded Agent (`R15`, `L0–L3`, 7 allowlisted tools, trajectory store), 5 External Guardrail Layers (`R16`: Input, Tool, Output, Policy, Budget), Fault adapter & circuit-breaker fallback | `backend.md` (§ 5), `config/platform.config.json` |
| [06-frontend-operator-ui-and-i18n.md](./06-frontend-operator-ui-and-i18n.md) | 4 target user roles, 5 core operator views, Bounded Agent UI controls (Trajectory, `L0–L3`, Kill Switch, Plan Editor, Take Over, Closure Gate), `14B` live observability & 3 alerts, `14C` degraded mode, `en`/`bn` i18n, strict `shadcn/ui` rules | `frontend.md`, `AGENTS.md`, `apps/web`, `packages/i18n` |
| [07-telemetry-multi-instance-and-infra.md](./07-telemetry-multi-instance-and-infra.md) | `R7` OTel Collector pipeline, `R13` self-telemetry & 3 alerts, `R17` multi-instance API (`core-api-1`, `core-api-2`), separate `core-worker`, `nginx` LB (`/healthz`, `/readyz`), Docker Compose, `14C` failover/fail-closed | `system-architecture.md`, `docker-compose.yml`, `otel/`, `nginx/` |
| [08-scenarios-testing-and-submission.md](./08-scenarios-testing-and-submission.md) | Scenarios `A–H` (baseline) & `I–R` (advanced), compact fixture replay, 5 required test suites (Arch, Contract, Unit/Safety, Replay/Idempotency, Chaos), Rules of Evidence (`14D`), Hackathon deliverables & freeze checklist (`§ 15`) | `scenarios-and-verification.md`, `apps/core/tests/`, `apps/web/tests/` |

---

## 3. Repository Monorepo Layout & Current Implementation Baseline

The workspace is a **Bun + Turborepo** monorepo (`package.json`):
- `apps/core` (`@cha-bagan/core`) — Hexagonal domain core, application services, Hono HTTP API, background worker, and adapters (`sqlite-audit-store`, `fixture-telemetry-adapter`, `live-otel-adapter`, `multi-source-adapter`, `simulated-cluster-adapter`, `git-pr-adapter`, `rules-reasoning-adapter`, `llm-reasoning-adapter`, `fault-reasoning-adapter`, `console-webhook-adapter`, `system-clock`).
- `apps/web` (`@cha-bagan/web`) — React + Vite + Tailwind + `shadcn/ui` primitives operator dashboard with split single-purpose components.
- `packages/i18n` (`@cha-bagan/i18n`) — Bilingual `en.json` and `bn.json` translation dictionaries with automated parity test.
- `config/` — Externalized `slo.config.json` and `platform.config.json` (zero hardcoded thresholds or guardrails).
- `otel/` & `nginx/` & `docker-compose.yml` — OTel Collector Contrib config, Nginx load balancer, and multi-instance container orchestration.

### Baseline Verification Snapshot
- `bun run test --force`: `@cha-bagan/web` (4 pass / 1 file), `@cha-bagan/i18n` (1 pass / 1 file), and `@cha-bagan/core` (29+ pass / 0 fail across 6+ test files, including `workstreams-verification.test.ts` and full-stack workstream tests).
- `bun run typecheck`, `bun run lint`, `bun run build`, and `docker compose config -q`: 0 errors across all 3 packages (`@cha-bagan/core`, `@cha-bagan/i18n`, `@cha-bagan/web`) and container orchestration.
- Materialized `fixtures/` on disk (`index.json`, `scenario-A..H.compact.json`, `corrected/`, `advanced/`, `agentic/`) and live OTel backends (`prometheus`, `loki`, `tempo`) wired via `otel/otel-collector-contrib.yaml`.

---

## 4. Phased Execution & Hardening Roadmap

| Phase | Focus | Key Deliverables |
| :--- | :--- | :--- |
| **Phase 1** | Foundation & Config | Monorepo, `@cha-bagan/i18n` (`en`+`bn` parity), `config/slo.config.json`, `config/platform.config.json`, domain types |
| **Phase 2** | Domain Core & SLO Engine | Pure domain core (`R1`, `R8`, `R2–R6`, `R10–R12`, `R14–R16`), architecture boundary test |
| **Phase 3** | Ports, Adapters & Persistence | 10 ports + fixture/live/fault adapters, SQLite WAL audit store, transactional outbox, 5 ADRs, C4 diagrams |
| **Phase 4** | API, Worker & Multi-Instance | Hono REST API (14 endpoints, 5-step validation), separate worker, `core-api-1`/`core-api-2` + Nginx + OTel Collector |
| **Phase 5** | Operator UI & Agent Controls | Role switcher, 5 core views, bounded agent controls (trajectory, kill switch, plan editor, takeover), `14B` alerts, `en`/`bn` UI |
| **Phase 6** | Verification & Demo Freeze | Scenarios `A–R` replay, chaos/contract/safety tests, `14D` evidence labeling, README & commit freeze check |
