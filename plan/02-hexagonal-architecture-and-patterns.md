# Plan 02 — Hexagonal Architecture, Ports & Design Patterns

**Specs Covered:** `docs/system-architecture.md` (§ 19), `docs/adr/ADR-001`–`ADR-005`, `docs/c4/c4-architecture.md`, `AGENTS.md`.  
**Target Code:** `apps/core/src/domain/ports/index.ts`, `apps/core/src/adapters/`, `apps/core/src/infrastructure/container.ts`, `apps/core/tests/architecture.test.ts`, `apps/core/tests/contracts.test.ts`.

---

## 1. Hexagonal Boundary Rule (Enforced at Build/Test Time)

- **Domain Core (`apps/core/src/domain/**`)** MUST import **zero**:
  - Web frameworks (`hono`, `express`, etc.)
  - Database drivers (`bun:sqlite`, `pg`, etc.)
  - HTTP clients (`fetch` wrappers, `axios`, etc.)
  - LLM SDKs (`openai`, `@anthropic-ai/sdk`, etc.)
  - Telemetry SDKs (`@opentelemetry/*`), Git, or Kubernetes libraries
  - Node/Bun OS builtins (`node:fs`, `node:path`, `node:child_process`)
- **Enforcement:** `apps/core/tests/architecture.test.ts` scans all files under `apps/core/src/domain/` and fails the test/build if any forbidden import appears.

---

## 2. Ten Required Ports & Swappable Adapters

| Direction | Port Interface | Implemented Adapters (Swappable via Config/Env) |
| :--- | :--- | :--- |
| **Driving** | `IncidentCommand` | Hono REST API (`server.ts`) + Operator Web UI (`apps/web`) |
| **Driven** | `MetricsQuery` | `FixtureTelemetryAdapter` + `LiveOtelAdapter` (Prometheus/OTLP) |
| **Driven** | `LogQuery` | `FixtureTelemetryAdapter` + `LiveOtelAdapter` |
| **Driven** | `TraceQuery` | `FixtureTelemetryAdapter` + `LiveOtelAdapter` |
| **Driven** | `ChangeEvent` | `MultiSourceChangeAdapter` (4 sources: Git, GitOps, K8s Audit, Feature Flags) |
| **Driven** | `Remediation` | `SimulatedClusterAdapter` + `GitPrAdapter` (`R11` PR Saga) |
| **Driven** | `Reasoning` | `RulesReasoningAdapter` + `LlmReasoningAdapter` + `FaultReasoningAdapter` (`fixtures/agentic/llm-faults.json`) |
| **Driven** | `Notification` | `ConsoleWebhookAdapter` |
| **Driven** | `AuditStore` | `SqliteAuditStore` (WAL mode, shared across API instances & worker) |
| **Driven** | `Clock` | `SystemClock` + deterministic test clock |

- **Live Swappability:** Changing `REASONING_ADAPTER=rules|llm|fault`, `METRICS_ADAPTER=fixture|live-otel`, or `REMEDIATION_ADAPTER=simulated|git-pr` switches behavior purely through `container.ts` (and `POST /adapter-switch`) without touching domain code.

---

## 3. Ten Mandatory Design Patterns (`§ 19`)

| # | Pattern | Module / Location | Verification Criteria |
| :--- | :--- | :--- | :--- |
| 1 | **Pipes and Filters** | `domain/pipeline/workflow.ts` | 8 typed stages (`Collect → Observe → Correlate → Attribute → Decide → Remediate → Verify → Learn`); any stage can terminate early with a recorded reason |
| 2 | **Strategy + Specification** | `domain/slo/sli-calculator.ts`, `config/slo.config.json` | Composable exclusion rules, budgeting methods (occurrences vs timeslices), ladder policies, and autonomy levels; each rule explains what it removed |
| 3 | **Chain of Responsibility** | `domain/safety/safety-chain.ts` | 8 sequential guards: `human-recency → emergency → self-heal ownership → sync window → idempotency → blast radius → autonomy level → approval`; each refusal names the blocking guard |
| 4 | **State** | `domain/lifecycle/state-machine.ts` | 10-status lifecycle machine; invalid transitions are impossible by construction |
| 5 | **Command + Saga** | `domain/safety/`, `adapters/remediation/` | Idempotency key, precondition, execute, undo; `R11` Git PR Saga steps compensate in reverse order on failure |
| 6 | **Transactional Outbox** | `adapters/persistence/sqlite-audit-store.ts`, `application/worker-service.ts` | Action dispatch & notifications written in the same SQLite transaction as state changes; claimed atomically by worker |
| 7 | **Event Sourcing + CQRS** | `sqlite-audit-store.ts`, `domain/agent/bounded-agent.ts` | Incident history & agent trajectories rebuilt from immutable append-only event streams; UI views are projections |
| 8 | **Anti-Corruption Layer** | `adapters/telemetry/`, `domain/safety/guardrails.ts` | Normalizes old/new OTel semconv names, Envoy text logs, and raw LLM JSON at the boundary before entering domain core |
| 9 | **Circuit Breaker, Bulkhead, Retry Budget** | `application/incident-service.ts`, `adapters/reasoning/`, `adapters/telemetry/` | Outbound adapter failures open circuit breaker, fall back (e.g., LLM → deterministic rules, or degraded read-only mode), and never starve other adapters |
| 10 | **Observer / Domain Events** | `domain/pipeline/workflow.ts`, `application/incident-service.ts` | Stages emit domain events consumed by audit store, notifier, and UI; no domain stage calls UI directly |

---

## 4. Architecture Decision Records (5 ADRs) & C4 Diagrams

| Artifact | Path | Required Focus |
| :--- | :--- | :--- |
| **ADR-001** | `docs/adr/ADR-001-hexagonal-architecture-and-ports.md` | Pure domain core, 10 ports, adapter swappability, build-time boundary test |
| **ADR-002** | `docs/adr/ADR-002-gitops-conflict-avoidance-and-saga.md` | How remediation avoids fighting the GitOps self-heal controller + compensable `R11` Git PR Saga |
| **ADR-003** | `docs/adr/ADR-003-external-guardrails-and-bounded-agent.md` | How 5 guardrail layers (`Input`, `Tool`, `Output`, `Policy`, `Budget`) are enforced in code outside the LLM |
| **ADR-004** | `docs/adr/ADR-004-multi-instance-outbox-and-idempotency.md` | Multi-instance API (`R17`), separate worker, shared SQLite WAL store, idempotency keys & outbox |
| **ADR-005** | `docs/adr/ADR-005-dual-telemetry-and-degraded-mode.md` | OTel Collector (`R7`), dual telemetry paths (metrics + observations), and `14C` degraded read-only mode |
| **C4 Diagrams** | `docs/c4/c4-architecture.md` | System Context (Operator, CHA-BAGAN, OTel Collector, LLM, GitOps) + Container Diagram (`nginx`, `web`, `core-api-1`, `core-api-2`, `core-worker`, `sqlite`, `otelcol`) |


## Verified Implementation Sync
- Domain core (`classifier.ts`, `correlator.ts`, `sli-calculator.ts`, `safety-chain.ts`, `bounded-agent.ts`) remains 100% pure with zero adapter, framework, DB, or `@cha-bagan/i18n` imports (`LocalizedMessage` returned by domain).
- `domainDefaults` externalized in `config/platform.config.json`.
