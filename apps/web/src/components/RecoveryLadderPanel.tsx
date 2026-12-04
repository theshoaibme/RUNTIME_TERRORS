import { t, type Locale } from '@cha-bagan/i18n';
import { useState } from 'react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';

export interface PirView {
  id: string;
  rootCause: string;
  impactSummary: string;
  actionItems: string[];
  generatedAt: string;
  generatedBy: string;
}

export interface RemediationPlanView {
  id: string;
  approvalState: string;
  actions: Array<{
    id: string;
    action: string;
    ladderLevel: number;
    target: string;
    idempotencyClass: string;
    reversibility: string;
    blastRadiusScope: string;
    idempotencyKey: string;
    requiresApproval: boolean;
    status: string;
    refusalReason?: { key: string; params?: Record<string, string | number> };
  }>;
}

export function RecoveryLadderPanel({
  locale,
  incidentStatus,
  plan,
  pir,
  onApprove,
  onReject,
  onEscalate,
  onExecute,
  onEditPlan,
  onVerify,
  onClose,
  onReopen,
  onGeneratePir,
  onSelfRollback,
}: {
  locale: Locale;
  incidentStatus: string;
  plan: RemediationPlanView | null;
  pir?: PirView | null;
  onApprove: (planId: string) => void;
  onReject: (planId: string) => void;
  onEscalate: (planId: string) => void;
  onExecute: (planId: string, actionId: string, action: string, target: string, key: string) => void;
  onEditPlan?: (planId: string, actions: Array<{ id: string; target: string }>) => void;
  onVerify: () => void;
  onClose: () => void;
  onReopen: () => void;
  onGeneratePir?: () => void;
  onSelfRollback?: () => void;
}) {
  const [editingPlan, setEditingPlan] = useState(false);
  const [targetEdits, setTargetEdits] = useState<Record<string, string>>({});
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{t(locale, 'remediation.title')}</CardTitle>
        <Badge variant={incidentStatus === 'RESOLVED' ? 'success' : 'secondary'}>
          {incidentStatus}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
      {plan && (
        <div className="space-y-2">
          {plan.actions.map((act) => (
            <div key={act.id} className="rounded-md bg-slate-50 p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono font-semibold">
                  L{act.ladderLevel}: {act.action} →{' '}
                  {editingPlan ? (
                    <Input
                      value={targetEdits[act.id] ?? act.target}
                      onChange={(e) => setTargetEdits((prev) => ({ ...prev, [act.id]: e.target.value }))}
                      className="inline-block h-7 w-56 bg-white px-2 text-xs font-mono"
                    />
                  ) : (
                    act.target
                  )}
                </div>
                <Badge variant={act.status === 'executed' ? 'success' : 'secondary'}>
                  {act.status}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-3 text-slate-600">
                <span>
                  {t(locale, 'remediation.idempotency')}: {act.idempotencyClass}
                </span>
                <span>
                  {t(locale, 'remediation.reversibility')}: {act.reversibility}
                </span>
                <span>
                  {t(locale, 'remediation.scope')}: {act.blastRadiusScope}
                </span>
              </div>
              {act.refusalReason && (
                <div className="rounded bg-red-50 p-2 text-red-800">
                  {t(locale, 'remediation.refusalReason')}:{' '}
                  {t(locale, act.refusalReason.key, act.refusalReason.params)}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onExecute(plan.id, act.id, act.action, act.target, act.idempotencyKey)}
                >
                  {t(locale, 'remediation.execute')}
                </Button>
              </div>
            </div>
          ))}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" onClick={() => onApprove(plan.id)}>
              {t(locale, 'remediation.approve')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onReject(plan.id)}>
              {t(locale, 'remediation.reject')}
            </Button>
            <Button size="sm" variant="destructive" onClick={() => onEscalate(plan.id)}>
              {t(locale, 'remediation.escalate')}
            </Button>
            {onEditPlan && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (editingPlan) {
                    const edits = plan.actions.map((a) => ({
                      id: a.id,
                      target: targetEdits[a.id] ?? a.target,
                    }));
                    onEditPlan(plan.id, edits);
                    setEditingPlan(false);
                  } else {
                    setEditingPlan(true);
                  }
                }}
              >
                {editingPlan ? t(locale, 'remediation.savePlan') : t(locale, 'remediation.editPlan')}
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <Button size="sm" variant="secondary" onClick={onVerify}>
          {t(locale, 'remediation.verify')}
        </Button>
        <Button size="sm" onClick={onClose}>
          {t(locale, 'remediation.close')}
        </Button>
        {incidentStatus === 'RESOLVED' && (
          <Button size="sm" variant="secondary" onClick={onReopen}>
            {t(locale, 'remediation.reopen')}
          </Button>
        )}
        {onGeneratePir && (
          <Button size="sm" variant="secondary" onClick={onGeneratePir}>
            {t(locale, 'pir.generate')}
          </Button>
        )}
        {onSelfRollback && (
          <Button size="sm" variant="secondary" onClick={onSelfRollback}>
            {t(locale, 'remediation.selfRollback')}
          </Button>
        )}
      </div>

      {pir && (
        <div className="rounded-md bg-slate-50 p-3 text-xs space-y-1.5">
          <div className="font-semibold text-slate-900">
            {t(locale, 'pir.title')} · {pir.id}
          </div>
          <div>
            <span className="text-slate-500">{t(locale, 'pir.rootCause')}: </span>
            <span className="font-mono">{pir.rootCause}</span>
          </div>
          <div>
            <span className="text-slate-500">{t(locale, 'pir.impact')}: </span>
            <span>{pir.impactSummary}</span>
          </div>
          <div>
            <div className="text-slate-500">{t(locale, 'pir.actionItems')}:</div>
            <ul className="list-disc pl-4">
              {pir.actionItems.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      </CardContent>
    </Card>
  );
}
