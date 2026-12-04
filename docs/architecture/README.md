# CHA-BAGAN OPS AI — System Architecture

This directory contains the clean, minimal draw.io architecture diagrams for **CHA-BAGAN OPS AI** (`R1–R17`, Scenarios `A–R`), aligned with [`AGENTS.md`](../../AGENTS.md) and [`docs/system-architecture.md`](../system-architecture.md).

## Diagrams (2 Core Views)

PNG exports are stored in [`png/`](./png/) alongside the editable `.drawio` sources.

1. **[`system-architecture.drawio`](./system-architecture.drawio)** ([PNG](./png/system-architecture.png)) — **Total System & C4 Container / Hexagonal Topology**
   - **External & Telemetry Pipeline (`R7`, `R9`, `R10`):** Kolapata Pay service mesh → OpenTelemetry Collector (`otlp`, `prometheus`, `memory_limiter`, `batch`, `resource`, `transform`, `tail_sampling`) → local signal backends + Appendix A fixtures + 4 `ChangeEvent` sources (Git, GitOps, K8s Audit, Feature Flags) + LLM provider + 3 `14B` alert targets.
   - **Serving Topology (`R17`, `14A`):** Next.js / `shadcn/ui` Operator UI (`en` + `bn` i18n) → Local Load Balancer → `≥ 2` API instances (5-step validation order, `/health`, `/ready`) + Separate Background Worker + Shared Persistent Store (incidents, event stream, transactional outbox, idempotency keys).
   - **Hexagonal Domain Core (Zero External Imports):** `IncidentCommand` driving port, 8-stage Pipes & Filters pipeline, SLO/Exclusion engine (`R1`, `R8`), Attribution & Blast Radius (`R2`, `R3`, `R10`), 10-state FSM & Event-Sourced Audit (`R5`, `R6`, `R14`), 8-step Safety Chain & GitOps Saga (`R4`, `R11`), Bounded Agent + 5 Guardrail layers (`R15`, `R16`), and 9 driven ports.
   - **Swappable Adapters (`14C`):** Live vs. Fixture telemetry failover, 4-source `ChangeEvent`, Git PR vs. Simulated Cluster remediation, LLM + Deterministic Rules + Fault adapter with Circuit Breaker/Bulkhead/Retry Budget, and fail-closed / degraded-mode rules.

2. **[`incident-agent-flow.drawio`](./incident-agent-flow.drawio)** ([PNG](./png/incident-agent-flow.png)) — **Incident Lifecycle, Safety Chain & Bounded Agent Flow**
   - **10-State Lifecycle FSM (Section 9):** `DETECTED → ATTRIBUTING → ATTRIBUTED / NEEDS_REVIEW → PLANNING → AWAITING_APPROVAL / EXECUTING / ESCALATED → VERIFYING → RESOLVED` with all valid return paths and closure gating.
   - **Bounded Agent & 5 External Guardrail Layers (`R15–R16`):** Input (anti-injection, Scenario `Q`), Tool (allowlist, schema, dry-run, idempotency key), Output (JSON schema, real evidence IDs, no invented %), Policy (safety chain outside model), Budget (steps, tool calls, tokens, wall-clock, hourly cap, loop detection, Scenario `R`), plus Human Checkpoints (`L0–L3`, Kill Switch, Plan Editor, Take Over, Closure Gate).
   - **Safety Chain & Compensable GitOps Saga (`R4`, `R11`, `R12`):** 8 ordered guards, 7-level recovery ladder, 5-step Git Revert PR Saga, and separation of **cause removed** vs. **symptom resolved**.

## Target Codebase Module Layout (Hexagonal)

```text
├── core/                  # Pure domain core (NO framework, DB, HTTP, LLM, OTel, Git, K8s imports)
│   ├── slo/               # SLI arithmetic, configurable exclusions, 4-tier burn-rate ladder (R1, R8)
│   ├── correlation/       # Query-based evidence joining & gap reporting (R9)
│   ├── attribution/       # response_flags × reporter matrix, diff/change ranking, abstention (R2, R10)
│   ├── blast_radius/      # User-visible vs internal amplification, severity SEV-1..3 (R3)
│   ├── lifecycle/         # 10-state FSM, event sourcing, CQRS projections (R5, R6)
│   ├── safety/            # 8-step Chain of Responsibility, recovery ladder, GitOps Saga (R4, R11)
│   ├── agent/             # Bounded agent loop & 5 external guardrail layers (R15, R16)
│   ├── learning/          # Calibration metrics, PIR generation, correction reuse (R14)
│   └── ports/             # IncidentCommand + 9 driven port interfaces
├── adapters/              # Swappable implementations (config-selected)
│   ├── telemetry/         # Live (PromQL/LogQL/TraceQL) + Appendix A Fixture adapters
│   ├── changes/           # Git, GitOps, K8s Audit, Feature Flags + Fixture adapter
│   ├── remediation/       # Git Revert PR Saga + Simulated Cluster adapter
│   ├── reasoning/         # LLM adapter (with circuit breaker) + Rules fallback + Fault adapter
│   ├── persistence/       # Shared store (Incidents, Event Store, Outbox, Idempotency Keys)
│   ├── notification/      # 14B Alerting & notifications
│   └── clock/             # System & deterministic test clocks
├── api/                   # Independently startable API instances (≥ 2 behind local LB, R17)
├── worker/                # Separate background worker polling outbox & running async stages
├── ui/                    # Operator UI (shadcn/ui, en + bn i18n, 4 role views, agent controls)
├── infra/                 # Local OTel Collector config (R7), LB config (R17), local backends
└── tests/                 # Architecture, Port Contract, Guard/FSM Unit, Replay, Chaos tests
```
