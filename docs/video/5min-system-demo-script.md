# CHA-BAGAN OPS AI — 5-Minute Full-System Video Script (00:00 – 05:00)

> **Format:** 1920×1080 @ 30fps MP4 (`H.264`) | **Duration:** ~300s (5 minutes) | **Style:** Real browser interaction with animated cursor, click ripples, and dynamic zoom-in keyframes.

---

## Scene 1: Public Landing Page (`/`) — `00:00 – 00:35` (35s)
- **Visual & Cursor Action:**
  - Load `http://localhost:5173/` in clean public mode.
  - Smoothly move cursor over the Hero headline & primary CTA, toggle **EN / BN** language button (`বাংলা` ↔ `English`) and **Dark / Light** theme toggle.
  - Scroll down to the **Interactive System Architecture Diagram** (`ArchitectureDiagram`), click zoom-in (`+`) and pan across the Hexagonal Ports & Adapters layers.
  - Scroll through the Core Capabilities & Role overview cards.
- **Zoom-In Target:** Interactive Architecture Diagram (`1.35x`).
- **Narration / Caption:**
  - `00:00 – 00:12`: "Welcome to CHA-BAGAN OPS AI — a production-grade autonomous SRE and SLO incident operations platform built with Hexagonal Architecture."
  - `00:12 – 00:24`: "It supports full English and Bangla bilingual i18n, adaptive dark and light themes, and an interactive architecture explorer."
  - `00:24 – 00:35`: "Every domain calculation — from SLO burn rates to 5-layer AI guardrails — runs independently of external adapters."

---

## Scene 2: Public OpenAPI 3.1 Docs (`/docs`) — `00:35 – 01:00` (25s)
- **Visual & Cursor Action:**
  - Click **API Docs** in `LandingHeader` to navigate to `/docs` (no login required).
  - Click tag filter tabs (`Health`, `SLO & Telemetry`, `All Endpoints`), type `workers` in the search input, then clear it.
  - Scroll to `GET /healthz` and click **Try Live** to execute a live request against the core API.
- **Zoom-In Target:** `GET /healthz` live `HTTP 200` JSON response card (`1.45x`).
- **Narration / Caption:**
  - `00:35 – 00:48`: "Our Public API Documentation at /docs is powered by an OpenAPI 3.1 specification covering all 56 backend endpoints across 8 operational domains."
  - `00:48 – 01:00`: "Developers can filter by tag, search endpoints, download the spec, or click Try Live to test real API responses directly in the browser."

---

## Scene 3: Authentication & Role Entry (`/login`) — `01:00 – 01:20` (20s)
- **Visual & Cursor Action:**
  - Click **Back to App / Login** to open `/login`.
  - Hover over the Credentials tab and Git Token (GitHub/GitLab) tab, then move to **Quick Demo Access**.
  - Click the **SRE** demo operator button to enter the authenticated Command Center.
- **Zoom-In Target:** Quick Demo Access role cards (`1.40x`).
- **Narration / Caption:**
  - `01:00 – 01:10`: "Operators authenticate via credentials, GitHub or GitLab tokens, or role-based demo profiles."
  - `01:10 – 01:20`: "Let's sign in first as an SRE to inspect live telemetry, incident attribution, and autonomous recovery."

---

## Scene 4: Command Center Overview (`/dashboard`) — `01:20 – 01:50` (30s)
- **Visual & Cursor Action:**
  - Arrive on `/dashboard`. Hover across the **ReUI Sparkline KPI Grid** and **Radial Health Charts**.
  - Open the Scenario / Incident selector or inspect the active incident row in `IncidentDataGrid`.
- **Zoom-In Target:** ReUI Sparkline & Radial KPI cards (`1.35x`).
- **Narration / Caption:**
  - `01:20 – 01:35`: "The Command Center Overview surfaces real-time SLI health, error budget burn rate, active incidents, and service telemetry using ReUI sparkline and radial gauges."
  - `01:35 – 01:50`: "Each incident tracks its exact lifecycle state, severity, confidence score, and pending approval status."

---

## Scene 5: SLI & Error Budget Breakdown (`/sli`) — `01:50 – 02:15` (25s)
- **Visual & Cursor Action:**
  - Click **SLI & Budget** in the sidebar.
  - Scroll through the **SLI Error Rate**, **Burn Rate (`142x`)**, and **Exclusions Breakdown** (`Health probes`, `4xx client errors`, `Retry amplification`).
- **Zoom-In Target:** Exclusions Breakdown & Burn Rate panel (`1.40x`).
- **Narration / Caption:**
  - `01:50 – 02:02`: "In SLI & Error Budget, the domain engine computes exact multi-window burn rates and remaining error budget without double-counting."
  - `02:02 – 02:15`: "Configured exclusion rules automatically filter out synthetic health probes, client 4xx noise, and retry amplification."

---

## Scene 6: Root Cause Attribution & Blast Radius (`/attribution`) — `02:15 – 02:40` (25s)
- **Visual & Cursor Action:**
  - Click **Attribution** in the sidebar.
  - Inspect the **Blast Radius** affected services and **Change-Correlation Evidence** (`DestinationRule/ledger-service`, traces, logs, and recent deployments).
