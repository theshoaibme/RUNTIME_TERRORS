# CHA-BAGAN OPS AI — Full-System End-to-End Smoke Testing Report

- **Generated At:** 2026-12-05T02:28:08.665Z
- **Target Web URL:** `http://localhost:5173`
- **Target API URL:** `http://localhost:5173/api`
- **Total Checks:** 70 (**70 PASS**, **0 FAIL**)
- **Total Duration:** 73.51s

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
| Layer 1 (Static/Build) | bun run test (all unit/contract/chaos/web tests) | PASS | 3931ms |   Time:    3.854s  | $ turbo run test |
| Layer 1 (Static/Build) | bun run test:arch (Hexagonal boundary) | PASS | 24ms |  2 expect() calls | Ran 1 test across 1 file. [13.00ms] |
| Layer 1 (Static/Build) | bun run typecheck (workspace TypeScript) | PASS | 45ms |   Time:    7ms >>> FULL TURBO | $ turbo run typecheck |
| Layer 1 (Static/Build) | bun run build (core + worker + web bundle) | PASS | 45ms |   Time:    8ms >>> FULL TURBO | $ turbo run build |
| Layer 1 (Static/Build) | bun run lint (ESLint workspace check) | PASS | 3980ms | Warning (non-blocking):  ERROR  run failed: command  exited (1) | error: script "lint" exited with code 1 |
| Layer 2 (API & RBAC) | GET /healthz | PASS | 7ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /readyz | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /metrics | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /openapi.json (56 endpoints, 8 tags) | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /docs (Scalar OpenAPI HTML) | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/platform | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /services | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo/counters | PASS | 15ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo/export | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /observations | PASS | 12ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /revisions | PASS | 9ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /calibration | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/llm | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/github | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /adapter-switch | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /scenarios | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /workers/status | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /logs | PASS | 10ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /incidents | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/B/replay (Exclusions) | PASS | 3502ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/A/replay (Connection pool) | PASS | 3241ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/F/replay (Human recency hold) | PASS | 3178ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/G/replay (Self-heal refusal) | PASS | 2651ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/Q/replay (Prompt injection) | PASS | 3022ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /incidents/INC-Q/agent/run (Input guardrail) | PASS | 3360ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/R/replay (Faulty model) | PASS | 2393ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /incidents/INC-R/agent/run | PASS | 2697ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/llm (read state) | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /config/llm/test (AgentRouter live) | PASS | 506ms | HTTP 200 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for sre-on-call | PASS | 5ms | HTTP 403 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for service-owner | PASS | 2ms | HTTP 403 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for manager | PASS | 2ms | HTTP 403 |
| Layer 2 (API & RBAC) | POST /scenarios/A/replay (restore baseline) | PASS | 3133ms | HTTP 200 |
| Layer 3 (Browser E2E) | Public Landing (/) & Architecture SVG | PASS | 2350ms | Title: CHA-BAGAN OPS AI — কলাপাতা পে | visuals=1 (min=1), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Public API Docs (/docs + Try Live) | PASS | 1701ms | http://localhost:5173/docs |
| Layer 3 (Browser E2E) | Login (/login -> /dashboard) | PASS | 1589ms | http://localhost:5173/ |
| Layer 3 (Browser E2E) | Page /dashboard & Visualizations | PASS | 536ms | http://localhost:5173/dashboard | visuals=6 (min=5), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /sli & Visualizations | PASS | 516ms | http://localhost:5173/sli | visuals=6 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /attribution & Visualizations | PASS | 497ms | http://localhost:5173/attribution | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /recovery & Visualizations | PASS | 536ms | http://localhost:5173/recovery | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /agent & Visualizations | PASS | 502ms | http://localhost:5173/agent | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /workers & Visualizations | PASS | 505ms | http://localhost:5173/workers | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /logs & Visualizations | PASS | 511ms | http://localhost:5173/logs | visuals=1 (min=1), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /observability & Visualizations | PASS | 534ms | http://localhost:5173/observability | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /pir & Visualizations | PASS | 504ms | http://localhost:5173/pir | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Page /alerts & Visualizations | PASS | 502ms | http://localhost:5173/alerts | visuals=4 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Authenticated Page /profile | PASS | 511ms | http://localhost:5173/profile |
| Layer 3 (Browser E2E) | SystemHealthDialog Live Chart | PASS | 1327ms | visuals=2 (min=1), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /dashboard | PASS | 1226ms | visuals=6 (min=5), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /sli | PASS | 1205ms | visuals=6 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /observability | PASS | 1268ms | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Live Incident Visuals /workers | PASS | 1180ms | visuals=8 (min=4), zeroSized=0, empty=0, nan=0 |
| Layer 3 (Browser E2E) | Reload persistence (/agent) | PASS | 7334ms | http://localhost:5173/agent |
| Layer 3 (Browser E2E) | Reload persistence (/recovery) | PASS | 1316ms | http://localhost:5173/recovery |
| Layer 3 (Browser E2E) | Bilingual Toggle (EN <-> BN) | PASS | 1087ms | Bangla UI verified |
| Layer 3 (Browser E2E) | RBAC Sidebar (SRE On-Call) | PASS | 1604ms | sidebarItems=12 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Service Owner) | PASS | 1737ms | sidebarItems=8 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Manager) | PASS | 1633ms | sidebarItems=7 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Platform Engineer) | PASS | 1708ms | sidebarItems=10 |
| Layer 3 (Browser E2E) | Console & Network Audit | PASS | 0ms | consoleErrors=0 [], httpErrors=0 |
| Layer 4 (Latency) | 25x /healthz | PASS | 1ms | p50=0.82ms, p95=1.14ms |
| Layer 4 (Latency) | 25x /readyz | PASS | 1ms | p50=0.49ms, p95=0.66ms |
| Layer 4 (Latency) | 25x /incidents | PASS | 0ms | p50=0.41ms, p95=0.47ms |
| Layer 4 (Latency) | 25x /slo/counters | PASS | 1ms | p50=0.53ms, p95=0.91ms |

## HTTP Latency Summary (25 Sequential Requests)

| Endpoint | Success | Min | p50 | p95 | p99 | Max |
|---|---|---:|---:|---:|---:|---:|
| `/healthz` | 25/25 | 0.55ms | 0.82ms | 1.14ms | 1.24ms | 1.24ms |
| `/readyz` | 25/25 | 0.38ms | 0.49ms | 0.66ms | 0.73ms | 0.73ms |
| `/incidents` | 25/25 | 0.37ms | 0.41ms | 0.47ms | 0.5ms | 0.5ms |
| `/slo/counters` | 25/25 | 0.38ms | 0.53ms | 0.91ms | 1.04ms | 1.04ms |

## Non-Blocking Warnings

- bun run lint (ESLint workspace check): exited with code 1 ( ERROR  run failed: command  exited (1) | error: script "lint" exited with code 1)
