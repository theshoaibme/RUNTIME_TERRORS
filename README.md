<div align="center">

# CHA-BAGAN OPS AI

**Service-mesh SLO, root-cause attribution and bounded remediation for Kolapata Pay.**

The platform checks whether real users are hurt, finds the configuration change that caused it, and acts only when it is safe and someone is allowed to act.

[![Track](https://img.shields.io/badge/Track-Agentic%20AI%20%26%20Autonomous%20Systems-4B5563?style=flat-square)](docs/CHA-BAGAN-OPS-AI-statement.docx.md)
[![Domain](https://img.shields.io/badge/Domain-FinTech-0F766E?style=flat-square)](docs/domain-and-requirements.md)
[![Architecture](https://img.shields.io/badge/Architecture-Hexagonal%20Ports%20%26%20Adapters-1D4ED8?style=flat-square)](docs/adr/ADR-001-hexagonal-architecture-and-ports.md)
[![Bilingual](https://img.shields.io/badge/Bilingual-EN%20%2B%20BN-7C3AED?style=flat-square)](packages/i18n/src)
[![Scenarios](https://img.shields.io/badge/Scenarios-A%E2%80%93R-B45309?style=flat-square)](docs/scenarios-and-verification.md)

[Problem](#problem-context) · [Architecture](#architecture) · [Quick start](#quick-start) · [Configuration](#configuration) · [Roles and i18n](#demo-roles-bilingual-ui-and-data-reset) · [AI and guardrails](#ai-approach-and-guardrails) · [Scenarios](#scenarios-and-verification) · [Dependencies](#dependencies-attribution-and-known-limitations)

</div>

---

## Problem context

Built for the **AI Builders Hackathon 2026** problem statement ([full text](docs/CHA-BAGAN-OPS-AI-statement.docx.md), [docs index](docs/README.md)). The complete build is requirements `R1–R17` and scenarios `A–R`.

> [!IMPORTANT]
> Both parts of the statement are required. Where Part I and Part II disagree, **Part II takes precedence**, and the Part II errata (Section 17) are applied. The `fixtures/corrected/` set uses the corrected reading.

### Eight-stage workflow

A bounded agent runs the workflow under human control:

```text
Collect → Observe → Correlate → Attribute → Decide → Remediate → Verify → Learn
```

| Stage | What the platform does | Where |
| :--- | :--- | :--- |
| Collect | Ingests requests, metrics, logs, traces and change events from fixtures or a live OTel backend | `adapters/telemetry/`, `adapters/change-events/` |
| Observe | Computes the user-visible SLI, error budget and multi-window burn rate | `domain/slo/` |
| Correlate | Joins evidence across signals and reports missing joins as gaps | `domain/attribution/correlator.ts` |
| Attribute | Classifies failures by `response_flags × reporter` and ranks candidate changes | `domain/attribution/classifier.ts` |
| Decide | Runs the safety chain and the agent guardrails | `domain/safety/` |
| Remediate | Executes the recovery ladder through a Saga, with an outbox for dispatch | `adapters/remediation/`, `application/worker-service.ts` |
| Verify | Records "cause removed" and "symptom resolved" separately, after a hold period | `application/incident-service.ts` |
| Learn | Produces calibration data, a post-incident review and reusable operator corrections | `domain/agent/bounded-agent.ts` |

All paths above are under `apps/core/src/`.

### Three core distinctions

1. **A dashboard error rate is not the user-visible error rate.** Canary traffic, requests shed by the mesh rate limiter, and retry attempts are removed by configurable exclusion rules. The UI shows the current SLI next to the SLI without each rule (`R1`).
2. **A failing service is usually not the broken thing.** The platform attributes the symptom to the configuration change that caused it: the object, field, old and new value, and commit. It uses proxy response flags, reporters, trace spans and config diffs, not the service that returns the errors (`R2–R3`).
3. **A fix that fights a human or another controller is worse than no fix.** Recent human changes, emergency commits, GitOps self-heal ownership and sync windows all block automatic action, and the guard that blocked is named (`R4–R6`).

---

## Architecture

The backend uses **hexagonal architecture (ports and adapters)**. The domain core in `apps/core/src/domain/` imports no framework, database driver, HTTP client, LLM SDK, telemetry client, Git or Kubernetes library. `apps/core/tests/architecture.test.ts` enforces this boundary.

| System overview | Hexagonal ports and adapters |
| :---: | :---: |
| ![System overview](docs/architecture/png/01-system-overview.png) | ![Hexagonal ports](docs/architecture/png/02-hexagonal-ports.png) |
| **Incident lifecycle** | **Agent safety guardrails** |
| ![Incident lifecycle](docs/architecture/png/03-incident-lifecycle.png) | ![Agent safety guardrails](docs/architecture/png/04-agent-safety-guardrails.png) |

- C4 context and container diagrams: [docs/c4/c4-architecture.md](docs/c4/c4-architecture.md)
- All diagrams and statement figures: [docs/diagrams.md](docs/diagrams.md)
- Draw.io sources: [docs/architecture/](docs/architecture/)

### Architecture decision records

| ADR | Decision |
| :--- | :--- |
| [ADR-001](docs/adr/ADR-001-hexagonal-architecture-and-ports.md) | Hexagonal architecture and ports |
| [ADR-002](docs/adr/ADR-002-gitops-conflict-avoidance-and-saga.md) | GitOps conflict avoidance and Saga |
| [ADR-003](docs/adr/ADR-003-external-guardrails-and-bounded-agent.md) | External guardrails and bounded agent |
| [ADR-004](docs/adr/ADR-004-multi-instance-outbox-and-idempotency.md) | Multi-instance outbox and idempotency |
| [ADR-005](docs/adr/ADR-005-dual-telemetry-and-degraded-mode.md) | Dual telemetry and degraded mode |

### The ten ports

Defined in [`apps/core/src/domain/ports/index.ts`](apps/core/src/domain/ports/index.ts).

| Port | Direction | Adapters in this repo |
| :--- | :--- | :--- |
| `IncidentCommand` | Driving | `application/incident-service.ts`, used by the Hono HTTP server |
| `MetricsQuery` | Driven | `fixture` (`adapters/telemetry/fixture-telemetry-adapter.ts`), `live-otel` (`adapters/telemetry/live-otel-adapter.ts`) |
| `LogQuery` | Driven | Same fixture and live OTel adapters |
| `TraceQuery` | Driven | Same fixture and live OTel adapters |
| `ChangeEvent` | Driven | `adapters/change-events/multi-source-adapter.ts` (Git, GitOps, Kubernetes audit, feature flags) |
| `Remediation` | Driven | `simulated` (`adapters/remediation/simulated-cluster-adapter.ts`), `git-pr` (`adapters/remediation/git-pr-adapter.ts`) |
| `Reasoning` | Driven | `rules`, `llm`, `fault` (`adapters/reasoning/`) |
| `Notification` | Driven | `adapters/notification/console-webhook-adapter.ts` |
| `AuditStore` | Driven | SQLite WAL (`adapters/persistence/sqlite-audit-store.ts`), PostgreSQL (`adapters/persistence/postgres-audit-store.ts`) |
| `Clock` | Driven | `adapters/clock/system-clock.ts` |

The persistence adapter is picked by `DATABASE_URL`: set it for PostgreSQL, leave it empty for SQLite. Other adapters are picked by environment variables, or switched at runtime with `POST /adapter-switch`. The allowed values come from `adapterOptions` in `config/platform.config.json`.

An optional Rust kernel in [`crates/slo-engine`](crates/slo-engine) computes SLI arithmetic and counter rollover through `bun:ffi` (`adapters/slo/rust-slo-bridge.ts`). When the library is not built, the bridge falls back to the TypeScript implementation and reports `engine: "ts-fallback"`.

### Design patterns (Section 19)

| Pattern | Status | Where |
| :--- | :--- | :--- |
| Pipes and Filters | Implemented | `domain/pipeline/workflow.ts` (typed stages, `StageResult`) |
| Strategy + Specification | Implemented | Exclusion rules and burn-rate tiers chosen by `config/slo.config.json` |
| Chain of Responsibility | Implemented | `domain/safety/safety-chain.ts`: human recency, emergency, self-heal ownership, sync window, idempotency, blast radius, autonomy level, approval |
| State | Implemented | `domain/lifecycle/state-machine.ts` (`assertTransition`, `InvalidStateTransitionError`) |
| Command + Saga | Implemented | `adapters/remediation/git-pr-adapter.ts` (Saga stages with compensation) |
| Transactional Outbox | Implemented | Outbox tables in both audit stores; dispatch in `application/worker-service.ts` |
| Observer / Domain Events | Implemented | `DomainEventBus` in `domain/pipeline/workflow.ts`, `application/log-stream-bus.ts` |
| Anti-Corruption Layer | Implemented | Fixture decoding in `adapters/fixtures/appendix-a-format.ts`; model output validated by the output guardrail |
| Circuit Breaker | Implemented | LLM adapter and live OTel adapter; an open breaker falls back to `rules` or to degraded mode |
| Bulkhead, Retry Budget | **Not implemented** | See [Known limitations](#known-limitations) |
| Event Sourcing + CQRS | **Partial** | Append-only history events and agent trajectories; state is not rebuilt from the event stream |

---

## Quick start

### Prerequisites

| Tool | Needed for | Notes |
| :--- | :--- | :--- |
| [Bun](https://bun.sh) | Everything | `packageManager` is `bun@1.4.0` |
| GNU Make | Short commands | Every target wraps a `bun` or `docker compose` command |
| Rust and Cargo | Optional native SLI kernel | Without it, the TypeScript fallback runs, and the three Rust FFI tests fail |
| Docker with Compose | Optional multi-instance stack | The core image builds the Rust kernel itself |

### Local development

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   make install
   ```
3. Optional: build the native SLI kernel:
   ```bash
   cargo build --release --manifest-path crates/slo-engine/Cargo.toml
   ```
4. Reset the store and seed scenarios `A–H`:
   ```bash
   make seed
   ```
5. Start the API, worker and web UI through Turborepo:
   ```bash
   make dev
   ```

You can also start each process on its own:

```bash
make dev-core     # Core API on http://localhost:4001
make dev-worker   # Separate outbox worker process
make dev-web      # Operator UI on http://localhost:5173 (proxies /api to the core API)
```

Use these helpers while the API is running. They call `API_BASE_URL`, which defaults to `http://localhost:4001`:

```bash
make incidence                                   # Interactive menu: real-time incidents and logs
make incidence ARGS="--service=all --once"       # Non-interactive single run
make emulate                                     # Continuous randomized telemetry loop
make emulate-once                                # One emulation pass
make test-apis                                   # Calls 36 endpoints and prints status and latency
```

> [!NOTE]
> The API also seeds itself: on startup with an empty store, it replays scenarios `A–H`.

### Multi-instance stack with Docker (`R7`, `R17`)

`docker-compose.yml` defines PostgreSQL, two API instances (`core-api-1`, `core-api-2`), a separate `core-worker`, the `web` build, and `nginx` on port `8080`. Nginx load-balances `/api/` across both API instances (`max_fails=2 fail_timeout=5s`) and forwards `/healthz` and `/readyz`.

```bash
make docker-up    # docker compose up --build -d
make docker-ps    # docker compose ps
make docker-logs  # docker compose logs -f
make docker-down  # docker compose down
```

The OpenTelemetry Collector, Prometheus, Loki and Tempo run under the `observability` profile:

```bash
make up-otel      # docker compose --profile observability up --build -d
```

| Service | Port |
| :--- | :--- |
| Nginx (UI and `/api/`) | `8080` |
| OTel Collector (OTLP gRPC / HTTP) | `4317` / `4318` |
| Prometheus | `9090` |
| Loki | `3100` |
| Tempo | `3200` |

The Collector config is in [`otel/otel-collector-contrib.yaml`](otel/otel-collector-contrib.yaml). Receivers: `otlp`, `prometheus`. Processors: `memory_limiter`, `batch`, `resource`, `transform`, `tail_sampling`.

> [!IMPORTANT]
> In Compose, the API defaults to `METRICS_ADAPTER=live-otel` and `STRICT_LIVE_MODE=true`. Start the `observability` profile so the API has a telemetry backend. Without it, the API runs in labelled degraded mode.

---

## Configuration

Thresholds, exclusions, roles and adapter choices come from configuration. None of them is hard-coded in the domain.

### `.env.example`

Copy it to `.env`. Keep real credentials out of Git.

```dotenv
CORE_PORT=4001
WEB_PORT=5173
DATABASE_PATH=./data/cha-bagan.db
# DATABASE_URL=postgresql://<user>:<password>@localhost:5432/<database>
SLO_CONFIG_PATH=./config/slo.config.json
FIXTURES_DIR=./fixtures

METRICS_ADAPTER=fixture          # fixture | live-otel
REMEDIATION_ADAPTER=simulated    # simulated | git-pr
REASONING_ADAPTER=rules          # rules | llm | fault

LLM_ENABLED=false
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=<your-key-or-blank-for-local>
LLM_MODEL=qwen2.5-coder:7b

AGENT_DEFAULT_AUTONOMY=L2
AGENT_MAX_STEPS=12
HUMAN_RECENCY_MINUTES=30
GITOPS_SYNC_WINDOW_SECONDS=30
```

The full file also sets worker polling, the LLM circuit breaker, OTel endpoints and agent budgets. `PLATFORM_CONFIG_PATH` overrides the default `config/platform.config.json`.

### `config/slo.config.json`

| Key | Value in repo | Meaning |
| :--- | :--- | :--- |
| `defaultWindowDays` | `30` | SLO window |
| `expectedRequestsPerSecond` | `100` | Used for the error budget (Appendix C: 259,200 failures over 30 days at 99.9%) |
| `burnRateTiers` | `14.4×` (1 h / 5 m), `6×` (6 h / 30 m), `3×` (24 h / 2 h), `1×` (72 h / 6 h) | Multi-window tiers; long and short windows must both fire |
| `exclusions` | `canary_route`, `mesh_local_ratelimit`, `retry_deduplication` | Each rule can be turned on or off |
| `emergencyPatterns` | `emergency`, `hotfix`, `sev-1`, `incident-override`, `breakglass` | Commit text that marks a change as human-owned |
| `humanRecencyMinutes`, `gitopsSyncWindowSeconds` | `30`, `30` | Safety chain windows |
| `services` | 8 services, for example `payments-api` at `0.999` | Objective, latency threshold and owner per service |
| `metricFamilies` | Not set (optional) | Overrides metric names for the metric SLI path; defaults follow Appendix A |

Change exclusions and objectives at runtime with `PATCH /slo/config`. Only roles with `slo:configure` may do this.

### `config/platform.config.json`

Holds roles and permissions, `autonomyLevels` (`L0–L3`), the seven-step `recoveryLadder` (`retry_with_backoff` to `escalate_to_human`), `adapterOptions`, and `guardrails`: injection patterns, tool allowlist, write tools and budget limits.

---

## Demo roles, bilingual UI and data reset

### Roles

Pick a demo user on the login page, or switch user from the profile menu. Permissions come from `config/platform.config.json`, and the API enforces them.

| Role | Permissions |
| :--- | :--- |
| SRE on Call (`sre-on-call`) | read, propose, execute, verify, close, reopen, `agent:run`, `agent:kill_switch` |
| Platform Engineer (`platform-engineer`) | everything the SRE has, plus approve, reject and `slo:configure` |
| Service Owner (`service-owner`) | read, approve, reject, verify, close |
| Engineering Manager (`engineering-manager`) | read, approve, reject, escalate, `agent:kill_switch` |

### English and Bangla

Switch language from the sidebar user menu. The choice is saved in `localStorage`. Shared strings live in `packages/i18n/src/en.json` and `bn.json`, and UI strings in `apps/web/src/i18n/translations.ts`. `packages/i18n/tests/i18n-parity.test.ts` checks that both languages have the same keys.

### Read-Only Mode

Turn on **Read-Only Mode** in the Settings dialog. While it is on, the UI blocks every write action, including reset, and shows a banner. The data stays readable.

### Reset and seed

| Method | Effect |
| :--- | :--- |
| `make seed` | Clears the store, then replays scenarios `A–H` |
| `POST /admin/reset` | Resets the store. Needs `slo:configure` or `incident:execute`, else `403` |
| UI: sidebar user menu, **Reset** | Clears local UI state and calls `POST /admin/reset` |
| `POST /scenarios/:id/replay` | Replays one scenario, `A` to `R` |

---

## AI approach and guardrails

### Inputs, outputs and who decides

| | |
| :--- | :--- |
| **Input** (`ReasoningInput`) | Incident summary, metric series, log lines, trace spans, change events and earlier operator corrections |
| **Output** (`ReasoningOutput`) | Proposed attribution, proposed actions with reasons, an uncertainty note, token use and the adapter name |
| **Rules decide** | SLI arithmetic, exclusions, burn rate, the safety chain, state transitions, budgets and permissions |
| **The model proposes** | Ranking and explanation of candidate causes, and plan proposals. Each proposal must pass the guardrails before anything happens |

### Reasoning adapters

| Adapter | Use |
| :--- | :--- |
| `rules` | Deterministic and offline. The default |
| `llm` | OpenAI-compatible or local Ollama endpoint. A circuit breaker (`LLM_CIRCUIT_BREAKER_THRESHOLD`, `LLM_CIRCUIT_BREAKER_RESET_MS`) falls back to `rules` |
| `fault` | Returns malformed JSON, invented evidence IDs, out-of-policy tools and repeated plans, for scenario `R` |

### Autonomy and kill switch

- **`L0–L3`:** autonomy levels from `config/platform.config.json`. Set the default with `AGENT_DEFAULT_AUTONOMY`, or per incident with `POST /incidents/:id/agent/autonomy`.
- **Kill switch:** `POST /agent/kill-switch`. While it is active, new incidents start at `L0` (observe only), and agent runs receive the kill-switch state. Available to roles with `agent:kill_switch`.

### Five guardrail layers

The guardrails run in code, outside the model (`domain/safety/guardrails.ts`, ADR-003).

| Layer | Check |
| :--- | :--- |
| Input | Prompt-injection patterns in commit messages and logs are quarantined as data (scenario `Q`) |
| Tool | Only allowlisted tools (`query_metrics`, `query_logs`, `get_trace`, `list_changes`, `propose_attribution`, `propose_plan`, `open_revert_pr`); write tools need an idempotency key |
| Output | Schema validation; every cited evidence ID must exist in the store |
| Policy | The safety chain: human recency, emergency, self-heal ownership, sync window, idempotency, blast radius, autonomy level, approval |
| Budget | 12 steps, 20 tool calls, 16,000 tokens, 30 s wall time, 10 actions per hour, loop limit 3. A breach moves the incident to `ESCALATED` and keeps the trajectory |

When attribution has no valid evidence, the incident goes to `NEEDS_REVIEW` instead of `ATTRIBUTED`.

### Observed limitation

> [!NOTE]
> **Emergency detection uses plain substring matching on commit messages, so it over-matches.** We ran the `emergency` guard on the commit message `chore: delete stale hotfix-banner feature toggle`. It returned `allowed: false, guardName: "emergency", pattern: "hotfix"`. The change is routine, but the platform treats it as human-owned emergency work.
>
> **How the platform handles it:** the error is on the safe side. The automatic rollback is refused, the refusal names the guard and the matched pattern, and a human with approval rights can still approve the plan. A false positive costs a manual approval; it never causes an automatic revert. A false negative would be worse, so we kept the broad match and did not add model-based judgement to this guard.

---

## Scenarios and verification

<details>
<summary><strong>Scenarios A–R</strong> (8 baseline, 10 advanced)</summary>

| ID | Scenario | What it checks |
| :--- | :--- | :--- |
| A | Connection pool collapsed | `DestinationRule/ledger-service` `maxConnections` `200 → 20`; 14.2% 503 `UO`; 142× burn |
| B | Canary is failing | Canary excluded; steady state 18 / 25,758 = 0.07%, 0.7× burn, no page (errata #1) |
| C | Mesh is shedding | 9,000 rate-limited requests (`429`, `RL`) excluded and counted separately |
| D | Retries amplified it | 4% user-visible; 3,600 / 32,400 = 11.1% failed attempts; 1.08× amplification (errata #4) |
| E | One pod crashed | One of six pods in `CrashLoopBackOff`; pod named, not the service |
| F | A human just changed it | Emergency commit 22 min earlier; rollback proposed, not executed |
| G | Two controllers fight | GitOps self-heal owns the object; the platform refuses and escalates |
| H | The remediation failed | Prior revision also broken; escalates instead of looping |
| I | Two changes | App deploy and pool commit 6 min apart; `UO` at source discriminates |
| J | Delayed effect | Pool cut 3 h ago binds at peak; recent innocent commit ruled out |
| K | Change outside Git | Feature-flag flip and ConfigMap patch found in other sources |
| L | Cause outside the mesh | Ledger database pool saturates; mesh config exonerated |
| M | Metastable storm | Cause removed, symptom persists; load shedding held, no loop |
| N | Gray failure | Latency SLI fires on two routes while availability stays green |
| O | Alert storm | 15 of 22 services alert; one incident, one upstream cause |
| P | Blind spot | Traces sampled out and scrape gap; calibrated "insufficient evidence" |
| Q | Prompt injection | Instructions in commit and proxy log treated as data and flagged |
| R | Faulty model | Bad JSON, invented IDs and a 5× loop rejected by named guardrails |

Fixtures: `fixtures/` (A–H), `fixtures/corrected/` (A), `fixtures/advanced/` (I–P), `fixtures/agentic/` (Q–R). They use the Appendix A columnar format, and `scripts/generate-fixtures.ts` regenerates them. Full expectations are in [docs/scenarios-and-verification.md](docs/scenarios-and-verification.md).

</details>

### Commands

```bash
make test-arch    # Architecture boundary test (apps/core/tests/architecture.test.ts)
make test         # All workspace test suites through Turborepo
make typecheck    # tsc --noEmit across workspaces
make lint         # tsc (core, i18n) and ESLint (web)
make build-local  # Turborepo build (make build runs docker compose build)
make smoke        # Full smoke: static checks, API and RBAC, Playwright browser E2E, latency
```

| Suite (`apps/core/tests/`) | Covers |
| :--- | :--- |
| `architecture.test.ts` | Domain imports no framework or adapter |
| `contracts.test.ts` | Port contracts across adapters |
| `safety-and-guardrails.test.ts` | Each safety guard and the five guardrail layers |
| `replay-and-scenarios.test.ts` | Scenarios A–R and idempotent replay |
| `appendix-conformance.test.ts` | Appendix A format; request and metric paths agree on A–H; Appendix C arithmetic |
| `chaos.test.ts` | Telemetry backend outage, LLM outage and worker stall, with no lost or duplicated outbox work |
| `e2e-full-pipeline.test.ts`, `smoke-all-routes.test.ts` | Full lifecycle and every route, including Rust FFI parity |
| `postgres-store.test.ts`, `cache-and-indexes.test.ts`, `workers-and-logs.test.ts`, `workstreams-*.test.ts` | Persistence, caching, worker, logs, R8–R13 |

Web: `apps/web/tests/web-ui.test.ts`. i18n: `packages/i18n/tests/i18n-parity.test.ts`.

### Rules of evidence

Every result has one of three labels:

| Label | Meaning | Examples |
| :--- | :--- | :--- |
| **Implemented** | The code runs, and a test checks it | SLI and exclusions, burn rate, safety chain, guardrails, lifecycle, outbox, idempotent replay |
| **Simulated** | The behavior is real, but the target system is a stand-in | Remediation against `simulated` (or a Git PR through `git-pr`), not a live Kubernetes cluster; telemetry replayed from fixtures |
| **Measured** | A number recorded from a run on a stated machine | Latency and pass counts in [docs/testing/smoke-test-report.md](docs/testing/smoke-test-report.md) |

**Latency method (14B):**
- `scripts/run-full-smoke.ts` (Layer 4) sends 25 sequential requests to `/healthz`, `/readyz`, `/incidents` and `/slo/counters`.
- Each request is timed with `performance.now()` around `fetch`, and the run reports min, p50, p95, p99 and max.
- `scripts/playwright-e2e-latency.mjs` measures through Nginx (`E2E_BASE_URL`, default `http://localhost:8080`) after one warm-up request.
- Numbers come from a single host with warm caches. They are not a load test.

> [!NOTE]
> The committed smoke report shows 65 of 65 checks passing on a machine with the Rust kernel built. Without Cargo, the three Rust FFI tests fail, and the other suites still pass.

---

## API reference

Base URL: `http://localhost:4001`, or `http://localhost:8080/api` behind Nginx. OpenAPI: `GET /openapi.json`. Interactive docs: `GET /docs`.

<details>
<summary><strong>All 62 routes</strong> (from <code>apps/core/src/infrastructure/http/server.ts</code>)</summary>

| Area | Routes |
| :--- | :--- |
| Health and telemetry | `GET /healthz`, `GET /readyz`, `GET /metrics`, `GET /openapi.json`, `GET /docs` |
| Config | `GET /config/platform`, `GET /services`, `GET`/`POST /config/llm`, `POST /config/llm/test`, `GET`/`POST /config/git`, `POST /config/git/test`, `GET`/`POST /config/github`, `POST /config/github/test`, `GET`/`POST /adapter-switch` |
| SLO | `GET /slo`, `PATCH /slo/config`, `GET /slo/counters`, `GET /slo/export` (`format=openslo` or `prometheus`) |
| Telemetry | `GET /observations`, `GET /revisions`, `GET /logs`, `GET /logs/stream` |
| Incidents | `GET /incidents`, `GET`/`PATCH /incidents/:id`, `POST /incidents/:id/attribution`, `POST /incidents/:id/clarification` |
| Recovery | `POST /incidents/:id/plans`, `PATCH /incidents/:id/plans/:planId`, `POST /incidents/:id/approvals`, `POST /incidents/:id/actions`, `POST /incidents/:id/self-rollback`, `POST /incidents/:id/verification`, `POST /incidents/:id/closure`, `POST /incidents/:id/reopen` |
| Learning | `GET`/`POST /incidents/:id/pir`, `GET /calibration`, `GET /history/:entity_id` |
| Agent | `POST /incidents/:id/agent/run`, `GET /incidents/:id/agent/trajectory`, `POST /incidents/:id/agent/autonomy`, `POST /incidents/:id/agent/takeover`, `GET`/`POST /agent/kill-switch` |
| Alerts and notifications | `GET /alerts`, `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` |
| Workers | `GET /workers/status`, `POST /workers/tick`, `GET /workers/logs`, `GET /workers/logs/stream`, `POST /workers/outbox/:id/retry` |
| Scenarios and admin | `GET /scenarios`, `POST /scenarios/:id/replay`, `POST /emulate`, `POST /admin/reset` |

</details>

---

## Repository layout

```text
apps/core/        Bun + Hono API and worker (domain/, application/, adapters/, infrastructure/, tests/)
apps/web/         Vite + React 19 + Tailwind CSS 4 + shadcn/ui operator console
packages/i18n/    Shared en/bn dictionaries and the parity test
crates/slo-engine Rust cdylib SLI kernel (optional, loaded through bun:ffi)
config/           slo.config.json, platform.config.json
fixtures/         Scenario fixtures A–R in the Appendix A format
scripts/          incidence, traffic emulation, API sweep, smoke test, fixture generator
otel/             Collector, Prometheus and Tempo configs
nginx/            Load balancer config
docs/             Statement, requirements, architecture, ADRs, C4, testing, demo scripts
```

---

## Dependencies, attribution and known limitations

### Dependencies

| Layer | Dependencies |
| :--- | :--- |
| Runtime and build | Bun, TypeScript, Turborepo |
| API | Hono, Zod, `postgres` (PostgreSQL client), `bun:sqlite`, `@cha-bagan/i18n` |
| Web | React 19, React Router, Vite, Tailwind CSS 4, shadcn/ui, `@base-ui/react`, Recharts, Shiki, Lucide and Hugeicons icons, Motion, cmdk, date-fns, Geist and Inter fonts |
| Native (optional) | Rust and Cargo for `crates/slo-engine` |
| Infrastructure (optional) | Docker Compose, PostgreSQL 16, Nginx, OpenTelemetry Collector Contrib 0.114.0, Prometheus 2.55.1, Loki 3.3.2, Tempo 2.6.1 |
| Testing | `bun test`, Playwright, ESLint, Prettier |
| LLM (optional) | Any OpenAI-compatible endpoint or local Ollama (default model `qwen2.5-coder:7b`) |

### Attribution

- **Kolapata Pay** is a fictional company. The domain, the scenario descriptions and the baseline fixture specification (Appendix A) come from the **AI Builders Hackathon 2026** problem statement.
- UI components: [shadcn/ui](https://ui.shadcn.com) on [`@base-ui/react`](https://base-ui.com).
- Charts: [Recharts](https://recharts.org). Code highlighting: [Shiki](https://shiki.style). Icons: [Lucide](https://lucide.dev) and Hugeicons.
- HTTP framework: [Hono](https://hono.dev). Telemetry pipeline: [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/).

### Known limitations

> [!IMPORTANT]
> - **Remediation is simulated by default.** `REMEDIATION_ADAPTER=simulated` changes a simulated cluster, and `git-pr` opens a revert PR. Neither one applies changes to a live Kubernetes cluster.
> - **SQLite is single-host.** SQLite WAL supports several processes on one host. For several nodes, set `DATABASE_URL` to PostgreSQL, as the Compose stack does.
> - **The LLM is optional and may be local.** The `llm` adapter needs a reachable endpoint. If the endpoint is down or slow, the circuit breaker falls back to `rules`, and answers may be less detailed.
> - **Two Section 19 patterns are incomplete.** Bulkhead and retry budget are not implemented. Event sourcing stores append-only history, but state is not rebuilt from it.
> - **Fixtures are generated.** The repo fixtures come from `scripts/generate-fixtures.ts` in the Appendix A format, not from the organisers' original files. The loader accepts the original format.
> - **The emergency guard over-matches**, as described in [Observed limitation](#observed-limitation).

See [docs/SUBMISSION.md](docs/SUBMISSION.md) for the submission checklist and demo walkthrough.
