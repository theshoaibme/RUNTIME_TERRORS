import { t, type Locale } from '@cha-bagan/i18n';
import { useState } from 'react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';

export interface AttributionView {
  objectKind: string;
  objectName: string;
  field: string;
  previousValue: string;
  currentValue: string;
  changeEventId: string;
  commitSha: string;
  actor: string;
  mechanism: string;
  failureMode: string;
  failureModeMessage?: { key: string; params?: Record<string, string | number> };
  ruledOut: string[];
  ruledOutMessages?: Array<{ key: string; params?: Record<string, string | number> }>;
  evidenceLinks: Array<{ type: string; id: string; query: string; summary: string }>;
  missingEvidenceGaps: string[];
  missingEvidenceGapMessages?: Array<{ key: string; params?: Record<string, string | number> }>;
  operatorCorrected?: boolean;
}

export function AttributionEvidencePanel({
  locale,
  serviceId,
  incidentStatus,
  clarificationPrompt,
  controlPlaneKinds = [],
  attribution,
  onConfirm,
  onDecline,
  onAnswerClarification,
}: {
  locale: Locale;
  serviceId?: string;
  incidentStatus?: string;
  clarificationPrompt?: string;
  controlPlaneKinds?: string[];
  attribution: AttributionView | null;
  onConfirm: (payload: {
    object_kind: string;
    object_name: string;
    field: string;
    previous_value: string;
    current_value: string;
    change_event: string;
    ruled_out: string[];
  }) => void;
  onDecline: () => void;
  onAnswerClarification?: (answer: string) => void;
}) {
  const [objectName, setObjectName] = useState(attribution?.objectName ?? serviceId ?? '');
  const [field, setField] = useState(attribution?.field ?? '');
  const [selectedQuery, setSelectedQuery] = useState<string | null>(null);
  const [clarificationAnswer, setClarificationAnswer] = useState('');

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{t(locale, 'attribution.title')}</CardTitle>
        {attribution?.operatorCorrected && (
          <Badge variant="warning">{t(locale, 'attribution.correctedBadge')}</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">

      {!attribution ? (
        <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-900">
          {t(locale, 'attribution.aiUnavailable')}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 rounded-md bg-slate-50 p-3 text-xs md:grid-cols-2">
            <div>
              <span className="text-slate-500">{t(locale, 'attribution.object')}: </span>
              <span className="font-mono font-medium">
                {attribution.objectKind}/{attribution.objectName}
              </span>
            </div>
            <div>
              <span className="text-slate-500">{t(locale, 'attribution.field')}: </span>
              <span className="font-mono">{attribution.field}</span>
            </div>
            <div>
              <span className="text-slate-500">{t(locale, 'attribution.previousValue')}: </span>
              <span className="font-mono">{attribution.previousValue}</span>
            </div>
            <div>
              <span className="text-slate-500">{t(locale, 'attribution.currentValue')}: </span>
              <span className="font-mono">{attribution.currentValue}</span>
            </div>
            <div>
              <span className="text-slate-500">{t(locale, 'attribution.changeEvent')}: </span>
              <span className="font-mono">
                {attribution.commitSha} ({attribution.changeEventId})
              </span>
            </div>
            <div>
              <span className="text-slate-500">{t(locale, 'attribution.mechanism')}: </span>
              <span className="font-mono">{attribution.mechanism}</span>
            </div>
          </div>

          <div>
            <h3 className="mb-1 text-xs font-semibold text-slate-600">
              {t(locale, 'attribution.ruledOut')}
            </h3>
            <ul className="list-disc space-y-1 pl-4 text-xs text-slate-700">
              {(attribution.ruledOutMessages ?? []).length > 0
                ? attribution.ruledOutMessages!.map((m, idx) => (
                    <li key={idx}>{t(locale, m.key, m.params)}</li>
                  ))
                : attribution.ruledOut.map((r, idx) => <li key={idx}>{r}</li>)}
            </ul>
          </div>

          <div>
            <h3 className="mb-1 text-xs font-semibold text-slate-600">
              {t(locale, 'attribution.evidence')}
            </h3>
            <div className="flex flex-wrap gap-2">
              {attribution.evidenceLinks.map((ev) => (
                <Button
                  key={ev.id}
                  size="sm"
                  variant="secondary"
                  onClick={() => setSelectedQuery(`${ev.type.toUpperCase()} [${ev.id}]: ${ev.query} -> ${ev.summary}`)}
                >
                  {ev.type}:{ev.id}
                </Button>
              ))}
            </div>
            {selectedQuery && (
              <pre className="mt-2 overflow-x-auto rounded-md bg-slate-900 p-2.5 text-xs text-slate-100">
                {selectedQuery}
              </pre>
            )}
          </div>

          {attribution.missingEvidenceGaps.length > 0 && (
            <div className="rounded-md bg-amber-50 p-2.5 text-xs text-amber-900">
              <span className="font-semibold">{t(locale, 'attribution.unresolved')}: </span>
              {attribution.missingEvidenceGaps.join('; ')}
            </div>
          )}
        </>
      )}

      {incidentStatus === 'NEEDS_REVIEW' && onAnswerClarification && (
        <div className="rounded-md bg-amber-50 p-3 text-xs space-y-2">
          <div className="font-semibold text-amber-900">{t(locale, 'agent.clarificationTitle')}</div>
          {clarificationPrompt && <div className="text-amber-800">{clarificationPrompt}</div>}
          <div className="flex flex-wrap gap-2">
            <Input
              value={clarificationAnswer}
              onChange={(e) => setClarificationAnswer(e.target.value)}
              placeholder={t(locale, 'agent.clarificationPlaceholder')}
              className="h-8 flex-1 bg-white text-xs"
            />
            <Button
              size="sm"
              onClick={() => {
                if (!clarificationAnswer.trim()) return;
                onAnswerClarification(clarificationAnswer);
                setClarificationAnswer('');
              }}
            >
              {t(locale, 'agent.clarificationSubmit')}
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-2">
        <Input
          value={objectName}
          onChange={(e) => setObjectName(e.target.value)}
          className="h-8 w-44 font-mono text-xs"
        />
        <Input
          value={field}
          onChange={(e) => setField(e.target.value)}
          className="h-8 w-64 font-mono text-xs"
        />
        <Button
          size="sm"
          onClick={() =>
            onConfirm({
              object_kind: attribution?.objectKind ?? controlPlaneKinds[0] ?? '',
              object_name: objectName,
              field,
              previous_value: attribution?.previousValue ?? '',
              current_value: attribution?.currentValue ?? '',
              change_event: attribution?.commitSha ?? '',
              ruled_out: attribution?.ruledOut ?? [t(locale, 'attribution.manualConfirmation')],
            })
          }
        >
          {t(locale, 'attribution.confirm')}
        </Button>
        <Button size="sm" variant="secondary" onClick={onDecline}>
          {t(locale, 'attribution.decline')}
        </Button>
      </div>
      </CardContent>
    </Card>
  );
}
