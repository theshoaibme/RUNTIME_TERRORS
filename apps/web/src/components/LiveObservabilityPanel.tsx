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

export function LiveObservabilityPanel({
  locale,
  alerts,
  calibration,
  adapters,
  onSwitchAdapter,
}: {
  locale: Locale;
  alerts: AlertView[];
  calibration: CalibrationSummaryView;
  adapters: { metrics: string; remediation: string; reasoning: string };
  onSwitchAdapter: (key: 'metrics' | 'remediation' | 'reasoning', value: string) => void;
}) {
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
                  {al.firing ? 'FIRING' : 'OK'}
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
              <div className="text-slate-500">Precision</div>
              <div className="text-base font-semibold">
                {(calibration.attributionPrecision * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">Abstention</div>
              <div className="text-base font-semibold">
                {(calibration.correctAbstentionRate * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md bg-slate-50 p-2.5">
              <div className="text-slate-500">Evidence Valid</div>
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
              <div className="mb-1 text-slate-500">Reasoning</div>
              <Select
                value={adapters.reasoning}
                onChange={(e) => onSwitchAdapter('reasoning', e.target.value)}
              >
                <option value="rules">rules</option>
                <option value="llm">llm</option>
                <option value="fault">fault</option>
              </Select>
            </div>
            <div>
              <div className="mb-1 text-slate-500">Remediation</div>
              <Select
                value={adapters.remediation}
                onChange={(e) => onSwitchAdapter('remediation', e.target.value)}
              >
                <option value="simulated">simulated</option>
                <option value="git-pr">git-pr</option>
              </Select>
            </div>
            <div>
              <div className="mb-1 text-slate-500">Metrics</div>
              <Select
                value={adapters.metrics}
                onChange={(e) => onSwitchAdapter('metrics', e.target.value)}
              >
                <option value="fixture">fixture</option>
                <option value="live-otel">live-otel</option>
              </Select>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
