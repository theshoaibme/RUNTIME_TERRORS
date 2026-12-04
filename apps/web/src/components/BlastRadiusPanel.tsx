import { t, type Locale } from '@cha-bagan/i18n';
import { Badge } from './ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';

export interface BlastRadiusView {
  affectedServices: string[];
  affectedRoutes: string[];
  affectedJourneys: string[];
  affectedPods: string[];
  userVisibleRequestCount: number;
  userVisibleErrorRate: number;
  internalErrorRate: number;
  retryAmplificationFactor: number;
}

export interface LocalizedMessageView {
  key: string;
  params?: Record<string, string | number>;
}

export function BlastRadiusPanel({
  locale,
  severity,
  severityReason,
  blast,
}: {
  locale: Locale;
  severity: string;
  severityReason: string | LocalizedMessageView;
  blast: BlastRadiusView;
}) {
  const renderedReason =
    typeof severityReason === 'string'
      ? severityReason
      : t(locale, severityReason.key, severityReason.params);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{t(locale, 'blast.title')}</CardTitle>
        <Badge variant={severity === 'SEV-1' ? 'destructive' : 'warning'}>{severity}</Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-slate-600">
          {t(locale, 'blast.severityReason')}: {renderedReason}
        </p>

      <div className="grid grid-cols-3 gap-3 text-xs">
        <div className="rounded-md bg-slate-50 p-2.5">
          <div className="text-slate-500">{t(locale, 'sli.userVisibleErrorRate')}</div>
          <div className="text-sm font-semibold">{(blast.userVisibleErrorRate * 100).toFixed(2)}%</div>
        </div>
        <div className="rounded-md bg-slate-50 p-2.5">
          <div className="text-slate-500">{t(locale, 'sli.internalRate')}</div>
          <div className="text-sm font-semibold">{(blast.internalErrorRate * 100).toFixed(2)}%</div>
        </div>
        <div className="rounded-md bg-slate-50 p-2.5">
          <div className="text-slate-500">{t(locale, 'blast.amplification')}</div>
          <div className="text-sm font-semibold">{blast.retryAmplificationFactor}x</div>
        </div>
      </div>

      <div className="space-y-1 text-xs text-slate-700">
        <div>
          <span className="font-medium">{t(locale, 'blast.affectedServices')}:</span>{' '}
          {blast.affectedServices.join(', ')}
        </div>
        <div>
          <span className="font-medium">{t(locale, 'blast.affectedRoutes')}:</span>{' '}
          {blast.affectedRoutes.join(', ')}
        </div>
        <div>
          <span className="font-medium">{t(locale, 'blast.affectedJourneys')}:</span>{' '}
          {blast.affectedJourneys.join(', ')}
        </div>
      </div>
      </CardContent>
    </Card>
  );
}
