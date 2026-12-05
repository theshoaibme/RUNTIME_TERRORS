# CHA-BAGAN OPS AI — Complete System Architecture & Technical Reference

This document is the **complete as-built system architecture** of **CHA-BAGAN OPS AI** — a service-mesh SLO monitoring, root-cause attribution, and bounded AI remediation platform built as a Bun + Turborepo monorepo with a pure TypeScript hexagonal core, an optional native Rust FFI SLO acceleration crate, a decoupled outbox worker, and a bilingual (`en` / `bn`) React operator console.

---

## 1. Monorepo & Workspace Topology

| Workspace / Directory | Package / Role | Tech Stack | Primary Responsibilities |
| :--- | :--- | :--- | :--- |
| `apps/core` | `@cha-bagan/core` | Bun, Hono `^4.6.14`, Zod, SQLite / `postgres`, `bun:ffi` | Hexagonal domain core, HTTP/SSE API server (`:4001`), standalone background worker (`src/worker.ts`), and all port adapters |
| `apps/web` | `@cha-bagan/web` | React 19, Vite 8, Tailwind CSS v4, shadcn/ui + Base UI, Recharts | Operator console SPA (`:5173`), RBAC navigation, bilingual `en`/`bn` UI, live SSE log/worker streaming, dynamic theme customization |
| `packages/i18n` | `@cha-bagan/i18n` | TypeScript, JSON dictionaries | Shared bilingual localization (`src/en.json`, `src/bn.json`) with automated 100% key-parity verification |
| `crates/slo-engine` | `slo-engine` | Rust (`cdylib`, LTO, `opt-level = 3`) | High-throughput native FFI library (`compute_sli_metrics`, `aggregate_requests_sli`, `eval_counter_series`) bridged via `rust-slo-bridge.ts` |
| `config/` | Policy & SLO Config | JSON | Externalized policy & SLO definitions (`platform.config.json`, `slo.config.json`) |
| `fixtures/` | Scenario Fixtures | JSON (`A`–`R` + corrected `A`) | Compact Appendix-A-conformant telemetry, change-event, and agentic fault fixtures |
| `otel/`, `nginx/` | Local Infra | OTel Collector, Prometheus, Loki, Tempo, Nginx | Local telemetry collection/storage stack and reverse-proxy load balancing across core API replicas |

---

## 2. High-Level Runtime & Deployment Topology

```mermaid
flowchart LR
  User["Operator Browser"] -->|"HTTP :8080 / :5173"| Nginx["Nginx Reverse Proxy (:8080)"]
  Nginx -->|"/"| Web["apps/web (React 19 + Vite SPA)"]
  Nginx -->|"/api/*"| Api1["core-api-1 (Hono :4001)"]
  Nginx -->|"/api/*"| Api2["core-api-2 (Hono :4001)"]

  Api1 <--> Store["Shared AuditStore (SQLite / PostgreSQL)"]
  Api2 <--> Store
  Worker["core-worker (src/worker.ts)"] <--> Store

  Api1 -.->|"bun:ffi (or ts-fallback)"| Rust["crates/slo-engine (cdylib)"]
  Api1 -->|"Metrics / Logs / Traces"| OTel["LiveOtelTelemetryAdapter"]
  OTel --> Prom["Prometheus (:9090)"]
  OTel --> Loki["Loki (:3100)"]
  OTel --> Tempo["Tempo (:3200)"]
  Collector["OTel Collector (:4317/:4318)"] --> Prom
  Collector --> Loki
  Collector --> Tempo

  Api1 -->|"Optional LLM Reasoning"| LLM["OpenAI-Compatible LLM API"]
  Worker -->|"Optional Git PR Remediation"| Git["GitHub / GitLab / Gitea / Bitbucket"]
```

### Why This Topology Works
- **Active-Active API Replicas (`docker-compose.yml`):** `nginx` (`:8080`) load-balances `/api/*` across `core-api-1` and `core-api-2`. Both instances share the same persistent `AuditStore` (`SqliteAuditStore` on `shared-data:/app/data/cha-bagan.db` or `PostgresAuditStore` via `DATABASE_URL`), so any instance can serve reads and enqueue idempotent actions.
- **Decoupled Worker Process (`apps/core/src/worker.ts`):** `core-worker` runs `WorkerService` independently of HTTP request handlers. If the worker pauses or restarts, the API remains responsive and queued outbox items resume without duplicating side effects.
- **Native Rust Acceleration with Safe Fallback:** `apps/core/src/adapters/slo/rust-slo-bridge.ts` loads `crates/slo-engine` via `bun:ffi` when compiled (`engine: "rust-ffi"`), and transparently falls back to pure TypeScript (`engine: "ts-fallback"`) if the native library is unavailable.

