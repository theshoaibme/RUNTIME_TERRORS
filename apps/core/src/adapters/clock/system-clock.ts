import type { Clock } from '../../domain/ports';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
  nowIso(): string {
    return new Date().toISOString();
  }
}

export class DeterministicClock implements Clock {
  private current: Date;

  constructor(initialIso = '2026-12-03T02:05:00+06:00') {
    this.current = new Date(initialIso);
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  nowIso(): string {
    return this.current.toISOString();
  }

  advanceSeconds(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }

  setIso(iso: string): void {
    this.current = new Date(iso);
  }
}
