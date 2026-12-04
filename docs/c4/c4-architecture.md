# C4 Architecture Diagrams — CHA-BAGAN OPS AI

## 1. C4 System Context Diagram

```mermaid
C4Context
  title System Context — CHA-BAGAN OPS AI
  Person(sre, "SRE / Platform Engineer / Service Owner", "Investigates SLO burn, reviews attribution, approves remediation, operates bounded agent")
  System(chabagan, "CHA-BAGAN OPS AI", "Service-mesh SLO, Attribution, and Bounded Remediation Platform")
  System_Ext(otel, "OpenTelemetry Collector", "Ingests OTLP & Prometheus metrics, logs, and tail-sampled traces")
  System_Ext(llm, "OpenAI-Compatible / Ollama LLM", "Optional reasoning endpoint with circuit-breaker fallback to deterministic rules")
  System_Ext(gitops, "Git & GitOps Controller", "Simulated cluster / Git PR Saga target with self-heal awareness")

  Rel(sre, chabagan, "Uses Operator Web UI / REST API", "HTTPS / JSON")
  Rel(chabagan, otel, "Queries metrics, logs, traces", "HTTP / OTLP")
  Rel(chabagan, llm, "Requests bounded attribution reasoning", "HTTPS / JSON")
  Rel(chabagan, gitops, "Reads change events & opens revert PRs", "Git / API")
```

## 2. C4 Container Diagram

```mermaid
C4Container
  title Container Diagram — CHA-BAGAN OPS AI (Bun + Turborepo + Docker)
  Person(operator, "Operator", "SRE / Platform / Owner / Manager")

  Container_Boundary(platform, "CHA-BAGAN OPS AI") {
    Container(nginx, "Nginx Load Balancer", "nginx:1.27", "Routes / to Web UI and /api/ across API instances with health checks")
    Container(web, "Operator Web UI", "React + Vite + shadcn/ui + i18n (en/bn)", "SLI, Attribution, Blast Radius, Recovery Ladder, Agent Trajectory, Alerts")
    Container(api1, "Core API Instance 1", "Bun + Hono (Hexagonal Core)", "Serves REST API, enforces 5-step validation, SafetyChain, Guardrails")
    Container(api2, "Core API Instance 2", "Bun + Hono (Hexagonal Core)", "Active-active peer behind Nginx")
    Container(worker, "Background Worker", "Bun Worker Process", "Claims transactional outbox & executes approved remediations idempotently")
    ContainerDb(sqlite, "Shared Audit Store", "SQLite WAL", "Incidents, telemetry bundles, history events, idempotency keys, outbox, trajectories")
  }

  Container_Ext(otelcol, "OTel Collector", "otel-collector-contrib", "OTLP & Prometheus receivers, tail_sampling, transform")

  Rel(operator, nginx, "Interacts with", "HTTP :8080")
  Rel(nginx, web, "Serves static bundle", "HTTP")
  Rel(nginx, api1, "Load balances /api/*", "HTTP :4001")
  Rel(nginx, api2, "Load balances /api/*", "HTTP :4001")
  Rel(api1, sqlite, "Reads/Writes", "SQLite WAL")
  Rel(api2, sqlite, "Reads/Writes", "SQLite WAL")
  Rel(worker, sqlite, "Claims outbox & writes history", "SQLite WAL")
  Rel(api1, otelcol, "Exports/Queries telemetry", "OTLP :4318")
```
