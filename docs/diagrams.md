# Diagrams and Visual Reference

All 14 embedded PNG images from [CHA-BAGAN-OPS-AI-statement.docx.md](../CHA-BAGAN-OPS-AI-statement.docx.md) have been extracted into [`docs/assets/`](./assets/), alongside Mermaid diagrams faithfully representing the workflows, state machine, hexagonal architecture, safety chain, and bounded agent loop described in the statement.

---

## Extracted Figures from the Problem Statement

### Header & Overview Visuals
- **Header Logos:** ![image1](./assets/image1.png) ![image2](./assets/image2.png)
- **Title Workflow (`Observe → Attribute → Decide → Remediate → Verify`):**  
  ![Title workflow diagram](./assets/image3.png)

### Figure 1 — The Five Stages (Section 2)
![Figure 1](./assets/image4.png)  
*Figure 1. The five stages. Each one feeds the next, and each one can end the chain.*

### Figure 2 — The Three Decisions (Section 2)
![Figure 2](./assets/image5.png)  
*Figure 2. The three decisions. Every requirement in Sections 5 and 6 exists to make one of them.*

### Figure 3 — The Attribution Step (Section 5, R2)
![Figure 3](./assets/image6.png)  
*Figure 3. The attribution step. Two plausible readings enter it; only one of the three conclusions on the right is supported by the evidence.*

### Figure 4 — AI & Human Boundary (Section 7)
![Figure 4](./assets/image7.png)  
*Figure 4. Where the AI stops and a person takes over. The two cream boxes are the boundaries: one is the fallback when the model is unavailable, the other is the refusal to act on its own.*

### Figure 5 — Incident Lifecycle (Section 9)
![Figure 5](./assets/image8.png)  
*Figure 5. The lifecycle. The forward path is linear; the three return paths are the ones that decide whether your platform can retry a failed fix, ask a human, or hand over to one.*

### Figure 6 — Illustrative Platform Shape (Section 14)
![Figure 6](./assets/image9.png)  
*Figure 6. One reasonable shape for the platform. The purple box is the part you build; the blue boxes are inputs you read; the green boxes are things you write. Other architectures are acceptable.*

### Figure 7 — Telemetry Path Failover (Section 14C)
![Figure 7](./assets/image10.png)  
*Figure 7. The failover. Either path alone must be enough; if both fail, analysis stops and the operator sees read-only mode.*

### Figure 8 — Collect and Correlate (Part II, R7 & R9)
![Figure 8](./assets/image11.png)  
*Figure 8. Collect and Correlate (R7, R9). Telemetry flows through a real OpenTelemetry Collector into three backends; the core finds evidence by query and reports every failed join as a gap. Rose marks injected pipeline faults.*

### Figure 9 — Hexagonal Architecture (Part II, Section 19)
![Figure 9](./assets/image12.png)  
*Figure 9. Hexagonal architecture. The domain core owns the ports; adapters sit outside and can be swapped by configuration. The architecture test enforces the boundary.*

### Figure 10 — Safety Chain & GitOps Saga (Part II, Section 19)
![Figure 10](./assets/image13.png)  
*Figure 10. The safety chain (Chain of Responsibility) gates every action; GitOps-native remediation runs as a Saga with compensations. Verification separates cause removed from symptom resolved.*

### Figure 11 — Bounded Agent & Guardrails (Part II, Section 20)
![Figure 11](./assets/image14.png)  
*Figure 11. The bounded agent. Untrusted inputs pass an input guardrail; the agent loop acts only through allowlisted tools; output, policy and budget guardrails sit outside the model; humans approve, edit, take over or stop it at any point.*

---

## Mermaid Diagrams (Derived Strictly from Statement Text)

### 1. Eight-Stage Pipeline (Part II, Section 18)

```mermaid
flowchart LR
    Collect["Collect (R7)"] --> Observe["Observe (R1, R8)"]
    Observe --> Correlate["Correlate (R9)"]
    Correlate --> Attribute["Attribute (R2, R10)"]
    Attribute --> Decide["Decide (R3, R4)"]
    Decide --> Remediate["Remediate (R5, R11)"]
    Remediate --> Verify["Verify (R6, R12)"]
    Verify --> Learn["Learn (R14)"]
```

### 2. Incident Lifecycle State Machine (Section 9)

