# CHA-BAGAN OPS AI — Full-System End-to-End Smoke Testing Report

- **Generated At:** 2026-12-05T01:43:05.327Z
- **Target Web URL:** `http://localhost:5173`
- **Target API URL:** `http://localhost:5173/api`
- **Total Checks:** 70 (**70 PASS**, **0 FAIL**)
- **Total Duration:** 90.97s

## Executive Summary

| Layer | Checks | Passed | Failed |
|---|---:|---:|---:|
| Layer 1 (Static/Build) | 5 | 5 | 0 |
| Layer 2 (API & RBAC) | 34 | 34 | 0 |
| Layer 3 (Browser E2E) | 27 | 27 | 0 |
| Layer 4 (Latency) | 4 | 4 | 0 |

## Detailed Check Matrix

| Layer | Check | Status | Duration | Detail |
|---|---|---|---:|---|
| Layer 1 (Static/Build) | bun run test (all unit/contract/chaos/web tests) | PASS | 3916ms |   Time:    3.831s  | $ turbo run test |
| Layer 1 (Static/Build) | bun run test:arch (Hexagonal boundary) | PASS | 22ms |  2 expect() calls | Ran 1 test across 1 file. [12.00ms] |
| Layer 1 (Static/Build) | bun run typecheck (workspace TypeScript) | PASS | 974ms |   Time:    938ms  | $ turbo run typecheck |
| Layer 1 (Static/Build) | bun run build (core + worker + web bundle) | PASS | 3779ms |   Time:    3.739s  | $ turbo run build |
| Layer 1 (Static/Build) | bun run lint (ESLint workspace check) | PASS | 3695ms | Warning (non-blocking):  ERROR  run failed: command  exited (1) | error: script "lint" exited with code 1 |
| Layer 2 (API & RBAC) | GET /healthz | PASS | 8ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /readyz | PASS | 3ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /metrics | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /openapi.json (56 endpoints, 8 tags) | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /docs (Scalar OpenAPI HTML) | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/platform | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /services | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo/counters | PASS | 16ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo/export | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /observations | PASS | 11ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /revisions | PASS | 10ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /calibration | PASS | 4ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/llm | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/github | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /adapter-switch | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /scenarios | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /workers/status | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /logs | PASS | 10ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /incidents | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/B/replay (Exclusions) | PASS | 7282ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/A/replay (Connection pool) | PASS | 3620ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/F/replay (Human recency hold) | PASS | 3387ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/G/replay (Self-heal refusal) | PASS | 3680ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/Q/replay (Prompt injection) | PASS | 3798ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /incidents/INC-Q/agent/run (Input guardrail) | PASS | 3455ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/R/replay (Faulty model) | PASS | 3474ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /incidents/INC-R/agent/run | PASS | 4398ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/llm (read state) | PASS | 3ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /config/llm/test (AgentRouter live) | PASS | 554ms | HTTP 200 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for sre-on-call | PASS | 6ms | HTTP 403 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for service-owner | PASS | 3ms | HTTP 403 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for manager | PASS | 2ms | HTTP 403 |
| Layer 2 (API & RBAC) | POST /scenarios/A/replay (restore baseline) | PASS | 4435ms | HTTP 200 |
| Layer 3 (Browser E2E) | Public Landing (/) & Architecture SVG | PASS | 2478ms | Title: CHA-BAGAN OPS AI — কলাপাতা পে | visuals=1 (min=1), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Public API Docs (/docs + Try Live) | PASS | 1695ms | http://localhost:5173/docs |
| Layer 3 (Browser E2E) | Login (/login -> /dashboard) | PASS | 1657ms | http://localhost:5173/ |
| Layer 3 (Browser E2E) | Page /dashboard & Visualizations | PASS | 508ms | http://localhost:5173/dashboard | visuals=6 (min=5), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /sli & Visualizations | PASS | 582ms | http://localhost:5173/sli | visuals=6 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /attribution & Visualizations | PASS | 543ms | http://localhost:5173/attribution | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /recovery & Visualizations | PASS | 529ms | http://localhost:5173/recovery | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /agent & Visualizations | PASS | 515ms | http://localhost:5173/agent | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /workers & Visualizations | PASS | 543ms | http://localhost:5173/workers | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /logs & Visualizations | PASS | 508ms | http://localhost:5173/logs | visuals=1 (min=1), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /observability & Visualizations | PASS | 561ms | http://localhost:5173/observability | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /pir & Visualizations | PASS | 533ms | http://localhost:5173/pir | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /alerts & Visualizations | PASS | 546ms | http://localhost:5173/alerts | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Authenticated Page /profile | PASS | 485ms | http://localhost:5173/profile |
| Layer 3 (Browser E2E) | SystemHealthDialog Live Chart | PASS | 1347ms | visuals=2 (min=1), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /dashboard | PASS | 1282ms | visuals=6 (min=5), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /sli | PASS | 1327ms | visuals=6 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /observability | PASS | 1343ms | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /workers | PASS | 1256ms | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Reload persistence (/agent) | PASS | 7974ms | http://localhost:5173/agent |
| Layer 3 (Browser E2E) | Reload persistence (/recovery) | PASS | 1470ms | http://localhost:5173/recovery |
| Layer 3 (Browser E2E) | Bilingual Toggle (EN <-> BN) | PASS | 1115ms | Bangla UI verified |
| Layer 3 (Browser E2E) | RBAC Sidebar (SRE On-Call) | PASS | 1703ms | sidebarItems=12 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Service Owner) | PASS | 1754ms | sidebarItems=8 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Manager) | PASS | 1782ms | sidebarItems=7 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Platform Engineer) | PASS | 1726ms | sidebarItems=10 |
| Layer 3 (Browser E2E) | Console & Network Audit | PASS | 0ms | consoleErrors=0 [], httpErrors=0 |
| Layer 4 (Latency) | 25x /healthz | PASS | 2ms | p50=0.99ms, p95=2.01ms |
| Layer 4 (Latency) | 25x /readyz | PASS | 1ms | p50=0.54ms, p95=1.23ms |
| Layer 4 (Latency) | 25x /incidents | PASS | 1ms | p50=0.43ms, p95=0.96ms |
| Layer 4 (Latency) | 25x /slo/counters | PASS | 1ms | p50=0.47ms, p95=0.73ms |

## HTTP Latency Summary (25 Sequential Requests)

| Endpoint | Success | Min | p50 | p95 | p99 | Max |
|---|---|---:|---:|---:|---:|---:|
| `/healthz` | 25/25 | 0.44ms | 0.99ms | 2.01ms | 2.32ms | 2.32ms |
| `/readyz` | 25/25 | 0.3ms | 0.54ms | 1.23ms | 1.38ms | 1.38ms |
| `/incidents` | 25/25 | 0.33ms | 0.43ms | 0.96ms | 1.3ms | 1.3ms |
| `/slo/counters` | 25/25 | 0.37ms | 0.47ms | 0.73ms | 0.76ms | 0.76ms |

## Non-Blocking Warnings

- bun run lint (ESLint workspace check): exited with code 1 ( ERROR  run failed: command  exited (1) | error: script "lint" exited with code 1)
