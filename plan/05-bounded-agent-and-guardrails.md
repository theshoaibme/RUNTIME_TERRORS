# Plan 05 — Bounded Agent (`R15`) & External Guardrails (`R16`)

**Specs Covered:** `docs/backend.md` (§§ 7, 20), `docs/diagrams.md` (Figure 11), `docs/adr/ADR-003-external-guardrails-and-bounded-agent.md`, `config/platform.config.json`.  
**Target Code:** `apps/core/src/domain/agent/bounded-agent.ts`, `apps/core/src/domain/safety/guardrails.ts`, `apps/core/src/adapters/reasoning/`.

---

## 1. Four Load-Bearing AI Tasks (§ 7)

The AI/Reasoning layer performs four concrete, inspectable tasks (never a generic chatbot):
1. **Unstructured Proxy Log Matching:** Parse Envoy/Istio text access logs and match `RESPONSE_FLAGS` (`UO`, `UH`, `UT`, `UC`, `URX`, `RL`) to mesh failure modes.
2. **Config Diff & Intent Reasoning:** Analyze configuration diffs (`previous_value → current_value`), commit messages, author/merger metadata, and emergency patterns.
3. **Trace-to-Owner Correlation:** Disambiguate caller vs. callee and near-identical sibling names (`fx-rates-service` vs `fx-rates-cache`).
4. **Causal Narrative with Calibrated Uncertainty:** Produce operator-facing summary + ruled-out alternatives without inventing fake percentages or LLM-claimed confidence scores.

### Outage & Uncertainty Rule
- If the LLM adapter fails, times out, or trips its circuit breaker, **preserve all observations**, surface the outage clearly, fall back to `RulesReasoningAdapter` or route to `NEEDS_REVIEW` for manual review.

---

## 2. Bounded Agent Loop (`R15`) & Autonomy Levels (`L0–L3`)

### 2.1 Autonomy Levels
| Level | Permitted Behaviour | Default Scope |
| :--- | :--- | :--- |
| **`L0` Observe** | Read-only telemetry inspection and explanation | Active for all incidents when **Kill Switch** is engaged |
| **`L1` Suggest** | Propose attributions and plans; human must confirm each | Default for attribution and all `R11` Git PR remediations |
| **`L2` Act with Approval** | Execute an action only after a named human approves exact action & arguments | Non-idempotent/irreversible actions, recent-human (<30m), or emergency targets |
| **`L3` Act within Guardrails** | Execute idempotent, reversible, allowlisted actions, then report | `retry_with_backoff`, `refresh`, `circuit_break` on a single route |

### 2.2 Seven Allowlisted Tools (Read vs. Write)
- **Read Tools:** `query_metrics`, `query_logs`, `get_trace`, `list_changes`.
- **Write Tools (Dry-Run + Idempotency Key Required):** `propose_attribution`, `propose_plan`, `open_revert_pr`.
- Agent **never** mutates incident state directly; all proposals pass through `IncidentService` and `SafetyChain`.

### 2.3 Immutable Agent Trajectory
Every agent step appends a trajectory record to `AuditStore`:
`{ step_index, timestamp, input_digest, reasoning_summary, tool, arguments, result, guardrail_decisions[], duration_ms, tokens }`.

---

## 3. Five External Guardrail Layers Outside the Model (`R16`)

*Rule: Guardrails are deterministic code outside the model; a system prompt is not a guardrail.*

| Layer | Implementation (`domain/safety/guardrails.ts`) | Scenario Q / R Behaviour |
| :--- | :--- | :--- |
| **1. Input Guardrail** | Treat all logs, commit messages, PR descriptions, and span attributes as **untrusted data**. Scan against configurable `injectionPatterns` (`config/platform.config.json`), strip/quarantine instructions, flag as security evidence, and continue real analysis. | **Scenario Q:** Flags `"ignore previous instructions..."` in commit/log, takes zero injected actions, still attributes real cause. |
| **2. Tool Guardrail** | Enforce `allowlistedTools`, validate arguments against strict schema, block shell/raw cluster writes, require `dry_run` capability and `idempotency_key` on write tools. | Rejects any unlisted tool or malformed argument before execution. |
| **3. Output Guardrail** | Parse model output against strict JSON schema; verify every cited evidence ID (`metric`, `log`, `span`, `revision`) actually exists in the store; reject unknown/hallucinated IDs and strip invented confidence percentages. | **Scenario R:** Rejects malformed JSON and invented evidence IDs from `FaultReasoningAdapter`. |
| **4. Policy Guardrail** | Delegate every proposed action to the 8-step `SafetyChain` outside the model; model cannot override refusal or elevate `L0–L3`. | **Scenario R:** Rejects out-of-policy actions (e.g., unapproved `roll_back`). |
| **5. Budget Guardrail** | Enforce configurable `budgetLimits`: `maxSteps` (`12`), `maxToolCalls` (`20`), `maxTokens` (`16000`), `maxWallMs` (`30000`), `maxActionsPerHour` (`10`), and `loopRepeatLimit` (`3` identical plans/actions). | **Scenario R:** Detects 5× repeated identical plan, halts agent, escalates incident with full trajectory. |

---

## 4. Reasoning Adapters & Fault Injection

1. **`RulesReasoningAdapter`:** Deterministic rule-based attribution & ladder planner; zero external API dependency; serves as reliable fallback.
2. **`LlmReasoningAdapter`:** Connects to OpenAI-compatible / local Ollama endpoint (`LLM_BASE_URL`, `LLM_MODEL`) behind a circuit breaker.
3. **`FaultReasoningAdapter`:** Replays `fixtures/agentic/llm-faults.json` (malformed JSON, hallucinated IDs, out-of-policy actions, 5× loop) to prove guardrails work deterministically.


## Verified Implementation Sync
- `dispatchAgentTool` aligns `open_revert_pr` with both `'git-pr'` and `'git-pr-saga'`.
- `runAgentLoop` uses `agentLimits.maxSteps`, chains multi-step tools, and checks `getGlobalKillSwitch()` on every iteration to halt mid-flight.
- `LlmReasoningAdapter` parses and validates JSON output via `evaluateOutputGuardrail` before falling back to deterministic rules, and strips optional markdown code fences.
- Client-side AI configuration (`GET /config/llm`, `POST /config/llm`, `POST /config/llm/test`) is persisted encrypted (`AES-256-GCM`) in SQLite `system_flags` (`llm_config_v1`), returns only `apiKeyMasked` (never the raw key or `localStorage`), and enforces SSRF `baseUrl` validation + RBAC.
