import { t, type Locale } from '@cha-bagan/i18n';
import type { Incident } from '../domain/types/incident';

export interface PlatformAlert {
  id:
    | 'alert-burn-threshold'
    | 'alert-worker-stall'
    | 'alert-self-heal-revert'
    | 'alert-dead-mans-switch'
    | 'alert-no-data';
  name: string;
  nameKey: string;
  firing: boolean;
  condition: string;
  conditionKey: string;
  observationWindow: string;
  recoveryCondition: string;
  recoveryKey: string;
  evidence: string;
  evidenceKey: string;
  evidenceParams?: Record<string, string | number>;
  lastTransitionAt: string;
}

export interface DegradedReason {
  id: string;
  key: string;
  params?: Record<string, string | number>;
  since: string;
}

export type ReadOnlyCause = 'telemetry' | 'store';

export interface TelemetryPathState {
  id: string;
  consecutiveFailures: number;
  lastError: string | null;
}

export class SelfTelemetryService {
  private requestCount = 0;
  private errorCount = 0;
  private latenciesMs: number[] = [];
  private workerLastHeartbeatMs = Date.now();
  private selfHealReverts = 0;
  private degradedReasons = new Map<string, DegradedReason>();
  private readOnlyCauses = new Set<ReadOnlyCause>();
  private alerts: Map<string, PlatformAlert> = new Map();
  private otlpExportedSpans = 0;
  private otlpExportedMetrics = 0;
  private otlpExportedLogs = 0;
  private otlpExportErrors = 0;
  private readonly selfSloObjective = 0.999;
  private onAlertTransition?: (alert: PlatformAlert) => void;

  constructor(
    private readonly otlpEndpoint?: string,
    private readonly serviceName = 'cha-bagan-core'
  ) {
    const now = new Date().toISOString();
    this.alerts.set('alert-burn-threshold', {
      id: 'alert-burn-threshold',
      name: t('en', 'selfTelemetry.alert.burn.name'),
      nameKey: 'selfTelemetry.alert.burn.name',
      firing: false,
      condition: t('en', 'selfTelemetry.alert.burn.condition'),
      conditionKey: 'selfTelemetry.alert.burn.condition',
      observationWindow: '5m / 1h',
      recoveryCondition: t('en', 'selfTelemetry.alert.burn.recovery'),
      recoveryKey: 'selfTelemetry.alert.burn.recovery',
      evidence: t('en', 'selfTelemetry.alert.burn.initial'),
      evidenceKey: 'selfTelemetry.alert.burn.initial',
      lastTransitionAt: now,
    });
    this.alerts.set('alert-worker-stall', {
      id: 'alert-worker-stall',
      name: t('en', 'selfTelemetry.alert.worker.name'),
      nameKey: 'selfTelemetry.alert.worker.name',
      firing: false,
      condition: t('en', 'selfTelemetry.alert.worker.condition'),
      conditionKey: 'selfTelemetry.alert.worker.condition',
      observationWindow: '30s',
      recoveryCondition: t('en', 'selfTelemetry.alert.worker.recovery'),
      recoveryKey: 'selfTelemetry.alert.worker.recovery',
      evidence: t('en', 'selfTelemetry.alert.worker.initial'),
      evidenceKey: 'selfTelemetry.alert.worker.initial',
      lastTransitionAt: now,
    });
    this.alerts.set('alert-self-heal-revert', {
      id: 'alert-self-heal-revert',
      name: t('en', 'selfTelemetry.alert.selfHeal.name'),
      nameKey: 'selfTelemetry.alert.selfHeal.name',
      firing: false,
      condition: t('en', 'selfTelemetry.alert.selfHeal.condition'),
      conditionKey: 'selfTelemetry.alert.selfHeal.condition',
      observationWindow: '1m',
      recoveryCondition: t('en', 'selfTelemetry.alert.selfHeal.recovery'),
      recoveryKey: 'selfTelemetry.alert.selfHeal.recovery',
      evidence: t('en', 'selfTelemetry.alert.selfHeal.initial'),
      evidenceKey: 'selfTelemetry.alert.selfHeal.initial',
      lastTransitionAt: now,
    });
    this.alerts.set('alert-dead-mans-switch', {
      id: 'alert-dead-mans-switch',
      name: t('en', 'selfTelemetry.alert.deadMans.name'),
      nameKey: 'selfTelemetry.alert.deadMans.name',
      firing: false,
      condition: t('en', 'selfTelemetry.alert.deadMans.condition'),
      conditionKey: 'selfTelemetry.alert.deadMans.condition',
      observationWindow: '60s',
      recoveryCondition: t('en', 'selfTelemetry.alert.deadMans.recovery'),
      recoveryKey: 'selfTelemetry.alert.deadMans.recovery',
      evidence: t('en', 'selfTelemetry.alert.deadMans.initial'),
      evidenceKey: 'selfTelemetry.alert.deadMans.initial',
      lastTransitionAt: now,
    });
    this.alerts.set('alert-no-data', {
      id: 'alert-no-data',
      name: t('en', 'selfTelemetry.alert.noData.name'),
      nameKey: 'selfTelemetry.alert.noData.name',
      firing: false,
      condition: t('en', 'selfTelemetry.alert.noData.condition'),
      conditionKey: 'selfTelemetry.alert.noData.condition',
      observationWindow: '5m',
      recoveryCondition: t('en', 'selfTelemetry.alert.noData.recovery'),
      recoveryKey: 'selfTelemetry.alert.noData.recovery',
      evidence: t('en', 'selfTelemetry.alert.noData.initial'),
      evidenceKey: 'selfTelemetry.alert.noData.initial',
      lastTransitionAt: now,
    });
  }

