# CHA-BAGAN OPS AI

Service-Mesh SLO, Attribution & Bounded Remediation Platform for Kolapata Pay (`R1–R17`, Scenarios `A–R`).

## Architecture & Monorepo Layout

- `apps/core` — Bun + Hono Hexagonal Backend (`src/domain/`, `src/application/`, `src/adapters/`, `src/infrastructure/`) + separate `worker.ts` process.
- `apps/web` — Vite + React + TypeScript + Tailwind + shadcn/ui Operator Console with full English (`en`) and Bangla (`bn`) i18n.
- `packages/i18n` — Shared `en.json` and `bn.json` translation dictionaries with 100% key parity.
- `config/slo.config.json` — Externalized SLO objectives, 30-day windows, 4-tier burn-rate ladder, exclusion rules, and emergency patterns.
- `docs/adr/` — 5 Architecture Decision Records (`ADR-001` through `ADR-005`).
- `docs/c4/c4-architecture.md` — C4 Context and Container diagrams.

## Quick Start (Local)

```bash
cp .env.example .env
make install
make seed
make dev
```

Or run each service separately:

```bash
make dev-core     # Core API on :4001
make dev-worker   # Separate outbox worker
make dev-web      # Operator UI on :5173
```

## Multi-Instance Docker Stack (`R7` + `R17`)

Starts `core-api-1`, `core-api-2`, `core-worker`, `nginx` (`:8080`), `otel-collector` (`:4317/:4318`), and `web`:

```bash
make docker-up
make docker-ps
make docker-down
```

## Testing & Verification

```bash
make test-arch    # Hexagonal architecture boundary test
make test         # All unit, contract, safety, guardrail, replay, chaos, and i18n tests
make typecheck    # TypeScript strict check across all workspaces
make build        # Production build via Turborepo
```

## Demo Roles & Data Reset

- Switch roles in the top bar: `SRE on Call`, `Platform Engineer`, `Service Owner`, `Engineering Manager`.
- Switch languages between `English` and `বাংলা` (`bn`) in the top bar.
- Replay any scenario `A–R` or reset the store from the UI (`Reset Store`) or via `make seed`.

## AI Approach & Guardrails (`R15–R16`)

- **Load-bearing AI:** Correlates proxy logs (`response_flags × reporter`), configuration diffs, and trace spans with calibrated uncertainty (never invents confidence percentages).
- **Swappable Reasoning Adapters:** `rules` (deterministic offline), `llm` (OpenAI-compatible / Ollama via `.env` with automatic circuit-breaker fallback), and `fault` (`llm-faults.json` for Scenario R).
- **Five External Guardrail Layers:** `Input` (prompt injection quarantine), `Tool` (allowlist + idempotency key), `Output` (JSON schema + evidence ID existence), `Policy` (`SafetyChain`), and `Budget` (steps, tokens, wall-clock, loop detection).
- **Kill Switch:** Drops all incidents to `L0` (Observe) in one step.