---

## 3. Backend Hexagonal Architecture (`apps/core`)

`apps/core` strictly separates business logic from I/O, enforced by `apps/core/tests/architecture.test.ts` (which fails if `src/domain/` imports any adapter, framework, database driver, HTTP client, LLM SDK, or Node built-in).

```mermaid
flowchart TB
  subgraph Driving["Driving Layer"]
    HTTP["Hono HTTP & SSE Server (infrastructure/http/server.ts)"]
    WorkerEntry["Background Worker (src/worker.ts)"]
  end

  subgraph App["Application Layer (src/application/)"]
    IncSvc["IncidentService"]
    WrkSvc["WorkerService"]
    LogBus["LogStreamBus"]
    SelfTel["SelfTelemetryService"]
  end

  subgraph Domain["Domain Core (src/domain/) — Pure TypeScript"]
    Ports["10 Ports (ports/index.ts)"]
    Pipeline["8-Stage Workflow & DomainEventBus (pipeline/workflow.ts)"]
    SLO["SLI, Burn Rate, Outcome & Counters (slo/)"]
    Attr["Classifier & Correlator (attribution/)"]
    State["Incident State Machine (lifecycle/state-machine.ts)"]
    Safety["SafetyChain & 5 Guardrails (safety/)"]
    Agent["BoundedAgent (agent/bounded-agent.ts)"]
  end

  subgraph Adapters["Driven Adapters (src/adapters/)"]
    TelAdp["FixtureTelemetryAdapter / LiveOtelTelemetryAdapter"]
    SloAdp["rust-slo-bridge.ts (crates/slo-engine FFI)"]
    ChgAdp["MultiSourceChangeEventAdapter"]
    ReasAdp["Rules / LLM / Fault Reasoning Adapters"]
    RemAdp["SimulatedCluster / GitPr Remediation Adapters"]
    PersAdp["SqliteAuditStore / PostgresAuditStore"]
    NotifAdp["ConsoleWebhookNotificationAdapter"]
    ClkAdp["SystemClock"]
  end

  HTTP --> IncSvc
  HTTP --> WrkSvc
  HTTP --> LogBus
  WorkerEntry --> WrkSvc
  IncSvc --> Domain
  WrkSvc --> Domain
  Domain --> Ports
  Adapters -.->|"implements"| Ports
```

### 3.1 Domain Modules (`apps/core/src/domain/`)
- **SLO Engine (`slo/`):** `sli-calculator.ts`, `burn-rate.ts`, `exclusion-names.ts`, `metric-path.ts`, `outcome.ts`, and `request-counters.ts` — computes user-visible SLI, internal error rate, retry amplification factor, multi-window burn rates, error budget consumption, and Appendix-A-conformant exclusions (`canary_route`, `mesh_local_ratelimit`, `retry_deduplication`).
- **Attribution (`attribution/`):** `classifier.ts` and `correlator.ts` — correlates metrics, logs, spans, and change events (`trace_id`, `request_id`, labels), detects scrape gaps, and produces primary attribution with ruled-out alternatives.
- **Pipeline (`pipeline/workflow.ts`):** Implements the 8-stage chain (`Collect → Observe → Correlate → Attribute → Decide → Remediate → Verify → Learn`) and `DomainEventBus` (`stage_completed`, `state_changed`, `human_decision`, `guardrail_triggered`).
- **Lifecycle (`lifecycle/state-machine.ts`):** Enforces valid incident state transitions by construction (`InvalidStateTransitionError`).
- **Safety (`safety/safety-chain.ts`, `safety/guardrails.ts`):** Evaluates ordered `SafetyGuard` rules and Input/Tool/Output/Policy/Budget guardrails outside the LLM.
- **Bounded Agent (`agent/bounded-agent.ts`):** Runs step-, tool-, token-, and wall-time-bounded reasoning loops with loop detection and kill-switch support.

### 3.2 Domain Ports & Concrete Adapters

