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
    params?: Record<string, string | number>;
  }>;
}

export interface AutonomyLevelOption {
  id: string;
  labelKey: string;
}

export function AgentControlPanel({
  locale,
  autonomyLevel,
  autonomyLevels = [],
  killSwitchActive,
  trajectory,
  onChangeAutonomy,
  onToggleKillSwitch,
  onRunAgent,
}: {
  locale: Locale;
  autonomyLevel: string;
  autonomyLevels?: AutonomyLevelOption[];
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
            {autonomyLevels.map((lvl) => (
              <option key={lvl.id} value={lvl.id}>
                {t(locale, lvl.labelKey)}
              </option>
            ))}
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
          <p className="text-xs text-slate-500">{t(locale, 'agent.noTrajectory')}</p>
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
                      {g.layer}: {g.allowed ? t(locale, 'obs.statusOk') : t(locale, g.reasonKey, g.params)}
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
