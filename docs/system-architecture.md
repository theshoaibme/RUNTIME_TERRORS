# CHA-BAGAN OPS AI — Complete System Architecture

This document describes the **as-built system architecture** of **CHA-BAGAN OPS AI**, a service-mesh SLO monitoring, root-cause attribution, and bounded AI remediation platform implemented as a Bun + Turborepo monorepo.

---

## 1. Monorepo & Workspace Topology

| Workspace | Package | Stack | Responsibility |
| :--- | :--- | :--- | :--- |
| `apps/core` | `@cha-bagan/core` | Bun, Hono `^4.6.14`, Zod, SQLite / `postgres` | Hexagonal domain core, HTTP/SSE API server (`:4001`), background worker (`src/worker.ts`), and all port adapters |
| `apps/web` | `@cha-bagan/web` | React 19, Vite 8, Tailwind CSS v4, shadcn/ui + Base UI, Recharts | Operator console SPA (`:5173`), RBAC navigation, bilingual `en`/`bn` UI, live SSE log/worker streaming, theme customization |
| `packages/i18n` | `@cha-bagan/i18n` | TypeScript, JSON dictionaries | Shared bilingual localization (`src/en.json`, `src/bn.json`) and parity verification tests |
| `config/` | — | JSON | Externalized policy & SLO definitions (`platform.config.json`, `slo.config.json`) |
| `otel/`, `nginx/` | — | OTel Collector, Prometheus, Loki, Tempo, Nginx | Local observability pipeline and reverse-proxy load balancing across core API replicas |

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

  Api1 -->|"Metrics / Logs / Traces"| OTel["TelemetryPathRouter + QueryBudget<br/>Prometheus → Collector exporter"]
  OTel --> Prom["Prometheus (:9090)"]
  OTel --> Loki["Loki (:3100)"]
  OTel --> Tempo["Tempo (:3200)"]
  Collector["OTel Collector (:4317/:4318)"] --> Prom
  Collector --> Loki
  Collector --> Tempo

  Api1 -->|"Optional LLM Reasoning"| LLM["OpenAI-Compatible LLM API"]
  Worker -->|"Optional Git PR Remediation"| Git["GitHub / GitLab / Gitea / Bitbucket"]
