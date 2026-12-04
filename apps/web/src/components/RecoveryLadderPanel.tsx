import { t, type Locale } from '@cha-bagan/i18n';
import { Badge, Button, Card, CardTitle } from './ui/primitives';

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
  onApprove,
  onReject,
  onEscalate,
  onExecute,
  onVerify,
  onClose,
  onReopen,
}: {
  locale: Locale;
  incidentStatus: string;
  plan: RemediationPlanView | null;
  onApprove: (planId: string) => void;
  onReject: (planId: string) => void;
  onEscalate: (planId: string) => void;
  onExecute: (planId: string, actionId: string, action: string, target: string, key: string) => void;
  onVerify: () => void;
  onClose: () => void;
  onReopen: () => void;
}) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t(locale, 'remediation.title')}</CardTitle>
        <Badge variant={incidentStatus === 'RESOLVED' ? 'success' : 'secondary'}>
          {incidentStatus}
        </Badge>
      </div>

      {plan && (
        <div className="space-y-2">
          {plan.actions.map((act) => (
            <div key={act.id} className="rounded-md bg-slate-50 p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono font-semibold">
                  L{act.ladderLevel}: {act.action} → {act.target}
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
      </div>
    </Card>
  );
}