| Direction | Port (`src/domain/ports/index.ts`) | Concrete Implementations (`src/adapters/`) |
| :--- | :--- | :--- |
| **Driving** | `IncidentCommand` | `IncidentService` invoked by Hono routes (`server.ts`) and `WorkerService` |
| **Driven** | `MetricsQuery` | `FixtureTelemetryAdapter`, `LiveOtelTelemetryAdapter` |
| **Driven** | `LogQuery` | `FixtureTelemetryAdapter`, `LiveOtelTelemetryAdapter` |
| **Driven** | `TraceQuery` | `FixtureTelemetryAdapter`, `LiveOtelTelemetryAdapter` |
| **Driven** | `ChangeEvent` | `MultiSourceChangeEventAdapter` |
| **Driven** | `Remediation` | `SimulatedClusterRemediationAdapter`, `GitPrRemediationAdapter` |
| **Driven** | `Reasoning` | `RulesReasoningAdapter`, `LlmReasoningAdapter`, `FaultReasoningAdapter` |
| **Driven** | `Notification` | `ConsoleWebhookNotificationAdapter` |
| **Driven** | `AuditStore` | `SqliteAuditStore`, `PostgresAuditStore` |
| **Driven** | `Clock` | `SystemClock` |

Adapters can be inspected and hot-swapped at runtime via `AppContainer.switchAdapters` (`POST /adapter-switch`) and persisted config endpoints (`/config/llm`, `/config/git`, `/config/github`).

---

## 4. End-to-End Request & Async Outbox Execution Flow

```mermaid
sequenceDiagram
  autonumber
  participant UI as "apps/web (OpsContext)"
  participant API as "core-api (server.ts / IncidentService)"
  participant Gate as "SafetyChain & Guardrails"
  participant DB as "AuditStore (SQLite / PostgreSQL)"
  participant Wrk as "core-worker (WorkerService)"
  participant Rem as "Remediation Adapter"
  participant SSE as "LogStreamBus (SSE)"

  UI->>API: "POST /incidents/:id/approvals (X-Actor-Role + toBackendRole)"
  API->>DB: "Persist approval + transition EXECUTING + history_events"
  API-->>UI: "200 OK (updated incident)"

  UI->>API: "POST /incidents/:id/actions (idempotency_key)"
  API->>Gate: "Evaluate SafetyChain (HumanRecency, KillSwitch, SyncWindow, Idempotency)"
  Gate-->>API: "Allowed"
  API->>DB: "Enqueue outbox entry + record idempotency_key"
  API-->>UI: "200 OK (queued)"

  Wrk->>DB: "claimNextOutbox(workerId) + heartbeat"
  Wrk->>Rem: "Execute remediation (SimulatedCluster or GitPr)"
  Rem-->>Wrk: "RemediationResult (executed / compensated)"
  Wrk->>DB: "completeOutbox + appendWorkerLog + transition VERIFYING"
  Wrk->>SSE: "publishWorkerLog(entry) -> live /workers/logs/stream"
```

---

## 5. Incident Lifecycle & Safety Architecture

### 5.1 Incident State Machine (`apps/core/src/domain/lifecycle/state-machine.ts`)

```mermaid
stateDiagram-v2
  [*] --> DETECTED
  DETECTED --> ATTRIBUTING
  DETECTED --> ESCALATED
  ATTRIBUTING --> ATTRIBUTED
  ATTRIBUTING --> NEEDS_REVIEW
  ATTRIBUTING --> ESCALATED
  ATTRIBUTED --> PLANNING
  ATTRIBUTED --> NEEDS_REVIEW
  ATTRIBUTED --> ESCALATED
  NEEDS_REVIEW --> ATTRIBUTING
  NEEDS_REVIEW --> ESCALATED
  PLANNING --> AWAITING_APPROVAL
  PLANNING --> EXECUTING
  PLANNING --> NEEDS_REVIEW
  PLANNING --> ESCALATED
  AWAITING_APPROVAL --> EXECUTING
  AWAITING_APPROVAL --> NEEDS_REVIEW
  AWAITING_APPROVAL --> ESCALATED
  EXECUTING --> VERIFYING
  EXECUTING --> ESCALATED
  VERIFYING --> RESOLVED: requires verification + closure
  VERIFYING --> PLANNING
  VERIFYING --> ESCALATED
  RESOLVED --> ATTRIBUTING: explicit reopen only
  ESCALATED --> PLANNING
  ESCALATED --> ATTRIBUTING
```

