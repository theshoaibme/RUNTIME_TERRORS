# CHA-BAGAN OPS AI — Submission Guide & Readiness Checklist

**Event:** AI Builders Hackathon 2026 — Grand Finale (Metropolitan University, Sylhet; powered by Phitron, organized by MU CSE Society / MU CSE Fest 2026)  
**Primary Track:** Agentic AI & Autonomous Systems (FinTech — *Kolapata Pay*)  
**Time Zone Convention:** Bangladesh Standard Time (`UTC+6` / `Asia/Dhaka`). Timestamps are stored normalized to UTC and displayed in `UTC+6`.

---

## 1. Four Required Deliverables

1. **Runnable Application (`R1–R17`, Scenarios `A–R`)**  
   Implements Part I (`R1–R6`) and Part II (`R7–R17`, which takes precedence) with persistent SQLite WAL demo data and reproducible baseline (`A–H`) and advanced (`I–R`) scenarios.
2. **Dedicated GitHub Repository**  
   Contains full source code, dependency lockfiles (`bun.lock`, `package.json`), configuration examples (`.env.example`, `config/`), architecture artifacts (`docs/adr/`, `docs/c4/`, `docs/architecture/`), and meaningful commit history.
3. **Comprehensive `README.md`**  
   Documents setup, configuration, startup commands, demo roles, data reset/seed steps, API guidance, AI approach, external dependencies, attribution, and known limitations.
4. **On-Site Demonstration (3-Minute Demo + 2-Minute Q&A)**  
   Live walkthrough of the core workflow, safety chain, bounded agent guardrails, and technical architecture.

---

## 2. Pre-Freeze Verification Commands

Run all checks before recording the final commit hash:

```bash
# 1. Hexagonal architecture boundary verification
make test-arch

# 2. All core unit, contract, safety, guardrail, replay, chaos, and i18n tests
make test

# 3. Strict TypeScript checks across all workspaces
make typecheck

# 4. Linting and production build
make lint
make build
```

---

## 3. Live Demo Walkthrough (3 Minutes)

1. **System Overview & Scenario Replay (`R1`, `R14`)**  
   - Open `http://localhost:5173` (or `http://localhost:8080` via Docker + Nginx).
   - Select **Scenario A** (Envoy upstream connection pool overflow) and show the **SLI & Budget** view: user-visible SLI, multi-window burn rate, and exclusion breakdown (`canary_route`, `mesh_local_ratelimit`, `retry_deduplication`) with side-by-side `SLI Without Rule` vs `Current SLI`.
2. **Root-Cause Attribution (`R2`, `R3`)**  
   - Open **Attribution** to show `DestinationRule/ledger-service`, field diff (`200 -> 20`), ruled-out alternatives, and evidence links.
   - Replay **Scenario P** (insufficient evidence) to demonstrate calibrated abstention (`NEEDS_REVIEW`) instead of fabricated confidence.
3. **Safety Chain & Recovery Ladder (`R4`, `R5`, `R6`)**  
   - Open **Recovery** to show the 8-gate Chain-of-Responsibility safety checks, approval workflow (`Approve` / `Reject` / `Edit` / `Run Fix` / `Verify Fix` / `Close Case`), and GitOps conflict avoidance.
4. **Bounded Agent, 5 Guardrails & Kill Switch (`R15`, `R16`)**  
   - Open **AI Control** and replay **Scenario Q** (prompt injection quarantine) or **Scenario R** (malformed/looping LLM output caught by `Output` and `Budget` guardrails).
   - Trigger the global **Kill Switch** to drop all incidents to `L0` (Observe) in one action.
5. **Bilingual UI & Role-Based Access (`en` / `bn`)**  
   - Toggle between `English` and `বাংলা` (`bn`) and switch roles (`SRE on Call`, `Platform Engineer`, `Service Owner`, `Engineering Manager`) in the top bar.

---

## 4. Code Freeze & Submission Procedure

- Provide the GitHub repository URL to the judging panel at checkpoint review.
- Never commit real credentials or `.env` files; only `.env.example` with placeholder values is committed.
- Verify the final commit hash before code freeze:

```bash
git rev-parse HEAD
git status -s
```

### Final Readiness Checklist

- [ ] A teammate or judge can follow `README.md` from scratch and start the application
- [ ] `R1–R17` workflows are visible and interactive in the live UI
- [ ] Baseline (`A–H`) and advanced (`I–R`) scenarios can be replayed cleanly
- [ ] Incidents, budgets, and audit history survive page refresh and server restart (SQLite WAL)
- [ ] All automated tests (`make test-arch`, `make test`, `make typecheck`, `make build`) pass with 0 errors
- [ ] Repository is pushed, accessible, and the frozen commit hash is recorded
