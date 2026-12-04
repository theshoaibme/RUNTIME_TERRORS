import { useState } from "react"
import { ShieldAlertIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { hasPermission } from "@/lib/routes"
import { STAT_TONE } from "@/lib/status-styles"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  RecoveryTimeline,
  SafetyGatesTimeline,
} from "@/components/ops/SafetyAndRecoveryTimelines"
import {
  StatProgressCard,
  StatSegmentedCard,
  StatSplitCard,
  StatTrendCard,
} from "@/components/ops/StatCards"
import { GitHubConfigDialog } from "@/components/ops/GitHubConfigDialog"
import { TourTarget } from "@/components/ui/tour"

export function RecoveryPage() {
  const { t } = useLanguage()
  const {
    activeScenario,
    role,
    degradedMode,
    approveAction,
    executeAction,
    replayAction,
    rejectToReview,
    escalateIncident,
    verifyRecovery,
    closeIncident,
    reopenIncident,
    editPlanAction,
    selfRollback,
  } = useOps()

  const canApprove = !degradedMode && hasPermission(role, "incident:approve")
  const canReject = !degradedMode && hasPermission(role, "incident:reject")
  const canEscalate =
    !degradedMode &&
    (hasPermission(role, "incident:escalate") || hasPermission(role, "incident:propose"))
  const canPropose = !degradedMode && hasPermission(role, "incident:propose")
  const canExecute = !degradedMode && hasPermission(role, "incident:execute")
  const canVerify = !degradedMode && hasPermission(role, "incident:verify")
  const canClose = !degradedMode && hasPermission(role, "incident:close")
  const canReopen = !degradedMode && hasPermission(role, "incident:reopen")

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [editTarget, setEditTarget] = useState("")

  const openEditor = (id: string, title: string, target: string) => {
    setEditingId(id)
    setEditTitle(title)
    setEditTarget(target)
  }

  const saveEdit = () => {
    if (!editingId || !editTitle.trim() || !editTarget.trim()) return
    editPlanAction(editingId, editTitle.trim(), editTarget.trim())
    setEditingId(null)
  }

  const passedGates = activeScenario.safetyGates.filter((g) => g.passed).length
  const blockedGates = activeScenario.safetyGates.length - passedGates
  const executedActions = activeScenario.plan.filter((a) => a.status === "executed" || a.status === "replayed").length
  const pendingActions = activeScenario.plan.filter((a) => a.status === "pending" || a.status === "approved").length
  const refusedActions = activeScenario.plan.filter((a) => a.status === "refused").length
  const ladderPct = activeScenario.plan.length > 0 ? Math.round((executedActions / activeScenario.plan.length) * 100) : 0

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.recoveryTitle)}</h1>
        <div className="flex items-center gap-2">
          {(role === "super_admin" || role === "sre" || role === "platform") && (
            <GitHubConfigDialog disabled={degradedMode} />
          )}
          <Badge variant="outline">{t(STATUS_LABELS[activeScenario.status])}</Badge>
          <Badge
            variant={activeScenario.verifiedRecovered ? "secondary" : "destructive"}
            className={activeScenario.verifiedRecovered ? STAT_TONE.healthy : undefined}
          >
            {activeScenario.verifiedRecovered
              ? t(UI_TEXT.verifiedLabel)
              : t(UI_TEXT.unverifiedLabel)}
          </Badge>
        </div>
      </div>

      {!canExecute && (
        <Alert>
          <ShieldAlertIcon />
          <AlertTitle>
            {role === "manager"
              ? t(UI_TEXT.managerReadOnlyNotice)
              : t(UI_TEXT.ownerApproveOnlyNotice)}
          </AlertTitle>
        </Alert>
      )}

      {/* ReUI Recovery Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatSegmentedCard
          label={t(UI_TEXT.statGatesSummaryLabel)}
          value={`${passedGates}/${activeScenario.safetyGates.length}`}
          badge={{
            label: blockedGates === 0 ? t(UI_TEXT.statPassedLabel) : t(UI_TEXT.statBlockedLabel),
            variant: blockedGates === 0 ? "secondary" : "destructive",
            className: blockedGates === 0 ? STAT_TONE.healthy : undefined,
          }}
          segments={[
            { label: t(UI_TEXT.statPassedLabel), count: passedGates, colorClass: "bg-emerald-500" },
            { label: t(UI_TEXT.statBlockedLabel), count: blockedGates, colorClass: "bg-rose-500" },
          ]}
        />
        <StatProgressCard
          label={t(UI_TEXT.statLadderCompletionLabel)}
          value={`${ladderPct}%`}
          percent={ladderPct}
          captionLeft={`${t(UI_TEXT.statExecutedLabel)}: ${executedActions}/${activeScenario.plan.length}`}
          captionRight={t(STATUS_LABELS[activeScenario.status])}
          badge={{
            label: `${executedActions}/${activeScenario.plan.length}`,
            variant: "secondary",
            className: ladderPct === 100 ? STAT_TONE.healthy : STAT_TONE.info,
          }}
        />
        <StatSplitCard
          label={t(UI_TEXT.statActionsBreakdownLabel)}
          value={String(activeScenario.plan.length)}
          badge={{ label: activeScenario.service, variant: "outline" }}
          items={[
            { label: t(UI_TEXT.statExecutedLabel), value: String(executedActions) },
            { label: t(UI_TEXT.statPendingLabel), value: String(pendingActions) },
            { label: t(UI_TEXT.statRefusedLabel), value: String(refusedActions) },
            { label: t(UI_TEXT.statPassedLabel), value: String(passedGates) },
          ]}
        />
        <StatTrendCard
          label={t(UI_TEXT.verifiedLabel)}
          value={activeScenario.verifiedRecovered ? t(UI_TEXT.verifiedLabel) : t(UI_TEXT.unverifiedLabel)}
          footnote={`${t(STATUS_LABELS[activeScenario.status])} · ${activeScenario.severity}`}
          badge={{
            label: activeScenario.severity,
            variant: activeScenario.verifiedRecovered ? "secondary" : "destructive",
            className: activeScenario.verifiedRecovered ? STAT_TONE.healthy : undefined,
            pulse: activeScenario.verifiedRecovered,
          }}
        />
      </div>

      {/* Ordered Recovery Ladder Timeline */}
      <TourTarget tourId="recovery-ladder">
        <RecoveryTimeline
          plan={activeScenario.plan}
          canEdit={canPropose}
          canApprove={canApprove}
          canExecute={canExecute}
          onEdit={openEditor}
          onApprove={approveAction}
          onExecute={executeAction}
          onReplay={replayAction}
        />
      </TourTarget>

      {/* Lifecycle Action Controls */}
      {(canReject || canEscalate || canExecute || canVerify || canClose || canReopen) && (
        <Card>
          <CardContent className="flex flex-wrap justify-between gap-2 pt-6">
            <div className="flex flex-wrap gap-2">
              {canReject && (
                <Button variant="outline" size="sm" onClick={rejectToReview}>
                  {t(UI_TEXT.rejectBtn)}
                </Button>
              )}
              {canEscalate && (
                <Button variant="outline" size="sm" onClick={escalateIncident}>
                  {t(UI_TEXT.escalateBtn)}
                </Button>
              )}
              {canExecute && (
                <Button variant="outline" size="sm" onClick={selfRollback}>
                  {t(UI_TEXT.selfRollbackBtn)}
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {activeScenario.status === "RESOLVED" ? (
                canReopen && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => reopenIncident(t(UI_TEXT.reopenReasonDefault))}
                  >
                    {t(UI_TEXT.reopenLabel)}
                  </Button>
                )
              ) : (
                <>
                  {canVerify && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={verifyRecovery}
                      disabled={activeScenario.verifiedRecovered}
                    >
                      {t(UI_TEXT.verifyBtn)}
                    </Button>
                  )}
                  {canClose && (
                    <Button size="sm" onClick={closeIncident}>
                      {t(UI_TEXT.closeIncidentBtn)}
                    </Button>
                  )}
                </>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Chain-of-Responsibility Safety Gates Timeline */}
      <TourTarget tourId="recovery-gates">
        <SafetyGatesTimeline gates={activeScenario.safetyGates} />
      </TourTarget>

      {/* Edit Plan Step Dialog */}
      <Dialog open={editingId !== null} onOpenChange={(o) => !o && setEditingId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(UI_TEXT.editPlanTitle)}</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="plan-title">{t(UI_TEXT.actionNameLabel)}</FieldLabel>
              <Input
                id="plan-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="plan-target">{t(UI_TEXT.targetLabel)}</FieldLabel>
              <Input
                id="plan-target"
                value={editTarget}
                onChange={(e) => setEditTarget(e.target.value)}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingId(null)}>
              {t(UI_TEXT.cancel)}
            </Button>
            <Button onClick={saveEdit}>{t(UI_TEXT.saveLabel)}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
