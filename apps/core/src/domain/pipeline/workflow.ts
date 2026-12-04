export type StageName =
  | 'Collect'
  | 'Observe'
  | 'Correlate'
  | 'Attribute'
  | 'Decide'
  | 'Remediate'
  | 'Verify'
  | 'Learn';

export interface StageResult<T> {
  stage: StageName;
  continueChain: boolean;
  stopReason?: string;
  output: T;
}

export interface DomainEvent {
  type: 'stage_completed' | 'state_changed' | 'human_decision' | 'guardrail_triggered';
  incidentId: string;
  stage?: StageName;
  detail: string;
  timestamp: string;
}

export type DomainEventListener = (event: DomainEvent) => void;

export class DomainEventBus {
  private readonly listeners: DomainEventListener[] = [];

  subscribe(listener: DomainEventListener): () => void {
    this.listeners.push(listener);
    return () => {
      const idx = this.listeners.indexOf(listener);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }

  emit(event: DomainEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

export async function runStage<T>(
  stage: StageName,
  fn: () => Promise<StageResult<T>>,
  bus?: DomainEventBus,
  incidentId = 'SYSTEM',
  nowIso = new Date().toISOString()
): Promise<StageResult<T>> {
  const result = await fn();
  bus?.emit({
    type: 'stage_completed',
    incidentId,
    stage,
    detail: result.continueChain ? `${stage} completed` : `${stage} stopped: ${result.stopReason ?? 'early exit'}`,
    timestamp: nowIso,
  });
  return result;
}
