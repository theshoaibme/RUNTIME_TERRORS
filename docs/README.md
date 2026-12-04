# CHA-BAGAN OPS AI — Documentation Index

**Source:** [CHA-BAGAN-OPS-AI-statement.docx.md](../CHA-BAGAN-OPS-AI-statement.docx.md)  
**Event:** AI Builders Hackathon 2026 — Grand Finale Problem Statement and Student Implementation Guide (4–5 December 2026, Metropolitan University, Sylhet; powered by Phitron, organized by MU CSE Society / MU CSE Fest 2026).  
**Primary Track:** Agentic AI & Autonomous Systems (Domain: FinTech).  
**Time Zone Convention:** All dates and times use Bangladesh Standard Time (`UTC+6`). Store timestamps normalized to UTC and display them in `UTC+6`.

> **Part I & Part II Precedence:** Both Part I (Sections 1–16, Appendices A–D) and Part II (Sections 17–21) are required. Where Part I describes `R1–R6` as the complete required build, **Part II takes precedence**: the required build is **`R1–R17`** and **Scenarios `A–R`**. Sections `14A–14D` remain stretch scope except where Part II requires them (`R13` needs the three `14B` alerts; `R17` makes `14A`'s load-balanced instances required).

---

## Core Mission

Build a service-mesh incident platform that decides whether an SLO is actually burning, attributes the failure to a specific configuration change, proposes a safe recovery action, and refuses to act when a human or a second controller already owns the outcome.

Three core distinctions:
1. *A dashboard error rate is not the user-visible error rate.*
2. *A failing service is usually not the broken thing.*
3. *A fix that fights another controller is worse than no fix.*

---

## Documentation Map

| Document | Contents | Source Sections |
| :--- | :--- | :--- |
| [domain-and-requirements.md](./domain-and-requirements.md) | Fictional Kolapata Pay domain, services & owners, control-plane objects, GitOps repos, severity levels, baseline boundaries, out-of-scope, 3 core decisions, `R1–R17` requirements, Part I errata & clarifications, Appendices B, C, D | §§ 2–6, 17, 18, App. B–D |
| [system-architecture.md](./system-architecture.md) | 5-stage & 8-stage workflows, Hexagonal Architecture (Ports & Adapters), 10 design patterns, 5 ADRs & C4 diagrams, `14A–14D` production-shaped scope, Collect/Correlate (`R7`, `R9`), Multi-instance Serving (`R17`), no mandatory infrastructure | §§ 14, 18 (`R7`, `R9`, `R13`, `R17`), 19 |
| [backend.md](./backend.md) | Identity & deduplication policy, 10-status lifecycle state machine & transitions, 9 data record shapes, `CFG-014` worked example, 14 suggested API endpoints, error status semantics & 5-step validation order, AI integration, bounded agent (`L0–L3`), 5 guardrail layers, Appendix A telemetry fixtures | §§ 7–12, 20, App. A |
| [frontend.md](./frontend.md) | Target user roles & role switching, required operator UI views (SLI/exclusions, attribution/evidence, blast radius, recovery ladder/approval, history), live observability dashboard & 3 alerts, degraded mode, bounded agent UI controls (trajectory replay, kill switch, plan editing, takeover) | §§ 2, 7, 14, 14B, 20 |
| [scenarios-and-verification.md](./scenarios-and-verification.md) | Baseline scenarios `A–H`, advanced scenarios `I–R`, additional checks, explicit non-targets, Section 14D Rules of Evidence, architecture/contract/unit/replay/chaos testing, FAQ | §§ 13, 14D, 16, 19, 21 |
| [diagrams.md](./diagrams.md) | All 14 extracted PNG figures from the statement (`docs/assets/image1.png`–`image14.png`) with exact captions, plus Mermaid diagrams mirroring the statement's workflows, state machine, hexagonal ports, safety chain, and bounded agent loop | All figures + §§ 9, 18–20 |

---

## Challenge at a Glance (Section 1)

| Item | Requirement |
| :--- | :--- |
| **Core scope** | `R1–R6` (Part I, §§ 5–6) + `R7–R17` (Part II, §§ 18–20) |
| **AI** | Substantive AI capability using telemetry, configuration diffs, and commit history (bounded agent under human control) |
| **Minimum demonstration language** | English; Bangla support is optional |
| **Data** | Fictional starter records in the guide and telemetry fixtures in Appendix A (`fixtures/` + `fixtures/corrected/`, `fixtures/advanced/`, `fixtures/agentic/`) |
| **External dependency** | No organizer-hosted service, simulator, or paid API is required |
| **Interface** | Working interactive application; web, desktop, or mobile is acceptable |
| **Deployment** | Local execution accepted; cloud deployment optional |
| **Evaluation** | Development evaluation: 85 marks (determines Top 15); Final presentation: 15 marks (3-minute presentation + live demo, then 2-minute Q&A) |

---

## Your First Hour (Section 4.6)

1. **Load the fixtures.** Pick Scenario A from Appendix A. Read one request observation and one metric series end to end.
2. **Make a table of requests.** One row per request: `timestamp`, `route`, `outcome`, `attempt_number`, `is_canary`, `mesh_rejected`.
3. **Compute the indicator.** Apply the three exclusions and divide successful user-visible requests by total user-visible requests. Print the result alongside the number without each exclusion (`R1` core).
4. **Compute the burn rate.** From the indicator and SLO over a long window and a short window.
5. **Hard-code nothing.** Exclusions, windows, and SLO belong in configuration, not constants in code.

---

## Deliverables & Submission Procedure (Section 15)

### Four Required Deliverables
1. Runnable application implementing `R1–R17` (Part II overrides `R1–R6`), with persistent demo data and the baseline & advanced scenarios available.
2. Dedicated GitHub repository with source, dependency information, and meaningful commits made during the competition.
3. `README` explaining setup, configuration, startup commands, demo roles, data reset/seed steps, AI approach, external dependencies, attribution, and known limitations.
4. On-site demonstration of the core workflow and technical explanation at the scheduled reviews.

*(Architecture diagrams, automated tests, and recorded backup demonstrations are helpful; Part II § 19 explicitly requires 5 ADRs, a C4 context/container diagram, and architecture/contract/unit/replay/chaos tests.)*

### Submission Procedure & Code Freeze
- Provide the repository URL to the assigned judging panel at the checkpoint review.
- By code freeze, the completed source and runnable application must be available at the team's workstation, with the final commit hash identified to the judges.
- Do not commit credentials; provide a configuration example with placeholder values.
- Modifying source code, prompts, models, or other implementation artifacts after code freeze is prohibited.

### Final Readiness Check
- [ ] A teammate can follow the `README` and start the application
- [ ] `R1–R6` (and Part II `R7–R17`) are visible in the demo and the AI contribution is explainable
- [ ] The baseline (`A–H`) and advanced (`I–R`) scenarios can be reproduced
- [ ] Incidents, budgets, and history survive refresh and restart
- [ ] The repository is accessible and the frozen commit is identifiable
- [ ] Every member can explain their contribution
