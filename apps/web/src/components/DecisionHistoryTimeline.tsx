import { t, type Locale } from '@cha-bagan/i18n';
import { formatUtcPlus6 } from '../lib/api';
import { Badge } from './ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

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
    <Card>
      <CardHeader>
        <CardTitle>{t(locale, 'history.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-xs text-slate-500">{t(locale, 'history.empty')}</p>
        ) : (
          <Table className="text-xs">
            <TableHeader>
              <TableRow className="border-0 text-slate-500">
                <TableHead>{t(locale, 'history.timestamp')}</TableHead>
                <TableHead>{t(locale, 'history.event')}</TableHead>
                <TableHead>{t(locale, 'history.actor')}</TableHead>
                <TableHead>{t(locale, 'history.note')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((ev) => (
                <TableRow key={ev.id} className="border-0">
                  <TableCell className="font-mono text-slate-600">
                    {formatUtcPlus6(ev.timestamp)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{ev.eventType}</Badge>
                  </TableCell>
                  <TableCell className="font-mono">
                    {ev.actor} ({ev.role})
                  </TableCell>
                  <TableCell className="text-slate-700">{ev.note}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
