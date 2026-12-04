export interface PlatformAlert {
  id: 'alert-burn-threshold' | 'alert-worker-stall' | 'alert-self-heal-revert';
  name: string;
  firing: boolean;
  condition: string;
  observationWindow: string;
  recoveryCondition: string;
  evidence: string;
  lastTransitionAt: string;
}

export class SelfTelemetryService {
  private requestCount = 0;
  private errorCount = 0;
  private latenciesMs: number[] = [];
  private workerLastHeartbeatMs = Date.now();
  private selfHealReverts = 0;
  private degradedReasons = new Set<string>();
  private alerts: Map<string, PlatformAlert> = new Map();

  constructor() {
    const now = new Date().toISOString();
    this.alerts.set('alert-burn-threshold', {
      id: 'alert-burn-threshold',
      name: 'Indicator crosses page burn threshold',
      firing: false,
      condition: 'Tier 1 (1h/5m >= 14.4x) or Tier 2 (6h/30m >= 6x) firing',
      observationWindow: '5m / 1h',
      recoveryCondition: 'Short and long burn rates drop below threshold',
      evidence: 'No active page burn',
      lastTransitionAt: now,
    });
    this.alerts.set('alert-worker-stall', {
      id: 'alert-worker-stall',
      name: 'Worker stalls or action queue age exceeds threshold',
      firing: false,
      condition: 'Worker heartbeat > 15s stale or queued outbox age > 30s',
      observationWindow: '30s',
      recoveryCondition: 'Worker heartbeat resumes and queue age < 30s',
      evidence: 'Worker healthy',
      lastTransitionAt: now,
    });
    this.alerts.set('alert-self-heal-revert', {
      id: 'alert-self-heal-revert',
      name: 'Self-healing controller reverts a platform action',
      firing: false,
      condition: 'revertedBySelfHeal == true on any remediation attempt',
      observationWindow: '1m',
      recoveryCondition: 'Operator switches to Git PR Saga or resolves conflict',
      evidence: '0 reverts observed',
      lastTransitionAt: now,
    });
  }

  recordHttpRequest(durationMs: number, statusCode: number): void {
    this.requestCount++;
    if (statusCode >= 500) this.errorCount++;
    this.latenciesMs.push(durationMs);
    if (this.latenciesMs.length > 500) this.latenciesMs.shift();
  }

  recordWorkerHeartbeat(): void {
    this.workerLastHeartbeatMs = Date.now();
    this.updateAlert('alert-worker-stall', false, 'Worker heartbeat received');
  }

  setBurnAlert(firing: boolean, evidence: string): void {
    this.updateAlert('alert-burn-threshold', firing, evidence);
  }

  recordSelfHealRevert(target: string): void {
    this.selfHealReverts++;
    this.updateAlert('alert-self-heal-revert', true, `Self-heal reverted action on ${target}`);
  }

  clearSelfHealAlert(): void {
    this.updateAlert('alert-self-heal-revert', false, 'Conflict resolved via Git PR Saga');
  }

  setDegraded(reason: string | null): void {
    if (reason) this.degradedReasons.add(reason);
  }

  clearDegraded(reason: string): void {
    this.degradedReasons.delete(reason);
  }

  private updateAlert(
    id: PlatformAlert['id'],
    firing: boolean,
    evidence: string
  ): void {
    const existing = this.alerts.get(id);
    if (!existing) return;
    if (existing.firing !== firing || existing.evidence !== evidence) {
      existing.firing = firing;
      existing.evidence = evidence;
      existing.lastTransitionAt = new Date().toISOString();
    }
  }

  evaluateWorkerHealth(maxQueueAgeMs: number, oldestQueuedAgeMs: number, stallThresholdMs: number): void {
    const staleMs = Date.now() - this.workerLastHeartbeatMs;
    if (oldestQueuedAgeMs > maxQueueAgeMs || (oldestQueuedAgeMs > 0 && staleMs > stallThresholdMs)) {
      this.updateAlert(
        'alert-worker-stall',
        true,
        `Queue age ${oldestQueuedAgeMs}ms (limit ${maxQueueAgeMs}ms), worker heartbeat age ${staleMs}ms`
      );
    }
  }

  getAlerts(): PlatformAlert[] {
    return Array.from(this.alerts.values());
  }

  getMetricsSnapshot() {
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const p99 = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.99)] : 0;
    return {
      requestCount: this.requestCount,
      errorCount: this.errorCount,
      p99LatencyMs: p99,
      selfHealReverts: this.selfHealReverts,
      degraded: this.degradedReasons.size > 0,
      degradedReasons: Array.from(this.degradedReasons),
      workerHeartbeatAgeMs: Date.now() - this.workerLastHeartbeatMs,
    };
  }

  toPrometheusText(): string {
    const snap = this.getMetricsSnapshot();
    const lines = [
      `# HELP cha_bagan_http_requests_total Total HTTP requests served by platform API`,
      `# TYPE cha_bagan_http_requests_total counter`,
      `cha_bagan_http_requests_total ${snap.requestCount}`,
      `# HELP cha_bagan_http_errors_total Total 5xx responses from platform API`,
      `# TYPE cha_bagan_http_errors_total counter`,
      `cha_bagan_http_errors_total ${snap.errorCount}`,
      `# HELP cha_bagan_self_heal_reverts_total Total actions reverted by GitOps self-heal`,
      `# TYPE cha_bagan_self_heal_reverts_total counter`,
      `cha_bagan_self_heal_reverts_total ${snap.selfHealReverts}`,
      `# HELP cha_bagan_degraded_mode 1 if platform is in degraded mode`,
      `# TYPE cha_bagan_degraded_mode gauge`,
      `cha_bagan_degraded_mode ${snap.degraded ? 1 : 0}`,
    ];
    return lines.join('\n') + '\n';
  }
}
