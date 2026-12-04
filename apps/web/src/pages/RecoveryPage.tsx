import { useState } from "react"
import { ShieldAlertIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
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
  } = useOps()

  const canApprove = !degradedMode && (role === "sre" || role === "platform" || role === "owner")
  const canExecute = !degradedMode && (role === "sre" || role === "platform")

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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.recoveryTitle)}</h1>
        <div className="flex items-center gap-2">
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

      {/* Ordered Recovery Ladder Timeline */}
      <TourTarget tourId="recovery-ladder">
        <RecoveryTimeline
          plan={activeScenario.plan}
          canApprove={canApprove}
          canExecute={canExecute}
          onEdit={openEditor}
          onApprove={approveAction}
          onExecute={executeAction}
          onReplay={replayAction}
        />
      </TourTarget>

      {/* Lifecycle Action Controls */}
      <Card>
        <CardContent className="flex flex-wrap justify-between gap-2 pt-6">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={!canApprove} onClick={rejectToReview}>
              {t(UI_TEXT.rejectBtn)}
            </Button>
            <Button variant="outline" size="sm" disabled={!canApprove} onClick={escalateIncident}>
              {t(UI_TEXT.escalateBtn)}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeScenario.status === "RESOLVED" ? (
              <Button
                variant="outline"
                size="sm"
                disabled={!canExecute}
                onClick={() => reopenIncident(t(UI_TEXT.reopenReasonDefault))}
              >
                {t(UI_TEXT.reopenLabel)}
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={verifyRecovery}
                  disabled={!canExecute || activeScenario.verifiedRecovered}
                >
                  {t(UI_TEXT.verifyBtn)}
                </Button>
                <Button size="sm" disabled={!canExecute} onClick={closeIncident}>
                  {t(UI_TEXT.closeIncidentBtn)}
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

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
