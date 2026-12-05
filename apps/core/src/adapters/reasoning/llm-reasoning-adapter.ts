import type { Reasoning, ReasoningInput, ReasoningOutput } from '../../domain/ports';
import { evaluateOutputGuardrail } from '../../domain/safety/guardrails';
import type { RulesReasoningAdapter } from './rules-reasoning-adapter';

export interface LlmAdapterConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  circuitBreakerThreshold: number;
  circuitBreakerResetMs: number;
}

export class LlmReasoningAdapter implements Reasoning {
  public readonly adapterName = 'llm';
  private failures = 0;
  private circuitOpenUntil = 0;

  constructor(
    private readonly config: LlmAdapterConfig,
    private readonly fallback: RulesReasoningAdapter
  ) {}

  public getCircuitState(): 'closed' | 'open' {
    return Date.now() < this.circuitOpenUntil ? 'open' : 'closed';
  }

  public getPublicConfig(): {
    enabled: boolean;
    baseUrl: string;
    model: string;
    hasApiKey: boolean;
    apiKeyMasked: string;
  } {
    const hasKey = Boolean(this.config.apiKey && this.config.apiKey !== 'placeholder-key');
    const key = this.config.apiKey ?? '';
    const apiKeyMasked =
      hasKey && key.length >= 10 ? `${key.slice(0, 6)}...${key.slice(-4)}` : hasKey ? '****' : '';
    return {
      enabled: this.config.enabled,
      baseUrl: this.config.baseUrl,
      model: this.config.model,
      hasApiKey: hasKey,
      apiKeyMasked,
    };
  }

  public getInternalConfig(): LlmAdapterConfig {
    return { ...this.config };
  }

