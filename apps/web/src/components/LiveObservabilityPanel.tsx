import { t, type Locale } from '@cha-bagan/i18n';
import { Badge } from './ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

export interface AlertView {
  id: string;
  name: string;
  firing: boolean;
  condition: string;
  observationWindow?: string;
  recoveryCondition?: string;
  evidence: string;
}

export interface PlatformMetricsView {
  requestCount: number;
  errorCount: number;
  p99LatencyMs: number;
  selfSloObjective?: number;
  selfSloObserved?: number;
  workerHeartbeatAgeMs: number;
  otlpExportedSpans: number;
  otlpExportedMetrics: number;
  otlpExportedLogs?: number;
}

export interface ServiceSummaryView {
  id: string;
  name: string;
  ownerTeam: string;
  objective: number;
  latencyThresholdMs: number;
  windowDays: number;
}

export interface CalibrationSummaryView {
  total: number;
  attributionPrecision: number;
  correctAbstentionRate: number;
  evidencePathValidityRate: number;
}

export interface AdapterOptionsView {
  reasoning: string[];
  remediation: string[];
  metrics: string[];
}

export function LiveObservabilityPanel({
  locale,
  alerts,
  platformMetrics,
  outboxQueued = 0,
  services = [],
  calibration,
  adapters,
  adapterOptions,
  onSwitchAdapter,
}: {
  locale: Locale;
  alerts: AlertView[];
  platformMetrics?: PlatformMetricsView;
  outboxQueued?: number;
  services?: ServiceSummaryView[];
  calibration: CalibrationSummaryView;
  adapters: { metrics: string; remediation: string; reasoning: string };
  adapterOptions?: AdapterOptionsView;
  onSwitchAdapter: (key: 'metrics' | 'remediation' | 'reasoning', value: string) => void;
}) {
  const reasoningOptions = adapterOptions?.reasoning ?? [adapters.reasoning];
  const remediationOptions = adapterOptions?.remediation ?? [adapters.remediation];
  const metricsOptions = adapterOptions?.metrics ?? [adapters.metrics];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{t(locale, 'obs.alerts')}</CardTitle>
        </CardHeader>
        <CardContent>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {alerts.map((al) => (
            <div key={al.id} className="rounded-md bg-slate-50 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{al.name}</span>
                <Badge variant={al.firing ? 'destructive' : 'success'}>
                  {al.firing ? t(locale, 'obs.statusFiring') : t(locale, 'obs.statusOk')}
                </Badge>
              </div>
              <div className="text-slate-500">{al.condition}</div>
              {al.observationWindow && (
                <div className="text-slate-500">
                  {t(locale, 'obs.observationWindow')}: {al.observationWindow}
                </div>
              )}
              {al.recoveryCondition && (
                <div className="text-slate-500">
                  {t(locale, 'obs.recoveryCondition')}: {al.recoveryCondition}
                </div>
              )}
              <div className="font-mono text-slate-700">{al.evidence}</div>
            </div>
          ))}
        </div>
        </CardContent>
      </Card>

      {platformMetrics && (
        <Card>
          <CardHeader>
            <CardTitle>{t(locale, 'obs.selfSlo')}</CardTitle>
          </CardHeader>
          <CardContent>
          <div className="grid grid-cols-2 gap-2 text-xs md:grid-cols-5">
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.selfSloLabel')}</div>
              <div className="font-semibold">
                {((platformMetrics.selfSloObserved ?? 1) * 100).toFixed(3)}%
              </div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.httpReqErr')}</div>
              <div className="font-semibold">
                {platformMetrics.requestCount} / {platformMetrics.errorCount}
              </div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.p99Label')}</div>
              <div className="font-semibold">{platformMetrics.p99LatencyMs}ms</div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.queueDepth')}</div>
              <div className="font-semibold">{outboxQueued}</div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.otlpCounts')}</div>
              <div className="font-semibold">
                {platformMetrics.otlpExportedSpans}/{platformMetrics.otlpExportedMetrics}/
                {platformMetrics.otlpExportedLogs ?? 0}
              </div>
            </div>
          </div>
          </CardContent>
        </Card>
      )}

      {services.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t(locale, 'sli.title')}</CardTitle>
          </CardHeader>
          <CardContent>
          <Table className="text-xs">
            <TableHeader>
              <TableRow className="border-0 text-slate-500">
                <TableHead>{t(locale, 'obs.serviceId')}</TableHead>
                <TableHead>{t(locale, 'obs.serviceName')}</TableHead>
                <TableHead>{t(locale, 'obs.serviceOwner')}</TableHead>
                <TableHead>{t(locale, 'obs.serviceObjective')}</TableHead>
                <TableHead>{t(locale, 'obs.p99Label')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((s) => (
                <TableRow key={s.id} className="border-0 text-slate-700">
                  <TableCell className="font-mono">{s.id}</TableCell>
                  <TableCell>{s.name}</TableCell>
                  <TableCell>{s.ownerTeam}</TableCell>
                  <TableCell className="font-mono">{(s.objective * 100).toFixed(2)}%</TableCell>
                  <TableCell className="font-mono">{s.latencyThresholdMs}ms</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t(locale, 'obs.calibration')}</CardTitle>
          </CardHeader>
          <CardContent>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.precision')}</div>
              <div className="text-base font-semibold">
                {(calibration.attributionPrecision * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.abstention')}</div>
              <div className="text-base font-semibold">
                {(calibration.correctAbstentionRate * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">{t(locale, 'obs.evidenceValid')}</div>
              <div className="text-base font-semibold">
                {(calibration.evidencePathValidityRate * 100).toFixed(1)}%
              </div>
            </div>
          </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t(locale, 'obs.adapterSwitch')}</CardTitle>
          </CardHeader>
          <CardContent>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div className="mb-1 text-slate-500">{t(locale, 'obs.adapter.reasoning')}</div>
              <NativeSelect
                value={adapters.reasoning}
                onChange={(e) => onSwitchAdapter('reasoning', e.target.value)}
              >
                {reasoningOptions.map((opt) => (
                  <NativeSelectOption key={opt} value={opt}>
                    {opt}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div>
              <div className="mb-1 text-slate-500">{t(locale, 'obs.adapter.remediation')}</div>
              <NativeSelect
                value={adapters.remediation}
                onChange={(e) => onSwitchAdapter('remediation', e.target.value)}
              >
                {remediationOptions.map((opt) => (
                  <NativeSelectOption key={opt} value={opt}>
                    {opt}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div>
              <div className="mb-1 text-slate-500">{t(locale, 'obs.adapter.metrics')}</div>
              <NativeSelect
                value={adapters.metrics}
                onChange={(e) => onSwitchAdapter('metrics', e.target.value)}
              >
                {metricsOptions.map((opt) => (
                  <NativeSelectOption key={opt} value={opt}>
                    {opt}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