### 5.2 Safety Chain & Five Guardrail Layers
- **Safety Chain (`src/domain/safety/safety-chain.ts`):** Evaluates remediation actions through ordered `SafetyGuard` checks (`HumanRecencyGuard`, emergency patterns, self-heal ownership, GitOps sync window, idempotency replay detection, blast radius, autonomy level, and approval state) before execution.
- **Guardrails (`src/domain/safety/guardrails.ts`):**
  1. **Input Guardrail (`evaluateInputGuardrail`):** Scans untrusted telemetry/log text against `injectionPatterns` and quarantines matches.
  2. **Tool Guardrail (`evaluateToolGuardrail`):** Enforces `allowlistedTools` and requires valid `idempotency_key` arguments on `writeTools`.
  3. **Output Guardrail (`evaluateOutputGuardrail`):** Validates JSON schema and ensures all referenced evidence IDs exist in `validEvidenceIds`.
  4. **Policy & Budget Guardrails:** Enforces RBAC permissions (`config/platform.config.json`), autonomy bounds (`L0`–`L3`), and kill-switch locks.

---

## 6. Persistence & Configuration Architecture

### 6.1 Shared `AuditStore` Schema (`sqlite-audit-store.ts` / `postgres-audit-store.ts`)

Both `SqliteAuditStore` (`DATABASE_PATH`) and `PostgresAuditStore` (`DATABASE_URL`) maintain the same 10-table persistence model:

| Table | Purpose |
| :--- | :--- |
| `incidents` | Current incident snapshots, attribution, plans, and lifecycle state |
| `telemetry_bundles` | Recorded telemetry evidence bundles per incident |
| `history_events` | Append-only event stream for audit, replay, and projections |
| `idempotency_keys` | Deduplication keys preventing duplicate remediation side effects |
| `outbox` | Transactional outbox queue claimed and completed by `WorkerService` |
| `worker_logs` | Structured worker execution, heartbeat, and retry logs |
| `trajectories` | Bounded agent step-by-step reasoning and tool-call trajectories |
| `calibrations` | Attribution confidence calibration records |
| `corrections` | Human-in-the-loop attribution corrections |
| `system_flags` | Runtime flags (`worker_last_heartbeat_ms`, persisted LLM & Git configs) |

### 6.2 Externalized Configuration (`apps/core/src/infrastructure/config/env.ts`)
- **Policy & SLO Files:** `config/platform.config.json` (roles, permissions, autonomy levels, guardrail limits) and `config/slo.config.json` (service objectives, exclusion rules, burn-rate thresholds).
- **Environment Controls:** `CORE_PORT` (`4001`), `CORE_INSTANCE_ID`, `DATABASE_PATH` / `DATABASE_URL`, `REMEDIATION_EXECUTION_MODE` (`sync` | `async`), `REMEDIATION_ADAPTER` (`simulated` | `git-pr`), `REASONING_ADAPTER` (`rules` | `llm` | `fault`), `LLM_*`, `WORKER_*`, and `OTEL_*`.

---

## 7. HTTP API & Streaming Endpoints (`apps/core/src/infrastructure/http/server.ts`)

| Group | Endpoints |
| :--- | :--- |
| **Health & Self-Telemetry** | `GET /healthz`, `GET /readyz`, `GET /metrics`, `GET /calibration` |
| **Platform & SLO Config** | `GET /config/platform`, `GET /services`, `GET /slo`, `PATCH /slo/config`, `GET /slo/counters`, `GET /slo/export`, `GET /observations` |
| **Incidents & Lifecycle** | `GET /incidents`, `GET /incidents/:id`, `PATCH /incidents/:id`, `POST /incidents/:id/attribution`, `POST /incidents/:id/plans`, `PATCH /incidents/:id/plans/:planId`, `POST /incidents/:id/clarification`, `POST /incidents/:id/approvals`, `POST /incidents/:id/actions`, `POST /incidents/:id/self-rollback`, `POST /incidents/:id/verification`, `POST /incidents/:id/closure`, `POST /incidents/:id/reopen`, `GET/POST /incidents/:id/pir` |
| **Scenarios & Agent** | `GET /scenarios`, `POST /scenarios/:id/replay`, `POST /incidents/:id/agent/run`, `GET /incidents/:id/agent/trajectory`, `POST /incidents/:id/agent/autonomy`, `POST /incidents/:id/agent/takeover`, `GET/POST /agent/kill-switch` |
| **Workers & Unified Logs** | `GET /workers/status`, `POST /workers/tick`, `POST /workers/outbox/:id/retry`, `GET /workers/logs`, `GET /workers/logs/stream` (SSE), `GET /logs`, `GET /logs/stream` (SSE) |
| **Alerts & Notifications** | `GET /alerts`, `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all` |
| **Adapters & Integrations** | `GET/POST /adapter-switch`, `GET/POST /config/llm`, `POST /config/llm/test`, `GET/POST /config/git`, `GET/POST /config/github`, `POST /config/git/test`, `POST /config/github/test`, `POST /auth/git`, `GET /revisions`, `GET /history/:entity_id`, `POST /admin/reset` |

