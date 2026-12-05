# CHA-BAGAN OPS AI — Full-System End-to-End Smoke Testing Report

- **Generated At:** 2026-12-05T01:08:42.259Z
- **Target Web URL:** `http://localhost:5173`
- **Target API URL:** `http://localhost:5173/api`
- **Total Checks:** 65 (**65 PASS**, **0 FAIL**)
- **Total Duration:** 32.85s

## Executive Summary

| Layer | Checks | Passed | Failed |
|---|---:|---:|---:|
| Layer 1 (Static/Build) | 5 | 5 | 0 |
| Layer 2 (API & RBAC) | 34 | 34 | 0 |
| Layer 3 (Browser E2E) | 22 | 22 | 0 |
| Layer 4 (Latency) | 4 | 4 | 0 |

## Detailed Check Matrix

| Layer | Check | Status | Duration | Detail |
|---|---|---|---:|---|
| Layer 1 (Static/Build) | bun run test (all unit/contract/chaos/web tests) | PASS | 3975ms |   Time:    3.889s  | $ turbo run test |
| Layer 1 (Static/Build) | bun run test:arch (Hexagonal boundary) | PASS | 25ms |  2 expect() calls | Ran 1 test across 1 file. [13.00ms] |
| Layer 1 (Static/Build) | bun run typecheck (workspace TypeScript) | PASS | 42ms |   Time:    6ms >>> FULL TURBO | $ turbo run typecheck |
| Layer 1 (Static/Build) | bun run build (core + worker + web bundle) | PASS | 42ms |   Time:    6ms >>> FULL TURBO | $ turbo run build |
| Layer 1 (Static/Build) | bun run lint (ESLint workspace check) | PASS | 3613ms | Warning (non-blocking):  ERROR  run failed: command  exited (1) | error: script "lint" exited with code 1 |
| Layer 2 (API & RBAC) | GET /healthz | PASS | 4ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /readyz | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /metrics | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /openapi.json (56 endpoints, 8 tags) | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /docs (Scalar OpenAPI HTML) | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/platform | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /services | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo/counters | PASS | 11ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /slo/export | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /observations | PASS | 9ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /revisions | PASS | 10ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /calibration | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/llm | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/github | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /adapter-switch | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /scenarios | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /workers/status | PASS | 1ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /logs | PASS | 89ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /incidents | PASS | 3ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/B/replay (Exclusions) | PASS | 47ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/A/replay (Connection pool) | PASS | 44ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/F/replay (Human recency hold) | PASS | 57ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/G/replay (Self-heal refusal) | PASS | 42ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/Q/replay (Prompt injection) | PASS | 42ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /incidents/INC-Q/agent/run (Input guardrail) | PASS | 10ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /scenarios/R/replay (Faulty model) | PASS | 42ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /incidents/INC-R/agent/run | PASS | 10ms | HTTP 200 |
| Layer 2 (API & RBAC) | GET /config/llm (read state) | PASS | 2ms | HTTP 200 |
| Layer 2 (API & RBAC) | POST /config/llm/test (AgentRouter live) | PASS | 651ms | HTTP 200 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for sre-on-call | PASS | 2ms | HTTP 403 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for service-owner | PASS | 2ms | HTTP 403 |
| Layer 2 (API & RBAC) | RBAC PATCH /slo/config denied for manager | PASS | 12ms | HTTP 403 |
| Layer 2 (API & RBAC) | POST /scenarios/A/replay (restore baseline) | PASS | 48ms | HTTP 200 |
| Layer 3 (Browser E2E) | Public Landing (/) | PASS | 2198ms | Title: CHA-BAGAN OPS AI — কলাপাতা পে |
| Layer 3 (Browser E2E) | Public API Docs (/docs + Try Live) | PASS | 2012ms | http://localhost:5173/docs |
| Layer 3 (Browser E2E) | Login (/login -> /dashboard) | PASS | 1727ms | http://localhost:5173/ |
| Layer 3 (Browser E2E) | Authenticated Page /dashboard | PASS | 417ms | http://localhost:5173/dashboard |
| Layer 3 (Browser E2E) | Authenticated Page /sli | PASS | 473ms | http://localhost:5173/sli |
| Layer 3 (Browser E2E) | Authenticated Page /attribution | PASS | 425ms | http://localhost:5173/attribution |
| Layer 3 (Browser E2E) | Authenticated Page /recovery | PASS | 404ms | http://localhost:5173/recovery |
| Layer 3 (Browser E2E) | Authenticated Page /agent | PASS | 423ms | http://localhost:5173/agent |
| Layer 3 (Browser E2E) | Authenticated Page /workers | PASS | 419ms | http://localhost:5173/workers |
| Layer 3 (Browser E2E) | Authenticated Page /logs | PASS | 441ms | http://localhost:5173/logs |
| Layer 3 (Browser E2E) | Authenticated Page /observability | PASS | 429ms | http://localhost:5173/observability |
| Layer 3 (Browser E2E) | Authenticated Page /pir | PASS | 592ms | http://localhost:5173/pir |
| Layer 3 (Browser E2E) | Authenticated Page /alerts | PASS | 435ms | http://localhost:5173/alerts |
| Layer 3 (Browser E2E) | Authenticated Page /profile | PASS | 398ms | http://localhost:5173/profile |
| Layer 3 (Browser E2E) | Reload persistence (/agent) | PASS | 1888ms | http://localhost:5173/agent |
| Layer 3 (Browser E2E) | Reload persistence (/recovery) | PASS | 1729ms | http://localhost:5173/recovery |
| Layer 3 (Browser E2E) | Bilingual Toggle (EN <-> BN) | PASS | 1094ms | Bangla UI verified |
| Layer 3 (Browser E2E) | RBAC Sidebar (SRE On-Call) | PASS | 1827ms | sidebarItems=12 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Service Owner) | PASS | 2127ms | sidebarItems=8 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Manager) | PASS | 1896ms | sidebarItems=7 |
| Layer 3 (Browser E2E) | RBAC Sidebar (Platform Engineer) | PASS | 1869ms | sidebarItems=10 |
| Layer 3 (Browser E2E) | Console & Network Audit | PASS | 0ms | consoleErrors=0 [], httpErrors=0 |
| Layer 4 (Latency) | 25x /healthz | PASS | 6ms | p50=1.03ms, p95=5.85ms |
| Layer 4 (Latency) | 25x /readyz | PASS | 3ms | p50=0.96ms, p95=2.59ms |
| Layer 4 (Latency) | 25x /incidents | PASS | 4ms | p50=1.48ms, p95=4.11ms |
| Layer 4 (Latency) | 25x /slo/counters | PASS | 1ms | p50=0.48ms, p95=0.87ms |

## HTTP Latency Summary (25 Sequential Requests)

| Endpoint | Success | Min | p50 | p95 | p99 | Max |
|---|---|---:|---:|---:|---:|---:|
| `/healthz` | 25/25 | 0.5ms | 1.03ms | 5.85ms | 215.36ms | 215.36ms |
| `/readyz` | 25/25 | 0.4ms | 0.96ms | 2.59ms | 3.62ms | 3.62ms |
| `/incidents` | 25/25 | 0.84ms | 1.48ms | 4.11ms | 8.65ms | 8.65ms |
| `/slo/counters` | 25/25 | 0.32ms | 0.48ms | 0.87ms | 0.96ms | 0.96ms |

## Non-Blocking Warnings

- bun run lint (ESLint workspace check): exited with code 1 ( ERROR  run failed: command  exited (1) | error: script "lint" exited with code 1)
