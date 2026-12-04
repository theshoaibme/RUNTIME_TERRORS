---
description: Mandatory project-wide rules for CHA-BAGAN OPS AI — strict accuracy, fast execution, senior engineering quality, plan-first workflow, zero hardcoded text (English & Bangla i18n), and strict shadcn/ui component standards.
---

# CHA-BAGAN OPS AI — Project Agent Rules

**Source of Truth:** Always follow [docs/README.md](./docs/README.md) and the split specifications under `docs/` (`R1–R17`, Scenarios `A–R`, Part II takes precedence over Part I). Never invent unstated requirements or hardcode scenario outcomes.

---

## 1. Strict Discipline, Accuracy & Time Management

- **Zero Rule Violations:** Never break, bypass, or relax any rule in this file. Every rule is mandatory.
- **High Accuracy:** Verify every symbol, endpoint, state transition, guardrail, and metric formula against `docs/` and actual repository files. Never guess or fabricate behavior.
- **Fast Execution:** Manage time strictly—locate files with targeted searches, read only needed line ranges, avoid redundant exploration, and execute directly once planned.

---

## 2. Plan-First & Senior-Level Engineering

- **Plan Before Coding:** Before writing or modifying code, inspect existing code (`inspect → reuse → extend → create only when necessary`) and form a clear, modular plan.
- **Hexagonal Architecture (Ports & Adapters):**
  - Keep the **domain core** (SLO arithmetic, exclusions, attribution, safety chain, guardrails, lifecycle, audit model) completely free of framework, database driver, HTTP client, LLM SDK, telemetry client, Git, or Kubernetes imports.
  - Communicate with external systems strictly through defined ports (`MetricsQuery`, `LogQuery`, `TraceQuery`, `ChangeEvent`, `Remediation`, `Reasoning`, `Notification`, `AuditStore`, `Clock`, `IncidentCommand`).
- **Senior Code Quality:**
  - Write type-safe, modular, single-purpose functions with shallow nesting and early returns.
  - Eliminate duplication—extract shared helpers or parameterize variants instead of copy-pasting.
  - Validate inputs at boundaries, handle errors explicitly (including the 5-step API validation order and distinct `409` conflict reasons), and preserve all audit/history records.
  - Keep all imports at the top and remove unused imports.
- **Required Testing:** Maintain automated tests for architecture boundaries, port contracts, safety guards and guardrails (`Input`, `Tool`, `Output`, `Policy`, `Budget`), state transitions + history, idempotent replay, and fault/chaos resilience.

---

## 3. Zero Hardcoding & Bilingual i18n (`en` + `bn`)

- **No Hardcoded Text (Strict):**
  - **NEVER** hardcode any user-facing text, headings, button labels, placeholders, tooltips, table headers, status/severity labels, error messages, or empty states in JSX/TSX, backend responses, or components.
  - Every user-facing string **MUST** use the project's i18n translation keys supporting **both English (`en`) and Bangla (`bn`)** with 100% key parity.
- **No Hardcoded Configuration or Logic:**
  - **NEVER** hardcode SLO objectives, error-budget windows, burn-rate thresholds, exclusion rules, IDs (`REQ-00001`, `INC-004`, etc.), roles, permissions, URLs, ports, secrets, or scenario outcomes.
  - Load all thresholds, exclusions, and adapter selections from configuration.

---

## 4. UI & `shadcn/ui` Component Standards

- **No Unnecessary Borders:** Do **not** add decorative `border` / `border-*` classes where spacing, typography, or subtle surface contrast already defines hierarchy.
- **No Unnecessary Shadows:** Do **not** add `shadow-*` / drop-shadow classes. Keep surfaces clean and flat.
- **No Unnecessary Icons:** Do **not** add decorative icons next to headings, labels, cards, or buttons. Use icons only when they carry essential functional meaning (e.g., status indicator, collapse toggle, close action).
- **Strict `shadcn/ui` Conventions:**
  - Always use `shadcn/ui` primitives (`Button`, `Badge`, `Card`, `Table`, `Tabs`, `Dialog`, `Select`, etc.) and follow default `Button` sizes and variants unless a specific variant is functionally required.
  - Do not override `shadcn/ui` base styling with ad-hoc custom CSS or inline styles.
- **Small, Split Components:**
  - Keep UI components small, focused, and single-purpose.
  - Split complex views (e.g., SLI breakdown, attribution evidence, blast radius, recovery ladder, trajectory viewer, kill switch) into small, composable subcomponents—never write monolithic page files.
