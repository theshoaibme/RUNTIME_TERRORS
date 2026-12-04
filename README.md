# CHA-BAGAN OPS AI

**Service-Mesh SLO, Root-Cause Attribution & Bounded Remediation Platform for Kolapata Pay (`R1–R17`, Scenarios `A–R`)**

CHA-BAGAN OPS AI is a production-shaped incident engineering platform built for the **AI Builders Hackathon 2026** (FinTech track). It determines whether an SLO is genuinely burning for end users, attributes failures to exact service-mesh configuration diffs or commits, enforces a deterministic safety chain before remediation, and runs a bounded AI agent protected by five external guardrail layers.

### Three Core Engineering Distinctions

1. **A dashboard error rate is not the user-visible error rate** — Excludes canary noise, mesh rate-limit shedding, and retry duplicates dynamically (`R1`), showing `Current SLI` side-by-side with `SLI Without Rule`.
2. **A failing service is usually not the broken thing** — Correlates proxy `response_flags × reporter`, trace spans, and GitOps config diffs (`R2–R3`) instead of blaming downstream victims.
3. **A fix that fights another controller is worse than no fix** — Enforces human-recency, emergency commit locks, GitOps sync windows, and idempotency before any action executes (`R4–R6`).

---

## Architecture & Visual Diagrams

The backend follows **Hexagonal Architecture (Ports & Adapters)** so domain logic (`apps/core/src/domain/`) remains 100% free of HTTP, database, LLM SDK, or Kubernetes imports.

| System Overview | Hexagonal Ports & Adapters |
| :---: | :---: |
| ![System Overview](docs/architecture/png/01-system-overview.png) | ![Hexagonal Ports](docs/architecture/png/02-hexagonal-ports.png) |

| Incident Lifecycle (10-State Machine) | Bounded Agent & 5 Guardrail Layers |
| :---: | :---: |
| ![Incident Lifecycle](docs/architecture/png/03-incident-lifecycle.png) | ![Agent Safety Guardrails](docs/architecture/png/04-agent-safety-guardrails.png) |

- **Full-Resolution Diagrams & Statement Figures:** [docs/diagrams.md](docs/diagrams.md) and [docs/architecture/](docs/architecture/)
- **C4 Context & Container Diagrams:** [docs/c4/c4-architecture.md](docs/c4/c4-architecture.md)
- **Architecture Decision Records (`ADR-001` – `ADR-005`):** [docs/adr/](docs/adr/)

---

## Repository Structure

```text
.
├── apps/
│   ├── core/                     # Bun + Hono Hexagonal Backend & separate outbox worker
│   │   ├── src/domain/           # Pure domain core (SLO, attribution, safety chain, guardrails)
│   │   ├── src/application/      # Use-case orchestration (incident-service, worker-service, log-stream-bus)
│   │   ├── src/adapters/         # Swappable adapters (Postgres, SQLite, Live OTel, Rust FFI bridge, LLM/Rules)
│   │   ├── src/infrastructure/   # Hono HTTP server, OpenAPI, OTel metrics, config loader
│   │   └── tests/                # Architecture, contract, safety, replay, smoke, E2E & chaos tests
│   └── web/                      # Vite + React + TypeScript + Tailwind + shadcn/ui Console
│       └── src/                  # Bilingual (en/bn) operator views & live polling
├── crates/
│   └── slo-engine/               # Rust cdylib native FFI kernel (SLI, batch aggregation, rollover eval)
├── scripts/
│   ├── incidence.sh              # Interactive high-traffic real-time incident & log generator (`make incidence`)
│   ├── live-traffic-sim.sh       # Automated live telemetry loop (`make emulate`)
│   └── hit-all-apis.sh           # Full 36-endpoint live API smoke runner (`make test-apis`)
├── packages/
│   └── i18n/                     # Shared English (en.json) & Bangla (bn.json) dictionaries
├── config/
│   ├── slo.config.json           # Externalized SLO objectives, windows, burn-rate tiers, exclusions
│   └── platform.config.json      # Roles, permissions, scenario metadata, UI/API defaults
├── docs/
│   ├── README.md                 # Documentation index & Part I/II precedence rules
│   ├── SUBMISSION.md             # Hackathon submission guide & readiness checklist
│   ├── domain-and-requirements.md
│   ├── system-architecture.md
│   ├── backend.md
│   ├── frontend.md
│   ├── scenarios-and-verification.md
│   ├── diagrams.md
│   ├── adr/                      # ADR-001 through ADR-005
│   ├── c4/                       # C4 Context & Container diagrams
│   └── architecture/             # Draw.io sources & full-res PNG diagrams
├── nginx/                        # Load-balanced reverse proxy config for multi-instance R17
├── otel/                         # OpenTelemetry Collector config
├── docker-compose.yml            # Multi-instance stack (core-api-1, core-api-2, worker, web, nginx, otel)
├── Makefile                      # Unified dev, seed, test, build, and Docker commands
└── .env.example                  # Environment template (no real credentials)
```

