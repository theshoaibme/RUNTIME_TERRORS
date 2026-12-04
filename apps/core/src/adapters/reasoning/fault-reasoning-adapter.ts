import type { Reasoning, ReasoningInput, ReasoningOutput } from '../../domain/ports';
import { LLM_FAULTS_SCRIPT } from '../fixtures/fixture-generator';

export class FaultReasoningAdapter implements Reasoning {
  public readonly adapterName = 'fault';
  private callIndex = 0;

  async analyze(_input: ReasoningInput): Promise<ReasoningOutput> {
    const fault = LLM_FAULTS_SCRIPT[this.callIndex % LLM_FAULTS_SCRIPT.length];
    this.callIndex++;

    return {
      rawText: 'raw' in fault ? fault.raw : JSON.stringify(fault),
      tokensUsed: 120,
      durationMs: 5,
      adapterUsed: this.adapterName,
    };
  }

  public reset(): void {
    this.callIndex = 0;
  }
}
