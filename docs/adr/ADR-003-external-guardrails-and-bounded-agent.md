# ADR-003: Enforcing Guardrails Outside the Model for Bounded Autonomy (`L0–L3`)

- **Status:** Accepted
- **Date:** 2026-12-04

## Context
A prompt is not a guardrail. Untrusted logs/commit messages can contain prompt injections (Scenario Q), and faulty or hallucinating models can emit malformed JSON, invented evidence IDs, or infinite action loops (Scenario R).

## Decision
All five guardrail layers (`Input`, `Tool`, `Output`, `Policy`, `Budget`) are implemented in deterministic TypeScript code in `apps/core/src/domain/safety/guardrails.ts` and `safety-chain.ts` outside the LLM:
- **Input:** Quarantines prompt injections in logs/commits and records `prompt_injection_flagged` events.
- **Tool:** Restricts execution to allowlisted tools with schema validation and mandatory `idempotency_key` on write tools.
- **Output:** Rejects non-JSON, invented probabilities, and any cited evidence ID not present in the store.
- **Policy:** `SafetyChain` enforces human-recency (<30m), emergency patterns, self-heal, autonomy (`L0–L3`), and approval gates.
- **Budget:** Caps steps, tool calls, tokens, wall-clock time, hourly actions, and repeated plan loops, escalating with full trajectory on breach.

## Consequences
- A global Kill Switch drops all incidents to `L0` (Observe) within one step.
- Even under `FaultReasoningAdapter`, unsafe actions cannot execute.
