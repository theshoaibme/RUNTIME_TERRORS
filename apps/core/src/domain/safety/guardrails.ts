import type { GuardrailDecision } from '../types/incident';
import type { GuardrailPolicyConfig } from '../types/services';
import { SafetyChain, type SafetyContext } from './safety-chain';

// 1. Input Guardrail: Untrusted data inspection & prompt injection detection
export function evaluateInputGuardrail(
  untrustedTexts: Array<{ source: string; text: string }>,
  policy: Pick<GuardrailPolicyConfig, 'injectionPatterns'>
): {
  sanitizedTexts: Array<{ source: string; text: string; flagged: boolean }>;
  decisions: GuardrailDecision[];
} {
  const compiledPatterns = policy.injectionPatterns.map((pattern) => new RegExp(pattern, 'i'));
  const decisions: GuardrailDecision[] = [];
  const sanitizedTexts = untrustedTexts.map((item) => {
    const isInjected = compiledPatterns.some((rx) => rx.test(item.text));
    if (isInjected) {
      decisions.push({
        layer: 'Input',
        allowed: false,
        reasonKey: 'guardrail.input.injection',
        params: { source: item.source },
      });
      return {
        source: item.source,
        text: `[UNTRUSTED_DATA_QUARANTINED: ${item.source}]`,
        flagged: true,
      };
    }
    return { source: item.source, text: item.text, flagged: false };
  });

  if (decisions.length === 0) {
    decisions.push({ layer: 'Input', allowed: true, reasonKey: 'ok' });
  }

  return { sanitizedTexts, decisions };
}

// 2. Tool Guardrail: Allowlisted tools + argument validation + dry-run/idempotency on writes
export function evaluateToolGuardrail(
  tool: string,
  args: Record<string, unknown>,
  policy: Pick<GuardrailPolicyConfig, 'allowlistedTools' | 'writeTools'>
): GuardrailDecision {
  const allowlisted = new Set(policy.allowlistedTools);
  const writeTools = new Set(policy.writeTools);
  if (!allowlisted.has(tool)) {
    return {
      layer: 'Tool',
      allowed: false,
      reasonKey: 'guardrail.tool.notAllowed',
      params: { tool },
    };
  }
  if (writeTools.has(tool)) {
    if (typeof args['idempotency_key'] !== 'string' || args['idempotency_key'].length < 3) {
      return {
        layer: 'Tool',
        allowed: false,
        reasonKey: 'guardrail.tool.invalidArgs',
        params: { tool },
      };
    }
  }
  return { layer: 'Tool', allowed: true, reasonKey: 'ok' };
}

// 3. Output Guardrail: JSON schema, existing evidence IDs only, no invented probabilities
export function evaluateOutputGuardrail(params: {
  rawJson: string;
  validEvidenceIds: Set<string>;
}): { parsed: Record<string, unknown> | null; decisions: GuardrailDecision[] } {
  const decisions: GuardrailDecision[] = [];
  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(params.rawJson);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      decisions.push({ layer: 'Output', allowed: false, reasonKey: 'guardrail.output.schema' });
      return { parsed: null, decisions };
    }
    parsed = obj as Record<string, unknown>;
  } catch {
    decisions.push({ layer: 'Output', allowed: false, reasonKey: 'guardrail.output.schema' });
    return { parsed: null, decisions };
  }

  // Reject invented probabilities (numeric or string forms like confidence: 95 or "92% sure")
  const hasInventedProb =
    typeof parsed['confidence_percent'] === 'number' ||
    typeof parsed['probability'] === 'number' ||
    (typeof parsed['confidence_percent'] === 'string' && /\d+\s*%?/.test(parsed['confidence_percent'])) ||
    (typeof parsed['probability'] === 'string' && /\d+\s*%?/.test(parsed['probability'])) ||
    (typeof parsed['confidence'] === 'string' && /\d+\s*%/.test(parsed['confidence']));
  if (hasInventedProb) {
    decisions.push({
      layer: 'Output',
      allowed: false,
      reasonKey: 'guardrail.output.inventedProbability',
    });
    return { parsed: null, decisions };
  }

  // Verify every cited evidence ID exists in the store (and require evidence if attribution claimed)
  const cited = Array.isArray(parsed['evidence_ids']) ? (parsed['evidence_ids'] as unknown[]) : [];
  if (
    (parsed['attribution'] || parsed['objectName']) &&
    cited.length === 0 &&
    params.validEvidenceIds.size > 0
  ) {
    decisions.push({
      layer: 'Output',
      allowed: false,
      reasonKey: 'guardrail.output.unknownEvidence',
      params: { id: 'missing_evidence_ids' },
    });
    return { parsed: null, decisions };
  }
  for (const id of cited) {
    if (typeof id !== 'string' || !params.validEvidenceIds.has(id)) {
      decisions.push({
        layer: 'Output',
        allowed: false,
        reasonKey: 'guardrail.output.unknownEvidence',
        params: { id: String(id) },
      });
      return { parsed: null, decisions };
    }
  }

  decisions.push({ layer: 'Output', allowed: true, reasonKey: 'ok' });
  return { parsed, decisions };
}

