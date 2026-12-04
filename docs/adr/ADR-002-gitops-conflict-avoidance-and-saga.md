# ADR-002: Avoiding GitOps Self-Heal Controller Conflicts via Safety Chain & Git PR Saga

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
In Scenario G (`infra/mesh` with Argo CD/Flux self-heal enabled), an out-of-band cluster edit is reverted by the GitOps controller within 30 seconds (or with Flux backoff), causing oscillation (`~0.7% <-> 14%`).

## Decision
1. `SelfHealOwnershipGuard` in `SafetyChain` blocks direct out-of-band `roll_back` mutations whenever `self_heal_enabled` is true on the target's change record, returning HTTP `409 SELF_HEAL_CONFLICT`.
2. Remediation for GitOps-managed objects must flow through `GitPrRemediationAdapter` (`R11` Saga: safety chain -> field-level revert PR -> human approval & CI -> GitOps sync confirmed -> verify), with reverse compensations on failure.
3. If an out-of-band revert still occurs in the worker, `SelfTelemetryService` fires `alert-self-heal-revert` (`14B`) and escalates the incident rather than looping.

## Consequences
- The platform never fights a GitOps controller in a tight loop.
- Every Git-remediated change preserves commit/author/message provenance.