  recordHttpRequest(durationMs: number, statusCode: number): void {
    this.requestCount++;
    if (statusCode >= 500) this.errorCount++;
    this.latenciesMs.push(durationMs);
    if (this.latenciesMs.length > 500) this.latenciesMs.shift();
  }

  recordWorkerHeartbeat(timestampMs = Date.now()): void {
    this.workerLastHeartbeatMs = timestampMs;
    this.updateAlert('alert-worker-stall', false, 'selfTelemetry.alert.worker.heartbeat');
    this.updateAlert('alert-dead-mans-switch', false, 'selfTelemetry.alert.deadMans.healthy');
  }

  setBurnAlert(firing: boolean, evidenceKeyOrText: string, params?: Record<string, string | number>): void {
    this.updateAlert('alert-burn-threshold', firing, evidenceKeyOrText, params);
  }

  setNoDataAlert(firing: boolean, serviceId: string): void {
    this.updateAlert(
      'alert-no-data',
      firing,
      firing ? 'selfTelemetry.alert.noData.firing' : 'selfTelemetry.alert.noData.initial',
      { serviceId }
    );
  }

  recordSelfHealRevert(target: string): void {
    this.selfHealReverts++;
    this.updateAlert(
      'alert-self-heal-revert',
      true,
      'selfTelemetry.alert.selfHeal.reverted',
      { target }
    );
  }

  clearSelfHealAlert(): void {
    this.updateAlert(
      'alert-self-heal-revert',
      false,
      'selfTelemetry.alert.selfHeal.cleared'
    );
  }

  setDegraded(key: string, params?: Record<string, string | number>, id = key): void {
    const existing = this.degradedReasons.get(id);
    this.degradedReasons.set(id, {
      id,
      key,
      params,
      since: existing?.since ?? new Date().toISOString(),
    });
  }

  clearDegraded(id: string): void {
    this.degradedReasons.delete(id);
  }

  clearDegradedByPrefix(prefix: string): void {
    for (const id of Array.from(this.degradedReasons.keys())) {
      if (id.startsWith(prefix)) this.degradedReasons.delete(id);
    }
  }

  setReadOnlyCause(cause: ReadOnlyCause, active: boolean): void {
    if (active) this.readOnlyCauses.add(cause);
    else this.readOnlyCauses.delete(cause);
  }

