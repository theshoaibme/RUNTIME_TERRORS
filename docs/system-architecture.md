# System Architecture

**Source:** [CHA-BAGAN-OPS-AI-statement.docx.md](../CHA-BAGAN-OPS-AI-statement.docx.md) (Sections 2, 14, 18, 19).

---

## 1. Workflow Pipeline

- **Part I (5 stages):** `Observe (R1) → Attribute (R2) → Decide (R3, R4) → Remediate (R5) → Verify (R6)`.
- **Part II (8 stages):** `Collect (R7) → Observe (R1, R8) → Correlate (R9) → Attribute (R2, R10) → Decide (R3, R4) → Remediate (R5, R11) → Verify (R6, R12) → Learn (R14)`.
- Any stage can end the chain early with a recorded reason (e.g., Observe finds no user-visible burn; Attribute declines due to insufficient evidence; Decide holds for human approval or controller conflict).

---

## 2. Mandatory Architecture: Hexagonal (Ports & Adapters) (Section 19)

**Rule:** The **domain core** (SLO arithmetic, exclusions, attribution, safety chain, guardrails, lifecycle, audit model) imports **no** framework, database driver, HTTP client, LLM SDK, telemetry client, Git, or Kubernetes library.

### Required Ports

| Direction | Port | Adapters |
| :--- | :--- | :--- |
| **Driving** | `IncidentCommand` | API and UI |
| **Driven** | `MetricsQuery` | Fixture adapter + one live adapter (free, local) |
| **Driven** | `LogQuery` | Fixture adapter + one live adapter (free, local) |
| **Driven** | `TraceQuery` | Fixture adapter + one live adapter (free, local) |
| **Driven** | `ChangeEvent` | Fixture adapter + live adapters (4 sources: Git, GitOps, Kubernetes audit, feature flags) |
| **Driven** | `Remediation` | Simulated-cluster adapter + Git pull-request adapter |
| **Driven** | `Reasoning` | LLM adapter + deterministic rules adapter + **fault adapter** (replays `fixtures/agentic/llm-faults.json`) |
| **Driven** | `Notification` | Notification adapter(s) |
| **Driven** | `AuditStore` | Persistent store adapter |
| **Driven** | `Clock` | System / deterministic test clock adapter |

### Enforcement, Documentation & Swappability
- **Swap live:** During judging, switch one port to a second adapter by configuration only and run the same incident.
- **Enforce and test it:**
  - Architecture test that fails the build if the core imports an adapter.
  - Contract tests per port.
  - Unit tests per guard and guardrail.
  - Replay tests on event history.
  - Chaos test that kills worker, Collector, and LLM adapter mid-incident with no action lost or duplicated.
- **Document it:**
  - **Five ADRs** (one must explain how remediation avoids fighting the GitOps controller; one must explain how guardrails are enforced outside the model).
  - **C4 Context and Container diagram**.

---

## 3. Mandatory Design Patterns (Section 19)

| Pattern | Required For | What Judges Check |
| :--- | :--- | :--- |
| **Pipes and Filters** | The eight-stage chain | Typed stage inputs and outputs; any stage can end the chain with a recorded reason |
| **Strategy + Specification** | Exclusions, budgeting method, ladder policy, autonomy level | Composable rules chosen by configuration, each explaining itself (e.g., *"removed 4,242 requests: rollout = canary"*) |
| **Chain of Responsibility** | Safety gate: `human-recency → emergency → self-heal ownership → sync window → idempotency → blast radius → autonomy level → approval` | Each refusal names the guard; a new guard needs no change to existing ones |
| **State** | Section 9 lifecycle | Invalid transitions impossible by construction |
| **Command + Saga** | Actions and multi-step remediation (`R11`) | Idempotency key, precondition, execute, undo; compensations run in reverse on failure |
| **Transactional Outbox** | Action dispatch and notifications | Stored with the state change in one transaction; never lost or duplicated |
| **Event Sourcing + CQRS** | History, audit, and agent trajectories | State and trajectories rebuilt from the event stream; dashboards are projections |
| **Anti-Corruption Layer** | Telemetry and model output | Old/new attribute names, vendor formats, and raw model text translated and validated at the boundary only |
| **Circuit Breaker, Bulkhead, Retry Budget** | Every outbound adapter | An LLM outage opens a breaker and falls back to rules without blocking other adapters |
| **Observer / Domain Events** | Stage completion, state changes, human decisions | UI, audit store, and notifier subscribe; no stage calls the UI directly |