  private buildHeaders(baseUrl: string, apiKey: string): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    if (baseUrl.toLowerCase().includes('agentrouter.org')) {
      headers['User-Agent'] = 'claude-cli/2.1.2 (external, cli)';
    }
    return headers;
  }

  public async testConnection(override?: {
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  }): Promise<{
    ok: boolean;
    status: number;
    model: string;
    latencyMs: number;
    message: string;
  }> {
    const baseUrl = (override?.baseUrl?.trim() || this.config.baseUrl).replace(/\/$/, '');
    const model = override?.model?.trim() || this.config.model;
    const rawKey = override?.apiKey?.trim() || this.config.apiKey?.trim() || '';
    const apiKey = rawKey && rawKey !== 'placeholder-key' ? rawKey : '';
    if (!baseUrl || !model || !apiKey) {
      return {
        ok: false,
        status: 400,
        model: model || '',
        latencyMs: 0,
        message: 'Base URL, model name, and a valid API token are required.',
      };
    }
    const start = Date.now();
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(baseUrl, apiKey),
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Reply with OK' }],
        }),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
      const latencyMs = Math.max(1, Date.now() - start);
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        return {
          ok: false,
          status: response.status,
          model,
          latencyMs,
          message: errText.slice(0, 180) || `HTTP ${response.status}`,
        };
      }
      const data = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const reply = data.choices?.[0]?.message?.content?.trim() || 'OK';
      return {
        ok: true,
        status: response.status,
        model: data.model || model,
        latencyMs,
        message: reply.slice(0, 120),
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        model,
        latencyMs: Math.max(1, Date.now() - start),
        message: err instanceof Error ? err.message : 'Connection failed',
      };
    }
  }

  public updateConfig(patch: Partial<Pick<LlmAdapterConfig, 'enabled' | 'baseUrl' | 'apiKey' | 'model'>>): void {
    if (typeof patch.enabled === 'boolean') this.config.enabled = patch.enabled;
    if (typeof patch.baseUrl === 'string' && patch.baseUrl.trim()) this.config.baseUrl = patch.baseUrl.trim();
    if (typeof patch.model === 'string' && patch.model.trim()) this.config.model = patch.model.trim();
    if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) this.config.apiKey = patch.apiKey.trim();
    this.failures = 0;
    this.circuitOpenUntil = 0;
  }

  async analyze(input: ReasoningInput): Promise<ReasoningOutput> {
    const hasValidKey = Boolean(this.config.apiKey && this.config.apiKey !== 'placeholder-key');
    const isConfigured = Boolean(
      this.config.enabled && this.config.baseUrl && this.config.model && hasValidKey
    );
    if (!isConfigured || this.getCircuitState() === 'open') {
      const fb = await this.fallback.analyze(input);
      return {
        ...fb,
        adapterUsed: `${this.fallback.adapterName} (circuit-breaker-fallback)`,
        degraded: !isConfigured ? false : true,
      };
    }

    const start = Date.now();
    const baseUrl = this.config.baseUrl.replace(/\/$/, '');
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.buildHeaders(baseUrl, this.config.apiKey),
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0,
          messages: [
            {
              role: 'system',
              content:
                'You are a bounded SRE attribution and remediation engine. Output strict JSON with object_kind, object_name, field, evidence_ids (only IDs present in input), causal_narrative, proposed_diff (concise unified diff or config patch string), and proposed_actions (array of { action, target, reason } using least-invasive reversible actions like roll_back, scale_replicas, or drain_traffic). Never invent probabilities or unverified IDs.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                serviceId: input.serviceId,
                summary: input.summary,
                metrics: input.metrics.slice(0, 8).map((m) => ({ id: m.id, name: m.name, value: m.value })),
                logs: input.logs.slice(0, 8).map((l) => ({ id: l.id, level: l.level, flags: l.response_flags, message: l.message.slice(0, 140) })),
                spans: input.spans.slice(0, 8).map((s) => ({ id: s.id, kind: s.span_kind, status: s.status_code, service: s.service })),
                changes: input.changes.slice(0, 8).map((c) => ({ id: c.id, kind: c.object_kind, name: c.object_name, field: c.field, prev: c.previous_value, next: c.current_value })),
                priorCorrections: (input.priorCorrections ?? []).slice(0, 5),
              }),
            },
          ],
        }),
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`LLM HTTP ${response.status}`);
      }

      const json = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { total_tokens?: number };
      };
      this.failures = 0;
      const rawContent = json.choices?.[0]?.message?.content ?? '{}';
      const content = rawContent
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const validEvidenceIds = new Set<string>([
        ...input.metrics.map((m) => m.id),
        ...input.logs.map((l) => l.id),
        ...input.spans.map((s) => s.id),
        ...input.changes.map((c) => c.id),
      ]);
      const guardrail = evaluateOutputGuardrail({
        rawJson: content,
        validEvidenceIds,
      });
      const guardrailPassed = guardrail.decisions.every((d) => d.allowed);
      const rulesResult = await this.fallback.analyze(input);

      if (!guardrailPassed) {
        return {
          ...rulesResult,
          rawText: content,
          tokensUsed: json.usage?.total_tokens ?? 250,
          durationMs: Math.max(1, Date.now() - start),
          adapterUsed: `${this.fallback.adapterName} (output-guardrail-fallback)`,
          degraded: true,
        };
      }

      const parsed = guardrail.parsed as {
        object_kind?: string;
        object_name?: string;
        field?: string;
        proposed_actions?: Array<{ action: string; target: string; reason: string }>;
      } | null;

      return {
        ...rulesResult,
        attribution: parsed?.object_kind && parsed?.object_name && parsed?.field
          ? {
              ...rulesResult.attribution,
              objectKind: parsed.object_kind,
              objectName: parsed.object_name,
              field: parsed.field,
            }
          : rulesResult.attribution,
        proposedActions: parsed?.proposed_actions ?? rulesResult.proposedActions,
        rawText: content,
        tokensUsed: json.usage?.total_tokens ?? 250,
        durationMs: Math.max(1, Date.now() - start),
        adapterUsed: this.adapterName,
      };
    } catch {
      this.failures++;
      if (this.failures >= this.config.circuitBreakerThreshold) {
        this.circuitOpenUntil = Date.now() + this.config.circuitBreakerResetMs;
      }
      const fb = await this.fallback.analyze(input);
      return {
        ...fb,
        adapterUsed: `${this.fallback.adapterName} (llm-outage-fallback)`,
        degraded: true,
      };
    }
  }
}
