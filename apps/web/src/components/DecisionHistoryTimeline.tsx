import { t, type Locale } from '@cha-bagan/i18n';
import { formatUtcPlus6 } from '../lib/api';
import { Badge, Card, CardTitle } from './ui/primitives';

export interface HistoryEventView {
  id: string;
  eventType: string;
  actor: string;
  role: string;
  timestamp: string;
  note: string;
  beforeValue?: string;
  afterValue?: string;
}

export function DecisionHistoryTimeline({
  locale,
  events,
}: {
  locale: Locale;
  events: HistoryEventView[];
}) {
  return (
    <Card className="space-y-3">
      <CardTitle>{t(locale, 'history.title')}</CardTitle>
      {events.length === 0 ? (
        <p className="text-xs text-slate-500">{t(locale, 'history.empty')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-500">
                <th className="py-2 pr-3">{t(locale, 'history.timestamp')}</th>
                <th className="py-2 pr-3">{t(locale, 'history.event')}</th>
                <th className="py-2 pr-3">{t(locale, 'history.actor')}</th>
                <th className="py-2">{t(locale, 'history.note')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2 pr-3 font-mono text-slate-600">
                    {formatUtcPlus6(ev.timestamp)}
                  </td>
                  <td className="py-2 pr-3">
                    <Badge variant="secondary">{ev.eventType}</Badge>
                  </td>
                  <td className="py-2 pr-3 font-mono">
                    {ev.actor} ({ev.role})
                  </td>
                  <td className="py-2 text-slate-700">{ev.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
