import { t, type Locale } from '@cha-bagan/i18n';
import { useState } from 'react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';

export interface SliReportView {
  serviceId: string;
  objective: number;
  windowDays: number;
  userVisibleSli: number;
  userVisibleErrorRate: number;
  internalErrorRate: number;
  retryAmplificationFactor: number;
  singleWindowBurnRate5m: number;
  errorBudgetRemainingPercent: number;
  lowTrafficGuardTriggered: boolean;
  burnRateTiers: Array<{
    tier: number;
    name: string;
    longWindowMinutes: number;
    shortWindowMinutes: number;
    longBurnRate: number;
    shortBurnRate: number;
    threshold: number;
    firing: boolean;
    severity: string;
  }>;
  exclusionsApplied: Array<{
    ruleId: string;
    ruleName: string;
    descriptionKey: string;
    removedCount: number;
    sliWithoutExclusion: number;
  }>;
  latencySli?: {
    thresholdMs: number;
    p99Ms: number;
    goodRatio: number;
    firing: boolean;
    affectedRoutes: string[];
  };
  perMerchantSli?: Array<{
    merchantId: string;
    total: number;
    failed: number;
    errorRate: number;
    firing: boolean;
  }>;
}

export function SliOverviewPanel({
  locale,
  sli,
  objectiveBounds,
  onRecomputeObjective,
  onExportSlo,
}: {
  locale: Locale;
  sli: SliReportView;
  objectiveBounds?: { min: number; max: number; step: number };
  onRecomputeObjective: (objective: number) => void;
  onExportSlo?: (format: 'openslo' | 'prometheus') => void;
}) {
  const [editedObjective, setEditedObjective] = useState<string | null>(null);
  const objectiveInput = editedObjective ?? String(sli.objective);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>{t(locale, 'sli.title')}</CardTitle>
        {sli.lowTrafficGuardTriggered && (
          <Badge variant="warning">{t(locale, 'sli.lowTrafficGuard')}</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-xs text-slate-500">{t(locale, 'sli.userVisible')}</div>
          <div className="text-xl font-semibold text-slate-900">
            {(sli.userVisibleSli * 100).toFixed(3)}%
          </div>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-xs text-slate-500">{t(locale, 'sli.internalRate')}</div>
          <div className="text-xl font-semibold text-slate-900">
            {(sli.internalErrorRate * 100).toFixed(2)}%
          </div>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-xs text-slate-500">{t(locale, 'sli.singleWindow')}</div>
          <div className="text-xl font-semibold text-slate-900">
            {sli.singleWindowBurnRate5m}x
          </div>
        </div>
        <div className="rounded-md bg-slate-50 p-3">
          <div className="text-xs text-slate-500">{t(locale, 'sli.budgetRemaining')}</div>
          <div className="text-xl font-semibold text-slate-900">
            {sli.errorBudgetRemainingPercent}%
          </div>
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {t(locale, 'sli.multiWindow')}
        </h3>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
          {sli.burnRateTiers.map((tier) => (
            <div key={tier.tier} className="rounded-md bg-slate-50 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">
                  T{tier.tier} ({tier.longWindowMinutes}m / {tier.shortWindowMinutes}m)
                </span>
                <Badge variant={tier.firing ? 'destructive' : 'secondary'}>
                  {tier.threshold}x
                </Badge>
              </div>
              <div className="mt-1 text-slate-600">
                L: {tier.longBurnRate}x · S: {tier.shortBurnRate}x
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {t(locale, 'sli.exclusionsTitle')}
        </h3>
        <div className="space-y-1.5">
          {sli.exclusionsApplied.map((ex) => (
            <div
              key={ex.ruleId}
              className="flex flex-wrap items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-xs"
            >
              <span>{t(locale, ex.descriptionKey)}</span>
              <span className="font-mono text-slate-700">
                {t(locale, 'sli.removedCount')}: {ex.removedCount} ·{' '}
                {t(locale, 'sli.withoutExclusion')}: {(ex.sliWithoutExclusion * 100).toFixed(3)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {sli.latencySli && (
        <div className="rounded-md bg-slate-50 p-3 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold">{t(locale, 'sli.latencyTitle')}</span>
            <Badge variant={sli.latencySli.firing ? 'destructive' : 'success'}>
              {sli.latencySli.firing ? t(locale, 'obs.statusFiring') : t(locale, 'obs.statusOk')}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-4 text-slate-600 font-mono">
            <span>{t(locale, 'sli.p99')}: {sli.latencySli.p99Ms}ms</span>
            <span>{t(locale, 'sli.threshold')}: {sli.latencySli.thresholdMs}ms</span>
            <span>{t(locale, 'sli.goodRatio')}: {(sli.latencySli.goodRatio * 100).toFixed(2)}%</span>
          </div>
        </div>
      )}

      {sli.perMerchantSli && sli.perMerchantSli.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="font-medium text-slate-600">{t(locale, 'sli.perMerchantSli')}:</span>
          {sli.perMerchantSli.map((m) => (
            <Badge key={m.merchantId} variant={m.firing ? 'destructive' : 'secondary'}>
              {m.merchantId}: {(m.errorRate * 100).toFixed(1)}% ({m.failed}/{m.total})
            </Badge>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <span className="text-xs text-slate-600">{t(locale, 'sli.objectiveConfig')}:</span>
        <Input
          type="number"
          step={objectiveBounds?.step ?? 0.001}
          min={objectiveBounds?.min ?? 0.9}
          max={objectiveBounds?.max ?? 0.9999}
          value={objectiveInput}
          onChange={(e) => setEditedObjective(e.target.value)}
          className="h-8 w-28 font-mono text-xs"
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            onRecomputeObjective(Number(objectiveInput));
            setEditedObjective(null);
          }}
        >
          {t(locale, 'sli.applyConfig')}
        </Button>
        {onExportSlo && (
          <>
            <Button size="sm" variant="secondary" onClick={() => onExportSlo('openslo')}>
              {t(locale, 'sli.exportOpenSlo')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onExportSlo('prometheus')}>
              {t(locale, 'sli.exportPrometheus')}
            </Button>
          </>
        )}
      </div>
      </CardContent>
    </Card>
  );
}
