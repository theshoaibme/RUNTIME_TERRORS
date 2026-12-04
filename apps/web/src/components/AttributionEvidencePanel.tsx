import { t, type Locale } from '@cha-bagan/i18n';
import { useState } from 'react';
import { Badge, Button, Card, CardTitle } from './ui/primitives';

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
  ruledOut: string[];
  evidenceLinks: Array<{ type: string; id: string; query: string; summary: string }>;
  missingEvidenceGaps: string[];
  operatorCorrected?: boolean;
}

export function AttributionEvidencePanel({
  locale,
  serviceId,
  controlPlaneKinds = [],
  attribution,
  onConfirm,
  onDecline,
}: {
  locale: Locale;
  serviceId?: string;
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
}) {
  const [objectName, setObjectName] = useState(attribution?.objectName ?? serviceId ?? '');
  const [field, setField] = useState(attribution?.field ?? '');
  const [selectedQuery, setSelectedQuery] = useState<string | null>(null);

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <CardTitle>{t(locale, 'attribution.title')}</CardTitle>
        {attribution?.operatorCorrected && (
          <Badge variant="warning">{t(locale, 'attribution.correctedBadge')}</Badge>
        )}
      </div>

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
              {attribution.ruledOut.map((r, idx) => (
                <li key={idx}>{r}</li>
              ))}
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

      <div className="flex flex-wrap items-center gap-2 pt-2">
        <input
          value={objectName}
          onChange={(e) => setObjectName(e.target.value)}
          className="h-8 rounded-md bg-slate-100 px-2 text-xs font-mono"
        />
        <input
          value={field}
          onChange={(e) => setField(e.target.value)}
          className="h-8 w-64 rounded-md bg-slate-100 px-2 text-xs font-mono"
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
    </Card>
  );
}