```mermaid
stateDiagram-v2
    [*] --> DETECTED
    DETECTED --> ATTRIBUTING
    ATTRIBUTING --> ATTRIBUTED : Object, field & value named
    ATTRIBUTING --> NEEDS_REVIEW : Insufficient evidence
    NEEDS_REVIEW --> ATTRIBUTING : Reviewer supplies input
    ATTRIBUTED --> PLANNING
    PLANNING --> AWAITING_APPROVAL : Requires human approval
    PLANNING --> EXECUTING : Safe & auto-approved (L3)
    PLANNING --> ESCALATED : Refused / cannot proceed
    AWAITING_APPROVAL --> EXECUTING : Human approves
    AWAITING_APPROVAL --> NEEDS_REVIEW : Human rejects
    EXECUTING --> VERIFYING : Action completed
    EXECUTING --> ESCALATED : Refused / cannot proceed
    VERIFYING --> RESOLVED : Indicator recovered + human closure
    VERIFYING --> PLANNING : Indicator did not recover
    VERIFYING --> ESCALATED : Recovery failed
    ESCALATED --> PLANNING : Human resumes ownership
    RESOLVED --> ATTRIBUTING : Reopened (preserves prior closure)
```

### 3. Hexagonal Architecture — Core, Ports & Adapters (Section 19)

```mermaid
flowchart TB
    subgraph Driving["Driving Side"]
        API_UI["IncidentCommand (API & UI)"]
    end

    subgraph Core["Domain Core (No Framework / SDK / DB Imports)"]
        Domain["SLO Arithmetic · Exclusions · Attribution\nSafety Chain · Guardrails · Lifecycle · Audit Model"]
    end

    subgraph Driven["Driven Ports & Adapters (Swappable by Config)"]
        P1["MetricsQuery\n(Fixture / Live)"]
        P2["LogQuery\n(Fixture / Live)"]
        P3["TraceQuery\n(Fixture / Live)"]
        P4["ChangeEvent\n(Git / GitOps / K8s Audit / Feature Flags)"]
        P5["Remediation\n(Simulated Cluster / Git PR)"]
        P6["Reasoning\n(LLM / Deterministic Rules / Fault Adapter)"]
        P7["Notification"]
        P8["AuditStore"]
        P9["Clock"]
    end

    API_UI --> Domain
    Domain --> P1
    Domain --> P2
    Domain --> P3
    Domain --> P4
    Domain --> P5
    Domain --> P6
    Domain --> P7
    Domain --> P8
    Domain --> P9
```

### 4. Safety Chain (Chain of Responsibility) & GitOps Saga (Section 19, R11)

```mermaid
flowchart LR
    subgraph SafetyChain["Safety Gate (Chain of Responsibility)"]
        G1["Human-Recency (< 30m)"] --> G2["Emergency Pattern"]
        G2 --> G3["Self-Heal Ownership"]
        G3 --> G4["Sync Window"]
        G4 --> G5["Idempotency"]
        G5 --> G6["Blast Radius"]
        G6 --> G7["Autonomy Level (L0–L3)"]
        G7 --> G8["Human Approval"]
    end

    subgraph Saga["Git-Native Remediation Saga (R11, Compensable)"]
        S1["Safety Chain"] --> S2["Revert PR"]
        S2 --> S3["Human Approval & CI"]
        S3 --> S4["Sync Confirmed"]
        S4 --> S5["Verify (Cause Removed + Symptom Resolved)"]
    end

    G8 --> S1
```

### 5. Bounded Agent & Guardrails (Section 20, R15–R16)

```mermaid
flowchart TB
    Untrusted["Untrusted Inputs\n(Logs, Commits, PRs, Spans)"] --> InputGuard["Input Guardrail\n(Data only, flag prompt injection)"]
    InputGuard --> AgentLoop["Bounded Agent Loop\n(Observe -> Plan -> Act -> Reflect)"]
    AgentLoop --> ToolGuard["Tool Guardrail\n(Allowlisted tools, schema, dry-run, idempotency key)"]
    ToolGuard --> OutputGuard["Output Guardrail\n(JSON schema, real evidence IDs, no invented %)"]
    OutputGuard --> PolicyGuard["Policy Guardrail\n(Safety Chain outside model)"]
    PolicyGuard --> BudgetGuard["Budget Guardrail\n(Max steps, tools, tokens, wall-clock, loop detection)"]
    Human["Human Operator\n(Approve / Edit / Take Over / Kill Switch -> L0)"] <--> AgentLoop
    Human <--> PolicyGuard
```