---

## 4. Telemetry Collection & Correlation Pipeline (`R7`, `R9`)

- **OpenTelemetry Collector (`R7`):** Ingests traces, metrics, and logs via `otlp` and `prometheus` receivers; uses `memory_limiter`, `batch`, `resource`, `transform` (for semconv normalisation), and `tail_sampling` (keeping error traces) into one backend per signal.
- **Query-based Correlation (`R9`):** Core retrieves evidence by query (PromQL, LogQL, TraceQL or equivalent); joins by `trace_id`, `x-request-id`, exemplars, and normalised labels; bounds its own query load; reports every failed join as a gap; uses orphan `CLIENT` spans as evidence.

---

## 5. Multi-Instance Serving & Reliability (`R17`, Section 14A)

- **API Instances (`R17`, required by Part II):** At least **two** independently startable platform API instances behind a free local load balancer (nginx, HAProxy, Traefik, or Envoy) with health and readiness endpoints reflecting dependency state (not only process liveness).
- **Separate Worker (`14A` / `R17`):** Analysis and remediation execution run in a separate worker (not inline in request handlers). If the worker stops, the API stays up, incident list stays readable, and queued work resumes when the worker returns.
- **Shared Store:** Idempotency keys and the transactional outbox live in the shared store, so any API instance can serve any request and an interrupted queued action is retried without applying its side effect twice.
- **Rolling Release & Rollback (`14A`):** Demonstrated on the platform itself; the rollback path is the same code path used for `R5`.

---

## 6. Production-Shaped Scope (`14B–14D`), Extensions & Non-Requirements (Section 14)

- **14B Live Observability (`R13` requires the three alerts):** Live dashboard + 3 defined alerts (condition, observation window, recovery condition, firing & clearing evidence):
  1. Indicator crosses the page burn threshold.
  2. Worker stalls or action queue age exceeds a threshold.
  3. Self-healing controller reverts a platform action.
- **14C Network Resilience:**
  - **Independent paths:** Telemetry queried through at least two independent paths with automatic failover; if both fail, analysis stops and operator sees read-only mode (Figure 7).
  - **Fail-closed:** Remediation execution refused unless the platform can reach its own state store and audit trail.
  - **Bounded amplification:** Polling of telemetry is bounded and does not become load on the monitored system.
- **14D Engineering Quality & Evidence:** Clear module boundaries, boundary input validation, externalized config with placeholders, reproducible dependency versions, lint/format check, automated tests, and honest evidence labelling (`implemented`, `simulated`, `measured`, `proposed`).
- **Minimum Complete Build (Part I baseline):** Configurable SLI + exclusions + multi-window burn rate; attribution with evidence + ruled-out alternative; blast radius + severity; recovery ladder + safety classification + approval gate; idempotent execution + audit + replay suppression; verified closure; operator UI + history.
- **Optional Extensions:** Live service-mesh/GitOps integration, real Grafana/Prometheus stack, distributed tracing across platform components, OTel collector receiving fixtures, second approval tier for SEV-1, post-incident review generator, scheduled re-evaluation of open incidents.
- **No Mandatory Infrastructure:** No organizer-hosted service, simulator, paid API, container orchestration, cloud deployment, message broker/event bus, blockchain/tamper-proof ledger, vector database, or real cluster/mesh/GitOps controller is required.