  isReadOnly(): boolean {
    return this.readOnlyCauses.size > 0;
  }

  hasReadOnlyCause(cause: ReadOnlyCause): boolean {
    return this.readOnlyCauses.has(cause);
  }

  /** Mirrors live telemetry path health into degraded reasons and the telemetry read-only cause. */
  applyTelemetryHealth(paths: TelemetryPathState[], allLiveMetricsPathsDown: boolean, fixtureFallbackActive: boolean): void {
    for (const path of paths) {
      const id = `telemetry.path:${path.id}`;
      if (path.consecutiveFailures > 0) {
        this.setDegraded('telemetry.degraded.path', { path: path.id, error: path.lastError ?? '' }, id);
      } else {
        this.clearDegraded(id);
      }
    }
    if (allLiveMetricsPathsDown) this.setDegraded('telemetry.degraded.allMetricsPathsDown');
    else this.clearDegraded('telemetry.degraded.allMetricsPathsDown');
    if (fixtureFallbackActive) this.setDegraded('telemetry.degraded.fixtureReplay');
    else this.clearDegraded('telemetry.degraded.fixtureReplay');
    this.setReadOnlyCause('telemetry', allLiveMetricsPathsDown);
  }

  clearTelemetryHealth(): void {
    this.clearDegradedByPrefix('telemetry.');
    this.setReadOnlyCause('telemetry', false);
  }

  getDegradedReasons(locale: Locale = 'en'): Array<DegradedReason & { message: string }> {
    return Array.from(this.degradedReasons.values()).map((r) => ({
      ...r,
      message: t(locale, r.key, r.params),
    }));
  }