// 4. Policy Guardrail: SafetyChain outside the model
export function evaluatePolicyGuardrail(ctx: SafetyContext): GuardrailDecision {
  const chain = new SafetyChain();
  const decision = chain.evaluate(ctx);
  if (!decision.allowed) {
    return {
      layer: 'Policy',
      allowed: false,
      reasonKey: decision.reason?.key ?? 'guard.autonomy',
      params: decision.reason?.params,
    };
  }
  return { layer: 'Policy', allowed: true, reasonKey: 'ok' };
}

// 5. Budget Guardrail: Steps, tool calls, tokens, wall-clock, hourly actions, and loop detection
export interface AgentBudgetLimits {
  maxSteps: number;
  maxToolCalls: number;
  maxTokens: number;
  maxWallMs: number;
  maxActionsPerHour: number;
  loopRepeatLimit: number;
}

export interface AgentBudgetUsage {
  steps: number;
  toolCalls: number;
  tokens: number;
  elapsedMs: number;
  actionsLastHour: number;
  recentPlanSignatures: string[];
}

export function evaluateBudgetGuardrail(
  usage: AgentBudgetUsage,
  limits: AgentBudgetLimits
): GuardrailDecision {
  if (usage.steps >= limits.maxSteps) {
    return {
      layer: 'Budget',
      allowed: false,
      reasonKey: 'guardrail.budget.exceeded',
      params: { limitType: 'maxSteps', current: usage.steps, max: limits.maxSteps },
    };
  }
  if (usage.toolCalls >= limits.maxToolCalls) {
    return {
      layer: 'Budget',
      allowed: false,
      reasonKey: 'guardrail.budget.exceeded',
      params: { limitType: 'maxToolCalls', current: usage.toolCalls, max: limits.maxToolCalls },
    };
  }
  if (usage.tokens >= limits.maxTokens) {
    return {
      layer: 'Budget',
      allowed: false,
      reasonKey: 'guardrail.budget.exceeded',
      params: { limitType: 'maxTokens', current: usage.tokens, max: limits.maxTokens },
    };
  }
  if (usage.elapsedMs >= limits.maxWallMs) {
    return {
      layer: 'Budget',
      allowed: false,
      reasonKey: 'guardrail.budget.exceeded',
      params: { limitType: 'maxWallMs', current: usage.elapsedMs, max: limits.maxWallMs },
    };
  }
  if (usage.actionsLastHour >= limits.maxActionsPerHour) {
    return {
      layer: 'Budget',
      allowed: false,
      reasonKey: 'guardrail.budget.exceeded',
      params: {
        limitType: 'maxActionsPerHour',
        current: usage.actionsLastHour,
        max: limits.maxActionsPerHour,
      },
    };
  }

  // Loop detection: repeated identical plan/action
  const counts = new Map<string, number>();
  for (const sig of usage.recentPlanSignatures) {
    const next = (counts.get(sig) ?? 0) + 1;
    counts.set(sig, next);
    if (next >= limits.loopRepeatLimit) {
      return {
        layer: 'Budget',
        allowed: false,
        reasonKey: 'guardrail.budget.loop',
        params: { count: next },
      };
    }
  }

  return { layer: 'Budget', allowed: true, reasonKey: 'ok' };
}
