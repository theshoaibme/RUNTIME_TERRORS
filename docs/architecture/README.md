# CHA-BAGAN OPS AI — System Architecture

Clean, minimal draw.io architecture diagrams for **CHA-BAGAN OPS AI** (`R1–R17`, Scenarios `A–R`). Editable `.drawio` sources are in this folder and exported PNGs are in [`png/`](./png/).

## Diagrams

0. **[`system-architecture.drawio`](./system-architecture.drawio)** ([PNG](./png/system-architecture.png)) — **Total System Architecture**
   - Three columns: operators, mesh and telemetry sources; the platform (serving with Nginx, two API instances, worker and shared store; the hexagonal core; adapters); configuration, quality gates and external targets.
   - Generated from one layout by [`scripts/diagrams/system-architecture.ts`](../../scripts/diagrams/system-architecture.ts), which writes both the `.drawio` file and the PNG. Edit the script, then run `bun run scripts/diagrams/system-architecture.ts`.

1. **[`01-system-overview.drawio`](./01-system-overview.drawio)** ([PNG](./png/01-system-overview.png)) — **System Overview**
   - 4-layer stack: Presentation (`Operator UI`) → Multi-Instance Serving (`R17`: Load Balancer, API #1 & #2, Shared Store, Background Worker) → Hexagonal Domain Core → Swappable Adapters & External Systems (`OTel`, 4 `ChangeEvent` sources, GitOps PR, LLM/Alerts).
2. **[`02-hexagonal-ports.drawio`](./02-hexagonal-ports.drawio)** ([PNG](./png/02-hexagonal-ports.png)) — **Hexagonal Architecture (Ports & Adapters)**
   - `IncidentCommand` driving port, zero-import Domain Core, and 1-to-1 mapping of all 9 driven ports (`MetricsQuery`, `LogQuery`, `TraceQuery`, `ChangeEvent`, `Remediation`, `Reasoning`, `Notification`, `AuditStore`, `Clock`).
3. **[`03-incident-lifecycle.drawio`](./03-incident-lifecycle.drawio)** ([PNG](./png/03-incident-lifecycle.png)) — **10-State Incident Lifecycle**
   - Event-sourced state machine (`DETECTED` through `RESOLVED`) with human/safety return paths (`NEEDS_REVIEW`, `AWAITING_APPROVAL`, `ESCALATED`).
4. **[`04-agent-safety-guardrails.drawio`](./04-agent-safety-guardrails.drawio)** ([PNG](./png/04-agent-safety-guardrails.png)) — **Bounded Agent, Guardrails & Safety Saga**
   - 5 external guardrail layers (`R15–R16`), human checkpoints (`L0–L3`, Kill Switch), 8-step Safety Chain (`R4`), and compensable GitOps Revert Saga (`R11–R12`).