---

## Quick Start

### 1. Local Development

```bash
cp .env.example .env
make install
make seed
make dev
```

Or start each process individually:

```bash
make dev-core     # Core API on http://localhost:4001
make dev-worker   # Separate outbox worker process
make dev-web      # Operator UI on http://localhost:5173
make incidence    # Interactive service menu for real-time high-traffic incidents & logs
make emulate      # Continuous randomized telemetry simulation
make test-apis    # Hit all live HTTP endpoints and print status + latency summary
```

### 2. Multi-Instance Docker Stack (`R7` + `R17`)

Runs `core-api-1`, `core-api-2`, `core-worker`, `nginx` (`:8080`), `otel-collector` (`:4317` / `:4318`), and `web`:

```bash
make docker-up
make docker-ps
make docker-down
```

---

## Configuration Examples

All thresholds, exclusions, burn-rate tiers, and adapter selections are externalized—nothing is hardcoded in domain logic:

- **Environment Variables:** [.env.example](.env.example) controls ports (`CORE_PORT=4001`, `WEB_PORT=5173`), SQLite WAL path (`DATABASE_PATH=./data/cha-bagan.db`), adapter selection (`METRICS_ADAPTER`, `REASONING_ADAPTER=rules|llm|fault`), OpenAI/Ollama settings (`LLM_BASE_URL`, `LLM_MODEL`), and agent budgets (`AGENT_MAX_STEPS=12`, `AGENT_MAX_TOKENS=16000`).
- **SLO & Exclusion Rules:** [config/slo.config.json](config/slo.config.json) defines `defaultWindowDays` (`30`), `burnRateTiers` (4-tier burn-rate ladder), `severityThresholds`, `emergencyPatterns`, and exclusion rules (`canary_route`, `mesh_local_ratelimit`, `retry_deduplication`).
- **Platform & Roles Config:** [config/platform.config.json](config/platform.config.json) defines services, roles, permissions, and scenario metadata.

---

## API Guidance (`apps/core`)

Base URL: `http://localhost:4001` (or `http://localhost:8080/api` behind Nginx).

| Category | Method & Path | Purpose |
| :--- | :--- | :--- |
| **Health & Telemetry** | `GET /healthz`, `GET /readyz`, `GET /metrics` | Liveness, SQLite WAL readiness, Prometheus metrics |
| **Config & SLO** | `GET /config/platform`, `GET /services`, `GET /slo`, `GET /slo/export` | Platform metadata, SLO status, and CSV/JSON export |
| **Dynamic Exclusions** | `PATCH /slo/config` | Toggle exclusion rules / objectives and recompute open incidents |
| **Observations** | `GET /observations` | Query ingested telemetry request observations |
| **Incidents & Attribution** | `GET /incidents`, `GET /incidents/:id`, `PATCH /incidents/:id`, `POST /incidents/:id/attribution` | List, inspect, update, and run root-cause attribution |
| **Safety & Recovery** | `POST /incidents/:id/plans`, `POST /incidents/:id/approvals`, `POST /incidents/:id/actions`, `POST /incidents/:id/verification`, `POST /incidents/:id/closure`, `POST /incidents/:id/reopen` | Plan edit, human approval/rejection, remediation execution, verification, close, reopen |
| **Audit & GitOps** | `GET /revisions`, `GET /history/:entity_id` | Config revisions and immutable entity audit trail |
| **Scenarios (`A–R`)** | `GET /scenarios`, `POST /scenarios/:id/replay`, `POST /admin/reset` | List/replay all 18 scenarios or reset SQLite store |
| **Bounded Agent** | `POST /incidents/:id/agent/run`, `GET /incidents/:id/agent/trajectory`, `POST /incidents/:id/agent/autonomy`, `GET /agent/kill-switch`, `POST /agent/kill-switch` | Execute bounded agent loop, inspect trajectory, set `L0–L3`, global kill switch |
| **Alerts & Adapters** | `GET /alerts`, `GET /calibration`, `GET /adapter-switch`, `POST /adapter-switch` | Active alerts, calibration metrics, runtime adapter switching |

