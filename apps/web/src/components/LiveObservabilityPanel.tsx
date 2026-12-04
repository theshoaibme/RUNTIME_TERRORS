import { t, type Locale } from '@cha-bagan/i18n';
import { Badge, Card, CardTitle, Select } from './ui/primitives';

export interface AlertView {
  id: string;
  name: string;
  firing: boolean;
  condition: string;
  evidence: string;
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
  calibration,
  adapters,
  adapterOptions,
  onSwitchAdapter,
}: {
  locale: Locale;
  alerts: AlertView[];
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
      <Card className="space-y-3">
        <CardTitle>{t(locale, 'obs.alerts')}</CardTitle>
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
              <div className="font-mono text-slate-700">{al.evidence}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <CardTitle>{t(locale, 'obs.calibration')}</CardTitle>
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
        </Card>

        <Card className="space-y-3">
          <CardTitle>{t(locale, 'obs.adapterSwitch')}</CardTitle>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div className="mb-1 text-slate-500">{t(locale, 'obs.adapter.reasoning')}</div>
              <Select
                value={adapters.reasoning}
                onChange={(e) => onSwitchAdapter('reasoning', e.target.value)}
              >
                {reasoningOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <div className="mb-1 text-slate-500">{t(locale, 'obs.adapter.remediation')}</div>
              <Select
                value={adapters.remediation}
                onChange={(e) => onSwitchAdapter('remediation', e.target.value)}
              >
                {remediationOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <div className="mb-1 text-slate-500">{t(locale, 'obs.adapter.metrics')}</div>
              <Select
                value={adapters.metrics}
                onChange={(e) => onSwitchAdapter('metrics', e.target.value)}
              >
                {metricsOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