---

## 8. Frontend Architecture (`apps/web`)

### 8.1 State Management, Sync & RBAC
- **Central Store (`src/context/OpsContext.tsx`):** Manages authentication state, active incident scenario, live telemetry polling, worker/log streams, notifications (`markNotificationRead`, `markAllNotificationsRead`, `clearNotifications`), and optimistic UI updates synchronized with `apps/core` via `src/lib/api.ts` and `src/lib/backend-sync.ts`.
- **Role Mapping (`src/lib/routes.ts` & `src/lib/backend-sync.ts`):**
  - Frontend roles (`sre`, `platform`, `owner`, `manager`) govern both sidebar visibility (`ROLE_NAV`) and UI action permissions (`ROLE_PERMISSIONS_MAP` / `hasPermission`).
  - `toBackendRole` translates frontend role IDs to backend `platform.config.json` role IDs (`sre-on-call`, `platform-engineer`, `service-owner`, `engineering-manager`) in both `X-Actor-Role` headers and action request bodies.

### 8.2 Application Shell, Pages & Design System
- **Shell & Navigation (`src/components/OpsShell.tsx`):** Collapsible sidebar, role-filtered navigation, toggleable header breadcrumb (hidden by default), backend/safety status indicators, role guide tour (`RoleGuideTour.tsx`), notification drawer (`NotificationBellDrawer.tsx` with sticky top `Mark all read` / `Clear all` actions and `Notifications` / `Alerts` tabs), and bottom profile menu (`SidebarUserMenu.tsx` with language toggle and tabbed `SidebarSettingsDialog.tsx`).
- **Operator Pages (`src/pages/`):** `OverviewPage`, `SliBudgetPage`, `AttributionPage`, `RecoveryPage`, `AgentControlPage`, `WorkersPage`, `LogsPage` (with tab-aware radial distribution), `ObservabilityPage`, `PirLearningPage`, `AlertsHistoryPage`, `ProfilePage`, plus public `LandingPage` (with interactive Draw.io architecture diagrams) and `LoginPage`.
- **Theming & i18n:** Dynamic CSS token theming (`src/config/theme-presets.ts` + `src/index.css`) propagating `--primary`, `--sidebar-primary`, and `--ring` across the shell, plus 100% bilingual `en` + `bn` UI coverage via `src/i18n/translations.ts` and `packages/i18n`.

---

## 9. Verification & Visual Architecture Diagrams

- **Core Tests (`apps/core/tests/`):** `architecture.test.ts`, `appendix-conformance.test.ts`, `contracts.test.ts`, `safety-and-guardrails.test.ts`, `replay-and-scenarios.test.ts`, `chaos.test.ts`, `postgres-store.test.ts`, `workers-and-logs.test.ts`, `full-stack-workstreams.test.ts`, `workstreams-verification.test.ts`, `e2e-full-pipeline.test.ts`.
- **Web & i18n Tests:** `apps/web/tests/web-ui.test.ts` (enforces `en`/`bn` parity, flat `shadcn/ui` styling rules, and RBAC route coverage) and `packages/i18n/tests/i18n-parity.test.ts`.
- **Architecture Decision Records (`docs/adr/`):** `ADR-001` through `ADR-005`.
- **Draw.io Visual Diagrams (`docs/architecture/`):**
  - [01-system-overview.drawio](./architecture/01-system-overview.drawio)
  - [02-hexagonal-ports.drawio](./architecture/02-hexagonal-ports.drawio)
  - [03-incident-lifecycle.drawio](./architecture/03-incident-lifecycle.drawio)
  - [04-agent-safety-guardrails.drawio](./architecture/04-agent-safety-guardrails.drawio)
  - [system-architecture.drawio](./architecture/system-architecture.drawio)