  emitOtelSpan(
    name: string,
    attributes: Record<string, string | number | boolean>,
    durationMs = 1
  ): void {
    this.otlpExportedSpans++;
    if (!this.otlpEndpoint) return;

    const nowNs = BigInt(Date.now()) * 1_000_000n;
    const startNs = nowNs - BigInt(Math.max(1, Math.round(durationMs))) * 1_000_000n;
    const payload = {
      resourceSpans: [
        {
          resource: {
            attributes: [{ key: 'service.name', value: { stringValue: this.serviceName } }],
          },
          scopeSpans: [
            {
              scope: { name: this.serviceName },
              spans: [
                {
                  traceId: Math.random().toString(16).slice(2).padEnd(32, '0').slice(0, 32),
                  spanId: Math.random().toString(16).slice(2).padEnd(16, '0').slice(0, 16),
                  name,
                  kind: 1,
                  startTimeUnixNano: startNs.toString(),
                  endTimeUnixNano: nowNs.toString(),
                  attributes: Object.entries(attributes).map(([key, val]) => ({
                    key,
                    value:
                      typeof val === 'number'
                        ? { doubleValue: val }
                        : typeof val === 'boolean'
                          ? { boolValue: val }
                          : { stringValue: String(val) },
                  })),
                },
              ],
            },
          ],
        },
      ],
    };

    void fetch(`${this.otlpEndpoint}/v1/traces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1000),
    }).catch(() => {
      this.otlpExportErrors++;
    });
  }

  emitOtelMetric(
    name: string,
    value: number,
    attributes: Record<string, string> = {}
  ): void {
    this.otlpExportedMetrics++;
    if (!this.otlpEndpoint) return;

    const nowNs = (BigInt(Date.now()) * 1_000_000n).toString();
    const payload = {
      resourceMetrics: [
        {
          resource: {
            attributes: [{ key: 'service.name', value: { stringValue: this.serviceName } }],
          },
          scopeMetrics: [
            {
              scope: { name: this.serviceName },
              metrics: [
                {
                  name,
                  gauge: {
                    dataPoints: [
                      {
                        asDouble: value,
                        timeUnixNano: nowNs,
                        attributes: Object.entries(attributes).map(([key, val]) => ({
                          key,
                          value: { stringValue: val },
                        })),
                      },
                    ],
                  },
                },
              ],
            },
          ],
        },
      ],
    };

    void fetch(`${this.otlpEndpoint}/v1/metrics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1000),
    }).catch(() => {
      this.otlpExportErrors++;
    });
  }

  emitOtelLog(
    body: string,
    severityText: 'INFO' | 'WARN' | 'ERROR' = 'INFO',
    attributes: Record<string, string | number | boolean> = {}
  ): void {
    this.otlpExportedLogs++;
    if (!this.otlpEndpoint) return;

    const nowNs = (BigInt(Date.now()) * 1_000_000n).toString();
    const payload = {
      resourceLogs: [
        {
          resource: {
            attributes: [{ key: 'service.name', value: { stringValue: this.serviceName } }],
          },
          scopeLogs: [
            {
              scope: { name: this.serviceName },
              logRecords: [
                {
                  timeUnixNano: nowNs,
                  severityText,
                  body: { stringValue: body },
                  attributes: Object.entries(attributes).map(([key, val]) => ({
                    key,
                    value:
                      typeof val === 'number'
                        ? { doubleValue: val }
                        : typeof val === 'boolean'
                          ? { boolValue: val }
                          : { stringValue: String(val) },
                  })),
                },
              ],
            },
          ],
        },
      ],
    };

    void fetch(`${this.otlpEndpoint}/v1/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1000),
    }).catch(() => {
      this.otlpExportErrors++;
    });
  }

  setOnAlertTransition(cb: (alert: PlatformAlert) => void): void {
    this.onAlertTransition = cb;
  }

  private updateAlert(
    id: PlatformAlert['id'],
    firing: boolean,
    evidenceKeyOrText: string,
    evidenceParams?: Record<string, string | number>
  ): void {
    const existing = this.alerts.get(id);
    if (!existing) return;
    const resolvedEvidence = evidenceKeyOrText.includes('.')
      ? t('en', evidenceKeyOrText, evidenceParams)
      : evidenceKeyOrText;
    const transitionChanged = existing.firing !== firing;
    if (transitionChanged || existing.evidence !== resolvedEvidence) {
      existing.firing = firing;
      existing.evidence = resolvedEvidence;
      existing.evidenceKey = evidenceKeyOrText;
      existing.evidenceParams = evidenceParams;
      existing.lastTransitionAt = new Date().toISOString();
      if (transitionChanged) {
        this.onAlertTransition?.({ ...existing });
      }
    }
  }

  evaluateIncidentAlerts(
    incidents: Incident[],
    pageBurnRateThreshold: number,
    selfHealTargets: string[] = []
  ): void {
    const openIncidents = incidents.filter((inc) => inc.status !== 'RESOLVED');
    const burning = openIncidents.find(
      (inc) =>
        inc.sliReport?.burnRateTiers?.some((tier) => tier.severity === 'page' && tier.firing) ||
        (inc.sliReport?.singleWindowBurnRate5m ?? 0) >= pageBurnRateThreshold
    );
    if (burning && burning.sliReport) {
      this.setBurnAlert(true, 'incident.service.burnEvidence', {
        scenarioId: burning.scenarioId,
        burn: burning.sliReport.singleWindowBurnRate5m,
      });
    } else {
      this.setBurnAlert(false, 'selfTelemetry.alert.burn.initial');
    }

    const selfHealConflict = openIncidents.find((inc) =>
      inc.plan?.actions.some((a) => {
        const key = a.refusalReason?.key?.toLowerCase() ?? '';
        return key.includes('selfheal') || key.includes('gitops');
      })
    );
    if (selfHealConflict || selfHealTargets.length > 0) {
      const target =
        selfHealTargets[0] ??
        selfHealConflict?.plan?.actions[0]?.target ??
        selfHealConflict?.serviceId ??
        'gitops';
      this.updateAlert('alert-self-heal-revert', true, 'selfTelemetry.alert.selfHeal.reverted', {
        target,
      });
    } else if (this.selfHealReverts === 0 || openIncidents.length === 0) {
      this.selfHealReverts = 0;
      this.updateAlert('alert-self-heal-revert', false, 'selfTelemetry.alert.selfHeal.initial');
    }

    const noDataInc = openIncidents.find((inc) => Boolean(inc.sliReport?.noDataAlert));
    if (noDataInc) {
      this.setNoDataAlert(true, noDataInc.serviceId);
    } else {
      this.setNoDataAlert(false, '');
    }
  }

  evaluateWorkerHealth(
    maxQueueAgeMs: number,
    oldestQueuedAgeMs: number,
    stallThresholdMs: number,
    persistedHeartbeatMs?: number
  ): void {
    if (persistedHeartbeatMs !== undefined && Number.isFinite(persistedHeartbeatMs)) {
      this.workerLastHeartbeatMs = persistedHeartbeatMs;
    }
    const staleMs = Date.now() - this.workerLastHeartbeatMs;
    if (oldestQueuedAgeMs > maxQueueAgeMs || (oldestQueuedAgeMs > 0 && staleMs > stallThresholdMs)) {
      this.updateAlert('alert-worker-stall', true, 'selfTelemetry.alert.worker.stalled', {
        queueAgeMs: oldestQueuedAgeMs,
        maxQueueAgeMs,
        staleMs,
      });
    } else {
      this.updateAlert('alert-worker-stall', false, 'selfTelemetry.alert.worker.heartbeat');
    }

    if (staleMs > stallThresholdMs * 2) {
      this.updateAlert('alert-dead-mans-switch', true, 'selfTelemetry.alert.deadMans.stalled', {
        staleMs,
      });
    } else {
      this.updateAlert('alert-dead-mans-switch', false, 'selfTelemetry.alert.deadMans.healthy');
    }
  }

  getAlerts(locale: Locale = 'en'): PlatformAlert[] {
    return Array.from(this.alerts.values()).map((a) => ({
      ...a,
      name: t(locale, a.nameKey),
      condition: t(locale, a.conditionKey),
      recoveryCondition: t(locale, a.recoveryKey),
      evidence: a.evidenceKey.includes('.')
        ? t(locale, a.evidenceKey, a.evidenceParams)
        : a.evidence,
    }));
  }

  getMetricsSnapshot(locale: Locale = 'en') {
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const p99 = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.99)] : 0;
    const selfSloObserved =
      this.requestCount > 0
        ? Number(((this.requestCount - this.errorCount) / this.requestCount).toFixed(6))
        : 1;
    const selfSloBurning = selfSloObserved < this.selfSloObjective;
    return {
      requestCount: this.requestCount,
      errorCount: this.errorCount,
      p99LatencyMs: p99,
      selfSloObjective: this.selfSloObjective,
      selfSloObserved,
      selfSloBurning,
      selfHealReverts: this.selfHealReverts,
      degraded: this.degradedReasons.size > 0,
      degradedReasons: this.getDegradedReasons(locale),
      readOnly: this.isReadOnly(),
      readOnlyCauses: Array.from(this.readOnlyCauses),
      workerHeartbeatAgeMs: Date.now() - this.workerLastHeartbeatMs,
      otlpExportedSpans: this.otlpExportedSpans,
      otlpExportedMetrics: this.otlpExportedMetrics,
      otlpExportedLogs: this.otlpExportedLogs,
      otlpExportErrors: this.otlpExportErrors,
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
      `# HELP cha_bagan_read_only_mode 1 if platform mutations are refused (all live telemetry paths down or store unwritable)`,
      `# TYPE cha_bagan_read_only_mode gauge`,
      `cha_bagan_read_only_mode ${snap.readOnly ? 1 : 0}`,
      `# HELP cha_bagan_otlp_exported_spans_total Total OTel spans emitted by platform`,
      `# TYPE cha_bagan_otlp_exported_spans_total counter`,
      `cha_bagan_otlp_exported_spans_total ${snap.otlpExportedSpans}`,
    ];
    return lines.join('\n') + '\n';
  }
}
