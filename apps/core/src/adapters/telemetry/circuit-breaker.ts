export type BreakerState = 'closed' | 'open' | 'half-open';

export interface BreakerSnapshot {
  state: BreakerState;
  consecutiveFailures: number;
  lastError: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
}

export class CircuitBreaker {
  private consecutiveFailures = 0;
  private openUntil = 0;
  private lastError: string | null = null;
  private lastSuccessAt: string | null = null;
  private lastFailureAt: string | null = null;

  constructor(
    private readonly threshold: number,
    private readonly resetMs: number,
    private readonly now: () => number = Date.now
  ) {}

  canAttempt(): boolean {
    return this.state() !== 'open';
  }

  state(): BreakerState {
    if (this.openUntil === 0) return 'closed';
    return this.now() < this.openUntil ? 'open' : 'half-open';
  }

  isFailing(): boolean {
    return this.consecutiveFailures > 0;
  }

  recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.openUntil = 0;
    this.lastError = null;
    this.lastSuccessAt = new Date(this.now()).toISOString();
  }

  recordFailure(error: string): void {
    this.consecutiveFailures++;
    this.lastError = error;
    this.lastFailureAt = new Date(this.now()).toISOString();
    if (this.consecutiveFailures >= this.threshold) {
      this.openUntil = this.now() + this.resetMs;
    }
  }

  snapshot(): BreakerSnapshot {
    return {
      state: this.state(),
      consecutiveFailures: this.consecutiveFailures,
      lastError: this.lastError,
      lastSuccessAt: this.lastSuccessAt,
      lastFailureAt: this.lastFailureAt,
    };
  }
}
