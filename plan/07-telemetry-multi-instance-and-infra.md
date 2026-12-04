# Plan 07 — Telemetry Pipeline, Multi-Instance Serving & Infrastructure (`R7`, `R13`, `R17`, `14A–14D`)

**Specs Covered:** `docs/system-architecture.md` (§§ 14, 18, 19), `docker-compose.yml`, `otel/otel-collector-contrib.yaml`, `nginx/nginx.conf`, `config/`.  
**Target Code:** `apps/core/src/application/self-telemetry.ts`, `apps/core/src/application/worker-service.ts`, `apps/core/src/adapters/telemetry/live-otel-adapter.ts`, `apps/core/src/infrastructure/config/env.ts`.

---

## 1. OpenTelemetry Collector Pipeline (`R7`)

Configured in `otel/otel-collector-contrib.yaml` (`otel/opentelemetry-collector-contrib:0.114.0`):
- **Receivers:**
  - `otlp` (gRPC `:4317`, HTTP `:4318`) for traces, metrics, and logs.
  - `prometheus` scraping `core-api-1:4001` and `core-api-2:4001` every `10s`.
- **Processors:**
  - `memory_limiter` (`limit_mib: 256`, `spike_limit_mib: 64`)
  - `resource` (`deployment.environment: local-kolapata`)
  - `transform` (semconv normalization: `service.normalized = service.name`)
  - `tail_sampling` (`keep-errors` keeping `status_code = ERROR` + `10%` probabilistic baseline)
  - `batch` (`timeout: 2s`, `send_batch_size: 512`)
- **Fault Handling:** Detect broken `traceparent`, split tail sampler, dropped exemplars, and 90s Collector outages; enter labelled degraded mode without double-counting when Collector is unreachable.

---

## 2. Platform Self-Telemetry & 3 Required Alerts (`R13`, `14B`)

- **Self-Instrumentation (`self-telemetry.ts`):**
  - Emit OTel traces/metrics/logs for every pipeline stage, tool call, and LLM call.
  - Track platform's own SLI/SLO (request rate, latency percentiles, worker queue depth & age, dead-man's switch heartbeat).
- **Three Required `14B` Alerts** (each with condition, observation window, recovery condition, firing & clearing evidence):
  1. **Burn Threshold Alert:** Service user-visible indicator crosses page burn threshold (`14.4×` 1h/5m or `6×` 6h/30m).
  2. **Worker Stall / Queue Age Alert:** `core-worker` heartbeat stale or oldest pending `outbox` job age exceeds threshold.
  3. **Controller Revert Alert:** GitOps self-healing controller reverts a platform-initiated change (`Scenario G`).

---

## 3. Multi-Instance Serving & Separate Worker (`R17`, `14A`)

Orchestrated via `docker-compose.yml`:
- **`core-api-1` & `core-api-2`:** Two independent stateless Bun + Hono API instances (`CORE_PORT=4001`, distinct `CORE_INSTANCE_ID`), sharing `shared-data:/app/data/cha-bagan.db` (SQLite WAL).
- **Nginx Load Balancer (`nginx/nginx.conf`, port `8080`):**
  - Routes `/api/*` across `core-api-1` and `core-api-2` with `max_fails=2 fail_timeout=5s` and `proxy_next_upstream error timeout http_502 http_503 http_504`.
  - Routes `/` to `web:80`.
  - Proxies `/healthz` (liveness) and `/readyz` (dependency readiness checking SQLite store, config, and adapter health).
- **Separate Worker (`core-worker`):**
  - Runs `apps/core/src/worker.ts` independently from HTTP request handlers.
  - Polls `outbox`, claims pending remediation/notification tasks, executes idempotently, and updates heartbeat.
  - Killing `core-worker` leaves API & UI readable; restarting `core-worker` resumes queued work without duplicating side effects.
- **Rolling Release & Rollback (`14A`):** Platform rolling restart/rollback uses the same idempotent rollback path as `R5`.

---

## 4. Network Resilience & Fail-Closed (`14C`)

- **Independent Telemetry Paths:** Query via primary path (metrics / live OTel) with automatic failover to secondary path (request observations / fixture store); if both fail, stop analysis and show read-only degraded mode.
- **Fail-Closed Remediation:** Refuse any remediation execution if `AuditStore` (SQLite state & audit trail) is unreachable or read-only.
- **Bounded Amplification:** Bound telemetry polling intervals and query ranges so the platform never overloads monitored services.

---

## 5. Externalized Configuration & Secrets Hygiene (`14D`)

- `config/slo.config.json`: Timezone (`Asia/Dhaka`, `utcOffsetMinutes: 360`), window days (`30`), burn-rate tiers, exclusions, emergency patterns, services, objectives, latency thresholds.
- `config/platform.config.json`: Roles & permissions, autonomy levels, severity levels, recovery ladder defaults, guardrail injection patterns, allowlisted tools, and budget limits.
- `.env.example`: Placeholder values only (`REASONING_ADAPTER`, `LLM_ENABLED`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `DATABASE_PATH`); zero committed secrets.


## Verified Implementation Sync
- `SelfTelemetryService` exports OTLP `/v1/logs` alongside `/v1/traces` and `/v1/metrics`, computes platform self-SLO + dead-man's switch + no-data alerts, and localizes alerts per request locale.
- `LiveOtelTelemetryAdapter` queries Prometheus, Loki (`/loki/api/v1/query_range`), and Tempo (`/api/search`, `/api/traces/:id`) with circuit-breaker fallback.
- `docker-compose.yml` includes `prometheus`, `loki`, `tempo`, and full `core-worker` env; `otel/otel-collector-contrib.yaml` normalizes HTTP semconv attributes and exports to all 3 local backends.
