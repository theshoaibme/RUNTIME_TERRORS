# ADR-001: Hexagonal Architecture (Ports & Adapters) and Domain Isolation

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
CHA-BAGAN OPS AI must swap telemetry sources, reasoning providers (LLM, deterministic rules, fault injection), remediation executors (simulated cluster vs. Git PR Saga), and persistence without rewriting business rules.

## Decision
We isolate the domain core (`apps/core/src/domain/`) from all frameworks, database drivers, HTTP clients, and LLM SDKs. Communication with external systems occurs strictly through 10 explicit ports (`IncidentCommand`, `MetricsQuery`, `LogQuery`, `TraceQuery`, `ChangeEvent`, `Remediation`, `Reasoning`, `Notification`, `AuditStore`, `Clock`).

## Consequences
- `apps/core/tests/architecture.test.ts` fails the build if `src/domain/` imports any adapter, framework, or Node/Bun runtime module.
- Adapters can be swapped at startup via `.env` or live during judging via `POST /adapter-switch`.