```

- **Multi-Instance Serving (`docker-compose.yml`):** `nginx` load-balances `/api/*` across `core-api-1` and `core-api-2`, both sharing a persistent `AuditStore` (`SqliteAuditStore` on `shared-data:/app/data/cha-bagan.db` or `PostgresAuditStore` when `DATABASE_URL` is configured).
- **Decoupled Worker (`apps/core/src/worker.ts`):** Executes queued outbox remediation actions and periodic background ticks independently from HTTP request handlers via `WorkerService`.

---

## 3. Backend Hexagonal Architecture (`apps/core`)

`apps/core` enforces strict **Ports & Adapters** separation, verified by `apps/core/tests/architecture.test.ts` (the `domain/` directory must not import frameworks, database drivers, HTTP clients, LLM SDKs, Git, or Kubernetes libraries).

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
    Ports["Ports (ports/index.ts)"]
    Pipeline["8-Stage Workflow & DomainEventBus (pipeline/workflow.ts)"]
    SLO["SLI Calculator & Burn Rate (slo/)"]
    Attr["Classifier & Correlator (attribution/)"]
    State["Incident State Machine (lifecycle/state-machine.ts)"]
    Safety["SafetyChain & 5 Guardrails (safety/)"]
    Agent["BoundedAgent (agent/bounded-agent.ts)"]
  end

  subgraph Adapters["Driven Adapters (src/adapters/)"]
    TelAdp["FixtureTelemetryAdapter / TelemetryPathRouter (QueryBudget)"]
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

### 3.1 Domain Ports & Implemented Adapters

| Direction | Port (`src/domain/ports/index.ts`) | Concrete Implementations (`src/adapters/`) |
| :--- | :--- | :--- |
| **Driving** | `IncidentCommand` | `IncidentService` invoked by Hono routes (`server.ts`) and `WorkerService` |
| **Driven** | `MetricsQuery` | `FixtureTelemetryAdapter`, `TelemetryPathRouter` (wrapped by `QueryBudget`) |
| **Driven** | `LogQuery` | `FixtureTelemetryAdapter`, `TelemetryPathRouter` (wrapped by `QueryBudget`) |
| **Driven** | `TraceQuery` | `FixtureTelemetryAdapter`, `TelemetryPathRouter` (wrapped by `QueryBudget`) |
| **Driven** | `ChangeEvent` | `MultiSourceChangeEventAdapter` |
| **Driven** | `Remediation` | `SimulatedClusterRemediationAdapter`, `GitPrRemediationAdapter` |
| **Driven** | `Reasoning` | `RulesReasoningAdapter`, `LlmReasoningAdapter`, `FaultReasoningAdapter` |
| **Driven** | `Notification` | `ConsoleWebhookNotificationAdapter` |
| **Driven** | `AuditStore` | `SqliteAuditStore`, `PostgresAuditStore` |
| **Driven** | `Clock` | `SystemClock` |

Adapters can be inspected and hot-swapped at runtime via `AppContainer.switchAdapters` (`POST /adapter-switch`) and persisted configuration endpoints (`/config/llm`, `/config/git`, `/config/github`).

### 3.2 Eight-Stage Workflow & Domain Events

Implemented in `apps/core/src/domain/pipeline/workflow.ts`:

```
Collect → Observe → Correlate → Attribute → Decide → Remediate → Verify → Learn
```

Each stage produces a typed `StageResult<T>` (`stage`, `continueChain`, `stopReason?`, `output`) and emits events (`stage_completed`, `state_changed`, `human_decision`, `guardrail_triggered`) onto `DomainEventBus`.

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
  1. **Input Guardrail (`evaluateInputGuardrail`):** Scans untrusted telemetry/log text against configured `injectionPatterns` and quarantines matches.
  2. **Tool Guardrail (`evaluateToolGuardrail`):** Enforces `allowlistedTools` and requires valid `idempotency_key` arguments on `writeTools`.
  3. **Output Guardrail (`evaluateOutputGuardrail`):** Validates JSON schema and verifies all referenced evidence IDs exist in `validEvidenceIds`.
  4. **Policy & Budget Guardrails:** Enforces role permissions (`config/platform.config.json`), autonomy bounds (`L0`–`L3`), and kill-switch locks.

---

## 6. Persistence & Configuration Architecture

### 6.1 Shared `AuditStore` Schema (`sqlite-audit-store.ts` / `postgres-audit-store.ts`)

Both `SqliteAuditStore` (`DATABASE_PATH`) and `PostgresAuditStore` (`DATABASE_URL`) maintain the same domain persistence model:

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
- **Central Store (`src/context/OpsContext.tsx`):** Manages authentication state, active incident scenario, live telemetry polling, worker/log streams, notifications, and optimistic UI updates synchronized with `apps/core` via `src/lib/api.ts` and `src/lib/backend-sync.ts`.
- **Role Mapping (`src/lib/routes.ts` & `src/lib/backend-sync.ts`):**
  - Frontend roles (`sre`, `platform`, `owner`, `manager`) govern both sidebar visibility (`ROLE_NAV`) and UI action permissions (`ROLE_PERMISSIONS_MAP` / `hasPermission`).
  - `toBackendRole` translates frontend role IDs to backend `platform.config.json` role IDs (`sre-on-call`, `platform-engineer`, `service-owner`, `engineering-manager`) in both `X-Actor-Role` headers and action request bodies.

### 8.2 Application Views & Components
- **Shell & Navigation (`src/components/OpsShell.tsx`):** Collapsible sidebar, role-filtered navigation, optional breadcrumb, backend/safety status indicators, role guide tour (`RoleGuideTour.tsx`), notification drawer (`NotificationBellDrawer.tsx` with `Mark all read`, `Clear all`, and `Notifications`/`Alerts` tabs), and bottom profile menu (`SidebarUserMenu.tsx` with language toggle and tabbed `SidebarSettingsDialog.tsx`).
- **Operator Pages (`src/pages/`):**
  - `OverviewPage`, `SliBudgetPage`, `AttributionPage`, `RecoveryPage`, `AgentControlPage`, `WorkersPage`, `LogsPage`, `ObservabilityPage`, `PirLearningPage`, `AlertsHistoryPage`, `ProfilePage`, plus public `LandingPage` and `LoginPage`.
- **Theming & i18n:**
  - Dynamic CSS token theming (`src/config/theme-presets.ts` + `src/index.css`) supporting theme presets, primary color overrides (`--primary`, `--sidebar-primary`, `--ring`), light/dark/system modes, font family, and font size.
  - 100% bilingual `en` + `bn` UI coverage via `src/i18n/translations.ts` and `packages/i18n`.

---

## 9. Verification & Related Diagrams

- **Core Tests (`apps/core/tests/`):** `architecture.test.ts`, `contracts.test.ts`, `safety-and-guardrails.test.ts`, `replay-and-scenarios.test.ts`, `chaos.test.ts`, `postgres-store.test.ts`, `workers-and-logs.test.ts`, `full-stack-workstreams.test.ts`, `workstreams-verification.test.ts`.
- **Web & i18n Tests:** `apps/web/tests/web-ui.test.ts` (enforces `en`/`bn` parity, flat `shadcn/ui` styling rules, and RBAC route coverage) and `packages/i18n/tests/i18n-parity.test.ts`.
- **Draw.io Visual Diagrams (`docs/architecture/`):**
  - [system-architecture.drawio](./architecture/system-architecture.drawio) ([PNG](./architecture/png/system-architecture.png))
  - [01-system-overview.drawio](./architecture/01-system-overview.drawio)
  - [02-hexagonal-ports.drawio](./architecture/02-hexagonal-ports.drawio)
  - [03-incident-lifecycle.drawio](./architecture/03-incident-lifecycle.drawio)
  - [04-agent-safety-guardrails.drawio](./architecture/04-agent-safety-guardrails.drawio)
