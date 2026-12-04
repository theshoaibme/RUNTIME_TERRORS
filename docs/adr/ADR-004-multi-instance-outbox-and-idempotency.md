# ADR-004: Multi-Instance Serving, Shared Store, Idempotency & Transactional Outbox

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
Requirement `R17` mandates at least two API instances behind a local load balancer (`nginx`), a separate worker process (`core-worker`), and zero lost or duplicated actions if an instance or worker fails mid-incident.

## Decision
- `core-api-1`, `core-api-2`, and `core-worker` share a persistent SQLite WAL database (`data/cha-bagan.db` with `busy_timeout=5000`).
- Action execution follows the strict 5-step validation order, checking `idempotency_keys` **before** state preconditions so legitimate retries return HTTP `200` with `replayed: true` even after the incident transitions to `VERIFYING` or `RESOLVED`.
- Outbox entries are claimed atomically inside a SQLite transaction by `core-worker`.

## Consequences
- Killing one API instance mid-incident fails over seamlessly via `nginx` `proxy_next_upstream`.
- Stopping `core-worker` keeps the API readable and resumes queued outbox items on restart without duplication.
