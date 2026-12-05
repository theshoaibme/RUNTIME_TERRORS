import { useState } from "react"
import { CheckIcon, PencilIcon, UserCheckIcon, XIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { hasPermission } from "@/lib/routes"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireItem,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire"

export function HumanReviewPanel() {
  const { t } = useLanguage()
  const {
    activeScenario,
    role,
    degradedMode,
    agentBusy,
    answerClarification,
    approveAction,
    executeAction,
    rejectToReview,
    editPlanAction,
    takeOverAgent,
  } = useOps()

  const [editingActionId, setEditingActionId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [editTarget, setEditTarget] = useState("")

  const canApprove = !degradedMode && hasPermission(role, "incident:approve")
  const canExecute = !degradedMode && hasPermission(role, "incident:execute")
  const canRunAgent = !degradedMode && hasPermission(role, "agent:run")

  const hasClarification = Boolean(activeScenario.clarificationQuestion)
  const pendingActions = activeScenario.plan.filter(
    (a) => a.status === "pending" || a.status === "approved"
  )
  const isTakeover = activeScenario.status === "ESCALATED"

  if (activeScenario.id === "NONE") {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{t(UI_TEXT.humanReviewTitle)}</CardTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            {hasClarification && (
              <Badge variant="destructive">{t(UI_TEXT.humanReviewNeedsInput)}</Badge>
            )}
            {pendingActions.length > 0 && !hasClarification && (
              <Badge variant="secondary" className={STAT_TONE.warning}>
                {t(UI_TEXT.humanReviewAwaitingApproval)}
              </Badge>
            )}
            {!hasClarification && pendingActions.length === 0 && (
              <Badge variant="secondary" className={STAT_TONE.healthy}>
                {activeScenario.status}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {hasClarification && activeScenario.clarificationQuestion && (
          <div className="rounded-lg bg-muted/40 p-4">
            <Questionnaire
              onSubmit={(e) => {
                e.preventDefault()
                const formData = new FormData(e.currentTarget)
                const raw = formData.get("clarification")
                const idx = typeof raw === "string" ? Number(raw) : -1
                if (Number.isInteger(idx) && idx >= 0) {
                  answerClarification(idx)
                }
              }}
            >
              <QuestionnaireItem name="clarification">
                <QuestionnaireTitle>
                  {t(activeScenario.clarificationQuestion)}
                </QuestionnaireTitle>
                <QuestionnaireDescription>
                  {t(UI_TEXT.humanReviewNeedsInput)}
                </QuestionnaireDescription>
                <QuestionnaireChoices>
                  {(activeScenario.clarificationOptions ?? []).map((opt, idx) => (
                    <QuestionnaireChoice
                      key={idx}
                      value={String(idx)}
                      disabled={degradedMode}
                    >
                      {t(opt)}
                    </QuestionnaireChoice>
                  ))}
                </QuestionnaireChoices>
                <QuestionnaireActions>
                  <QuestionnaireSubmit size="sm" disabled={degradedMode}>
                    {t(UI_TEXT.approveBtn)}
                  </QuestionnaireSubmit>
                </QuestionnaireActions>
              </QuestionnaireItem>
            </Questionnaire>
          </div>
        )}

        {pendingActions.length > 0 ? (
          <div className="flex flex-col gap-3">
            {pendingActions.map((action) => {
              const isEditing = editingActionId === action.id
              return (
                <div
                  key={action.id}
                  className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3.5"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {t(action.actionName).replace(/_/g, " ")}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="text-[11px]">
                            {action.idempotencyClass === "idempotent"
                              ? t(UI_TEXT.idempotentLabel)
                              : t(UI_TEXT.nonIdempotentLabel)}
                          </Badge>
                          <Badge variant="secondary" className="text-[11px]">
                            {action.status === "approved"
                              ? t(UI_TEXT.actionApprovedLabel)
                              : action.status === "executed"
                                ? t(UI_TEXT.actionExecutedLabel)
                                : action.status === "refused"
                                  ? t(UI_TEXT.actionRejectedLabel)
                                  : t(UI_TEXT.actionPendingLabel)}
                          </Badge>
                        </div>
                      </div>
                      <span className="break-all text-xs text-muted-foreground">
                        {action.target}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2">
                      {action.status === "pending" && canApprove && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            className="w-full justify-start"
                            disabled={agentBusy}
                            onClick={() => approveAction(action.id)}
                          >
                            <CheckIcon data-icon="inline-start" />
                            {t(UI_TEXT.approveBtn)}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="w-full justify-start"
                            disabled={agentBusy}
                            onClick={() => {
                              setEditingActionId(action.id)
                              setEditTitle(t(action.actionName))
                              setEditTarget(action.target)
                            }}
                          >
                            <PencilIcon data-icon="inline-start" />
                            {t(UI_TEXT.editPlanShortBtn)}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="w-full justify-start"
                            disabled={agentBusy}
                            onClick={rejectToReview}
                          >
                            <XIcon data-icon="inline-start" />
                            {t(UI_TEXT.rejectBtn)}
                          </Button>
                        </>
                      )}

                      {action.status === "approved" && canExecute && (
                        <Button
                          type="button"
                          size="sm"
                          variant="default"
                          className="w-full justify-start"
                          disabled={agentBusy}
                          onClick={() => executeAction(action.id)}
                        >
                          {t(UI_TEXT.runBtnShort)}
                        </Button>
                      )}

                      {canRunAgent && !isTakeover && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-full justify-start"
                          disabled={agentBusy}
                          onClick={takeOverAgent}
                        >
                          <UserCheckIcon data-icon="inline-start" />
                          {t(UI_TEXT.takeOverLabel)}
                        </Button>
                      )}
                    </div>
                  </div>

                  {isEditing && (
                    <div className="flex flex-wrap items-center gap-2 rounded-md bg-background/70 p-2.5">
                      <Input
                        className="min-w-48 flex-1"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                      />
                      <Input
                        className="min-w-44 flex-1 font-mono text-xs"
                        value={editTarget}
                        onChange={(e) => setEditTarget(e.target.value)}
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          if (editTitle.trim() && editTarget.trim()) {
                            editPlanAction(action.id, editTitle.trim(), editTarget.trim())
                            setEditingActionId(null)
                          }
                        }}
                      >
                        {t(UI_TEXT.approveBtn)}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingActionId(null)}
                      >
                        {t(UI_TEXT.rejectBtn)}
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          !hasClarification && (
            <div className="rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
              {t(UI_TEXT.humanReviewAllClear)}
            </div>
          )
        )}
      </CardContent>
    </Card>
  )
}
