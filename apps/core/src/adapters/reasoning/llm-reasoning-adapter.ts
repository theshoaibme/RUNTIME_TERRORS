import type { Reasoning, ReasoningInput, ReasoningOutput } from '../../domain/ports';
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

  async analyze(input: ReasoningInput): Promise<ReasoningOutput> {
    if (!this.config.enabled || this.getCircuitState() === 'open') {
      const fb = await this.fallback.analyze(input);
      return {
        ...fb,
        adapterUsed: `${this.fallback.adapterName} (circuit-breaker-fallback)`,
        degraded: !this.config.enabled ? false : true,
      };
    }

    const start = Date.now();
    try {
      const response = await fetch(`${this.config.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0,
          messages: [
            {
              role: 'system',
              content:
                'You are a bounded SRE attribution engine. Output strict JSON with object_kind, object_name, field, evidence_ids (only IDs present in input). Never invent probabilities.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                serviceId: input.serviceId,
                metrics: input.metrics.slice(0, 5).map((m) => ({ id: m.id, name: m.name, value: m.value })),
                logs: input.logs.slice(0, 5).map((l) => ({ id: l.id, level: l.level, flags: l.response_flags })),
                spans: input.spans.slice(0, 5).map((s) => ({ id: s.id, kind: s.span_kind, status: s.status_code })),
                changes: input.changes.slice(0, 5).map((c) => ({ id: c.id, kind: c.object_kind, name: c.object_name, field: c.field })),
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
      const content = json.choices?.[0]?.message?.content ?? '{}';
      const rulesResult = await this.fallback.analyze(input);
      return {
        ...rulesResult,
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