---

## Acceptance Test Cases & Verification

```bash
make test-arch    # Hexagonal architecture boundary test (apps/core/tests/architecture.test.ts)
make test         # Full test suite: architecture, contracts, safety/guardrails, replay A-R, chaos, & i18n
make typecheck    # Strict TypeScript check across apps/* and packages/*
make lint         # ESLint across workspaces
make build        # Production build via Turborepo
```

Core test suites in [apps/core/tests/](apps/core/tests/):
- `architecture.test.ts` — Enforces zero framework/DB/HTTP/LLM imports inside `apps/core/src/domain/`.
- `contracts.test.ts` — Validates port contracts across swappable adapters.
- `safety-and-guardrails.test.ts` — Tests all 8 safety chain gates and all 5 agent guardrail layers (`Input`, `Tool`, `Output`, `Policy`, `Budget`).
- `replay-and-scenarios.test.ts` — Verifies baseline (`A–H`) and advanced (`I–R`) scenario behaviors and idempotent replay.
- `chaos.test.ts` — Verifies resilience under degraded telemetry, circuit-breaker fallback, and malformed/looping agent outputs.

---

## Demo Roles, Bilingual i18n & Data Reset

- **Demo Roles:** Switch active operator role in the top bar (persisted across reloads):
  - `SRE on Call`
  - `Platform Engineer`
  - `Service Owner`
  - `Engineering Manager`
- **Bilingual Support (`en` + `bn`):** Toggle between **English** and **বাংলা** in the top bar. All user-facing strings use shared translation keys with 100% key parity.
- **Scenario Replay & Reset:** Replay any scenario `A–R` directly from the Scenario Selector in the UI, or reset persistent state via `Reset Store` / `make seed`.

---

## AI Approach & Guardrails (`R15–R16`)

- **Load-Bearing AI:** Correlates Envoy/Istio proxy `response_flags × reporter`, trace spans, and GitOps config diffs with calibrated uncertainty (never invents confidence percentages).
- **Swappable Reasoning Adapters:**
  - `rules` — Deterministic offline reasoning adapter.
  - `llm` — OpenAI-compatible / local Ollama adapter with automatic circuit-breaker fallback.
  - `fault` — Fault-injection reasoning adapter for testing malformed outputs, invented evidence IDs, and action loops (Scenario `R`).
- **Five External Guardrail Layers:**
  1. **Input:** Prompt injection detection and untrusted-data quarantine (Scenario `Q`).
  2. **Tool:** Strict tool allowlist and idempotency key enforcement.
  3. **Output:** JSON schema validation and evidence ID existence verification against stored records.
  4. **Policy:** Deterministic `SafetyChain` gate evaluation (`human-recency`, `emergency`, `self-heal ownership`, `sync window`, `idempotency`, `blast radius`, `autonomy level`, `approval`).
  5. **Budget:** Bounded steps, tool calls, tokens, wall-clock duration, and repeated-plan loop detection (transitions to `ESCALATED` with full trajectory preserved).
- **Global Kill Switch:** Drops all active incidents to `L0` (Observe) in a single operation.

---

## External Dependencies, Attribution & Known Limitations

- **Runtime & Tooling:** Bun (`>=1.4`), Node/npm (for Vite web toolchain), Hono, React, Tailwind CSS, `shadcn/ui`, SQLite (WAL mode), Turborepo, and optional Docker + Nginx + OpenTelemetry Collector.
- **Optional External LLM:** Works 100% offline with `REASONING_ADAPTER=rules`; optional `llm` mode connects to a local Ollama or OpenAI-compatible endpoint configured in `.env`.
- **Known Limitations:** Remediation actions execute against simulated/GitOps-shaped adapters by default (`REMEDIATION_ADAPTER=simulated`) rather than a live Kubernetes cluster; SQLite WAL is used for local/single-host multi-instance persistence (`R17`) and would be replaced by PostgreSQL for multi-node cloud clustering.
- **Submission Checklist:** See [docs/SUBMISSION.md](docs/SUBMISSION.md) for pre-freeze checks and demo walkthrough steps.