- **Zoom-In Target:** Change-Correlation Evidence card (`1.40x`).
- **Narration / Caption:**
  - `02:15 – 02:28`: "Root Cause Attribution correlates telemetry spikes with recent infrastructure and GitOps changes to pinpoint the exact culprit."
  - `02:28 – 02:40`: "Operators see blast radius, confidence scores, and correlated trace and deployment evidence in one view."

---

## Scene 7: 4-Step Recovery Ladder & Safety Chain (`/recovery`) — `02:40 – 03:10` (30s)
- **Visual & Cursor Action:**
  - Click **Recovery** in the sidebar.
  - Hover over the **Safety Chain** checks (recent human change `< 30m`, emergency pattern guard, GitOps self-heal guard) and **4-Step Recovery Ladder** (`Propose → Approve → Execute → Verify/Close`).
  - Click through an available recovery action or inspect the timeline steps.
- **Zoom-In Target:** 4-Step Recovery Ladder & Safety Chain (`1.40x`).
- **Narration / Caption:**
  - `02:40 – 02:55`: "Every remediation passes through a deterministic Safety Chain — blocking unsafe edits during recent human deploys or GitOps drift."
  - `02:55 – 03:10`: "The 4-Step Recovery Ladder enforces strict state transitions from Propose and Approve to Execute, Verification, and Closure."

---

## Scene 8: Autonomous AI Agent, Guardrails & Kill Switch (`/agent`) — `03:10 – 03:40` (30s)
- **Visual & Cursor Action:**
  - Click **Agent** in the sidebar.
  - Inspect the **5 Guardrail Layers** (`Input`, `Tool`, `Output`, `Policy`, `Budget`), **Trajectory Viewer**, and **Global Kill Switch** control.
- **Zoom-In Target:** 5-Layer Guardrails & Kill Switch panel (`1.40x`).
- **Narration / Caption:**
  - `03:10 – 03:25`: "The Autonomous AI Agent operates inside 5 strict guardrail layers — Input, Tool, Output, Policy, and Token/Action Budget."
  - `03:25 – 03:40`: "Every reasoning step is auditable in the Trajectory Viewer, and operators can halt all autonomous actions instantly with the Global Kill Switch."

---

## Scene 9: Durable Workers, Live SSE Logs & Observability (`/workers`, `/logs`, `/observability`) — `03:40 – 04:10` (30s)
- **Visual & Cursor Action:**
  - Click **Workers** (`/workers`) — inspect Durable Outbox queue, worker heartbeat, and retry counts (~10s).
  - Click **Logs** (`/logs`) — filter live SSE logs and click a log row to open `LogDetailSheet` (~10s).
  - Click **Observability** (`/observability`) — inspect service health and circuit-breaker fallback status (~10s).
- **Zoom-In Target:** Outbox Queue & `LogDetailSheet` (`1.35x`).
- **Narration / Caption:**
  - `03:40 – 03:50`: "Durable Outbox Workers guarantee idempotent background execution and safe recovery even after worker stalls."
  - `03:50 – 04:00`: "Live SSE Log Streaming provides instant filtering and full structured payload inspection."
  - `04:00 – 04:10`: "Observability tracks OTel, Prometheus, and LLM adapter circuit breakers with automatic degraded-mode fallback."

---

## Scene 10: Post-Incident Review & Alerts Config (`/pir`, `/alerts`) — `04:10 – 04:30` (20s)
- **Visual & Cursor Action:**
  - Click **PIR** (`/pir`) — inspect post-incident review timeline and audit history (~10s).
  - Click **Alerts** (`/alerts`) — inspect alert rules and SLO threshold configurations (~10s).
- **Zoom-In Target:** PIR Audit Timeline & Alert Rules (`1.35x`).
- **Narration / Caption:**
  - `04:10 – 04:20`: "Post-Incident Review captures the full immutable audit trail, timeline, and lessons learned."
  - `04:20 – 04:30`: "Alerts & SLO Config lets authorized leads tune burn-rate thresholds, windows, and alert routing."

---

## Scene 11: All 4 Roles One-by-One & Profile (`/profile` + Role Switcher) — `04:30 – 05:00` (30s)
- **Visual & Cursor Action:**
  - Click **Profile** (`/profile`) to show the active **SRE** role & permissions matrix.
  - Open the top-right **Profile Dropdown Menu** and switch through each remaining role one-by-one:
    1. **Platform Lead (`platform`)** — All 11 nav items + `incident:approve` & `slo:configure`.
    2. **Service Owner (`owner`)** — Sidebar dynamically scopes to 7 service-owner sections (`overview`, `attribution`, `recovery`, `logs`, `pir`, `alerts`, `profile`).
    3. **Engineering Manager (`manager`)** — Sidebar dynamically scopes to 6 executive/escalation sections (`overview`, `sli`, `observability`, `pir`, `alerts`, `profile`) with `incident:escalate` & `agent:kill_switch`.
- **Zoom-In Target:** Sidebar Navigation + Role Permissions Matrix (`1.40x`).
- **Narration / Caption:**
  - `04:30 – 04:40`: "Role-Based Access Control dynamically adapts both navigation and backend API enforcement across four distinct operator roles."
  - `04:40 – 04:50`: "Platform Leads gain full approval and SLO configuration rights, while Service Owners focus on attribution, recovery, and PIR."
  - `04:50 – 05:00`: "Engineering Managers get executive SLI, observability, escalation, and kill-switch controls — completing the end-to-end CHA-BAGAN OPS AI platform."
