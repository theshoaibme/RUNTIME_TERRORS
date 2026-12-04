import { CheckCircle2Icon, ShieldAlertIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { STAT_TONE } from "@/lib/status-styles"
import { UI_TEXT } from "@/i18n/translations"
import type { RecoveryAction, SafetyGateResult } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

interface RecoveryTimelineProps {
  plan: RecoveryAction[]
  canApprove: boolean
  canExecute: boolean
  onEdit: (id: string, title: string, target: string) => void
  onApprove: (id: string) => void
  onExecute: (id: string) => void
  onReplay: (id: string) => void
}

export function RecoveryTimeline({
  plan,
  canApprove,
  canExecute,
  onEdit,
  onApprove,
  onExecute,
  onReplay,
}: RecoveryTimelineProps) {
  const { t } = useLanguage()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t(UI_TEXT.recoveryTitle)}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {plan.map((act) => (
          <div
            key={act.id}
            className="flex flex-col gap-3 rounded-lg bg-muted/50 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {t(UI_TEXT.ladderStepLabel)} {act.ladderStep}
                </Badge>
                <span className="font-medium">{t(act.actionName)}</span>
                <Badge
                  variant={act.status === "refused" ? "destructive" : "secondary"}
                  className={
                    act.status === "executed"
                      ? STAT_TONE.healthy
                      : act.status === "approved"
                        ? STAT_TONE.warning
                        : undefined
                  }
                >
                  {act.status}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-mono">{act.target}</span>
                <Badge variant="secondary">{act.idempotencyClass}</Badge>
                <span>
                  {t(UI_TEXT.reversibilityLabel)}: {t(act.reversibility)}
                </span>
                <span>
                  {t(UI_TEXT.blastRadiusLabel)}: {t(act.blastRadius)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {act.status === "pending" && canApprove && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEdit(act.id, t(act.actionName), act.target)}
                >
                  {t(UI_TEXT.editLabel)}
                </Button>
              )}
              {act.requiresApproval && act.status === "pending" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canApprove}
                  onClick={() => onApprove(act.id)}
                >
                  {t(UI_TEXT.approveBtn)}
                </Button>
              )}
              {act.status !== "executed" && act.status !== "refused" && (
                <Button size="sm" disabled={!canExecute} onClick={() => onExecute(act.id)}>
                  {t(UI_TEXT.executeBtn)}
                </Button>
              )}
              {act.status === "executed" && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!canExecute}
                  onClick={() => onReplay(act.id)}
                >
                  {t(UI_TEXT.replayBtn)}
                </Button>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export function SafetyGatesTimeline({ gates }: { gates: SafetyGateResult[] }) {
  const { t } = useLanguage()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t(UI_TEXT.safetyGatesTitle)}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {gates.map((gate, idx) => (
          <div
            key={gate.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/50 px-4 py-3"
          >
            <div className="flex items-center gap-2.5">
              {gate.passed ? (
                <CheckCircle2Icon className="text-emerald-600 dark:text-emerald-400" />
              ) : (
                <ShieldAlertIcon className="text-destructive" />
              )}
              <span className="text-xs font-mono text-muted-foreground">#{idx + 1}</span>
              <span className="text-sm font-medium">{t(gate.name)}</span>
            </div>
            <Badge
              variant={gate.passed ? "secondary" : "destructive"}
              className={gate.passed ? STAT_TONE.healthy : undefined}
            >
              {t(gate.reason)}
            </Badge>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
