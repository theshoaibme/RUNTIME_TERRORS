import { t, type Locale } from '@cha-bagan/i18n';
import { Badge, Button, Card, CardTitle, Select } from './ui/primitives';

export interface TrajectoryStepView {
  id: string;
  stepNumber: number;
  timestamp: string;
  tool: string;
  reasoningSummary: string;
  resultSummary: string;
  tokensUsed: number;
  durationMs: number;
  guardrailDecisions: Array<{
    layer: string;
    allowed: boolean;
    reasonKey: string;
  }>;
}

export function AgentControlPanel({
  locale,
  autonomyLevel,
  killSwitchActive,
  trajectory,
  onChangeAutonomy,
  onToggleKillSwitch,
  onRunAgent,
}: {
  locale: Locale;
  autonomyLevel: string;
  killSwitchActive: boolean;
  trajectory: TrajectoryStepView[];
  onChangeAutonomy: (level: string) => void;
  onToggleKillSwitch: (active: boolean) => void;
  onRunAgent: () => void;
}) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t(locale, 'agent.title')}</CardTitle>
        {killSwitchActive && (
          <Badge variant="destructive">{t(locale, 'agent.killSwitchActive')}</Badge>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-600">{t(locale, 'agent.autonomy')}:</span>
          <Select value={autonomyLevel} onChange={(e) => onChangeAutonomy(e.target.value)}>
            <option value="L0">L0 — Observe</option>
            <option value="L1">L1 — Suggest</option>
            <option value="L2">L2 — Act with approval</option>
            <option value="L3">L3 — Act within guardrails</option>
          </Select>
        </div>

        <Button size="sm" onClick={onRunAgent}>
          {t(locale, 'agent.run')}
        </Button>

        <Button
          size="sm"
          variant={killSwitchActive ? 'secondary' : 'destructive'}
          onClick={() => onToggleKillSwitch(!killSwitchActive)}
        >
          {t(locale, 'agent.killSwitch')}
        </Button>
      </div>

      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-600">{t(locale, 'agent.trajectory')}</h3>
        {trajectory.length === 0 ? (
          <p className="text-xs text-slate-500">No agent steps recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {trajectory.map((step) => (
              <div key={step.id} className="rounded-md bg-slate-50 p-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold">
                    #{step.stepNumber} {step.tool}
                  </span>
                  <span className="text-slate-500">
                    {step.durationMs}ms · {step.tokensUsed} tok
                  </span>
                </div>
                <div className="text-slate-700">{step.reasoningSummary}</div>
                <div className="text-slate-600">{step.resultSummary}</div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {step.guardrailDecisions.map((g, idx) => (
                    <Badge key={idx} variant={g.allowed ? 'success' : 'destructive'}>
                      {g.layer}: {g.allowed ? 'OK' : g.reasonKey}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
