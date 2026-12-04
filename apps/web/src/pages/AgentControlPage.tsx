import { useState } from "react"
import { ShieldAlertIcon, ShieldCheckIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { AUTONOMY_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { hasPermission } from "@/lib/routes"
import { STAT_TONE } from "@/lib/status-styles"
import type { AutonomyLevel, ReasoningAdapter, TelemetryAdapter } from "@/types/ops"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { LlmConfigDialog } from "@/components/ops/LlmConfigDialog"
import {
  StatProgressCard,
  StatSegmentedCard,
  StatSplitCard,
  StatTrendCard,
} from "@/components/ops/StatCards"
import { TrajectoryViewer } from "@/components/ops/TrajectoryViewer"
import { TourTarget } from "@/components/ui/tour"

const LEVELS: AutonomyLevel[] = ["L0", "L1", "L2", "L3"]

export function AgentControlPage() {
  const { t } = useLanguage()
  const [killOpen, setKillOpen] = useState(false)
  const {
    activeScenario,
    role,
    autonomy,
    degradedMode,
    setAutonomy,
    triggerKillSwitch,
    takeOverAgent,
    runAgentOnActive,
    reasoningAdapter,
    telemetryAdapter,
    setAdapters,
    answerClarification,
  } = useOps()

  const canRunAgent = !degradedMode && hasPermission(role, "agent:run")
  const canKillSwitch = !degradedMode && hasPermission(role, "agent:kill_switch")

  const steps = activeScenario.trajectory
  const passCount = steps.filter((s) => s.guardrailStatus === "pass").length
  const warnCount = steps.filter((s) => s.guardrailStatus === "warn").length
  const blockedCount = steps.filter((s) => s.guardrailStatus === "blocked").length
  const totalTokens = steps.reduce((sum, s) => sum + s.tokens, 0)
  const meanLatencyMs = steps.length > 0 ? Math.round(steps.reduce((sum, s) => sum + s.durationMs, 0) / steps.length) : 0
  const passPct = steps.length > 0 ? Math.round((passCount / steps.length) * 100) : 100

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.agentTitle)}</h1>

        <TourTarget tourId="agent-killswitch" className="flex flex-wrap gap-2">
          {canRunAgent && (
            <>
              <LlmConfigDialog
                disabled={degradedMode}
                onSaved={(cfg) => {
                  if (cfg.enabled) setAdapters({ reasoningAdapter: "llm" })
                }}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void runAgentOnActive()}
              >
                {t(UI_TEXT.runAgentLabel)}
              </Button>
              <Button variant="outline" size="sm" onClick={takeOverAgent}>
                {t(UI_TEXT.takeOverLabel)}
              </Button>
            </>
          )}
          {canKillSwitch && (
            <AlertDialog open={killOpen} onOpenChange={setKillOpen}>
              <AlertDialogTrigger render={<Button variant="destructive" size="sm" />}>
                {t(UI_TEXT.killSwitch)}
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t(UI_TEXT.killSwitchTitle)}</AlertDialogTitle>
                  <AlertDialogDescription>{t(UI_TEXT.killSwitchDesc)}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t(UI_TEXT.cancel)}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      triggerKillSwitch()
                      setKillOpen(false)
                    }}
                  >
                    {t(UI_TEXT.confirmStop)}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </TourTarget>
      </div>

      {/* ReUI Agent Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatProgressCard
          label={t(UI_TEXT.statGuardrailPassRateLabel)}
          value={`${passPct}%`}
          percent={passPct}
          captionLeft={`${t(UI_TEXT.statPassedLabel)}: ${passCount}/${steps.length}`}
          captionRight={`${t(UI_TEXT.statBlockedLabel)}: ${blockedCount}`}
          badge={{
            label: blockedCount === 0 ? t(UI_TEXT.statPassedLabel) : t(UI_TEXT.statBlockedLabel),
            variant: blockedCount === 0 ? "secondary" : "destructive",
            className: blockedCount === 0 ? STAT_TONE.healthy : undefined,
          }}
        />
        <StatSplitCard
          label={t(UI_TEXT.statTrajectoryTokensLabel)}
          value={String(steps.length)}
          badge={{ label: `${totalTokens} tok`, variant: "outline" }}
          items={[
            { label: t(UI_TEXT.statPassedLabel), value: String(passCount) },
            { label: t(UI_TEXT.statWarnLabel), value: String(warnCount) },
            { label: t(UI_TEXT.statBlockedLabel), value: String(blockedCount) },
            { label: "Tokens", value: String(totalTokens) },
          ]}
        />
        <StatTrendCard
          label={t(UI_TEXT.statMeanLatencyLabel)}
          value={`${meanLatencyMs}ms`}
          footnote={`${autonomy} · ${reasoningAdapter} / ${telemetryAdapter}`}
          badge={{
            label: autonomy,
            variant: autonomy === "L0" ? "destructive" : "secondary",
            className: autonomy !== "L0" ? STAT_TONE.info : undefined,
          }}
        />
        <StatSegmentedCard
          label={t(UI_TEXT.guardrailsTitle)}
          value={String(steps.length)}
          badge={{ label: reasoningAdapter, variant: "outline" }}
          segments={[
            { label: t(UI_TEXT.statPassedLabel), count: passCount, colorClass: "bg-emerald-500" },
            { label: t(UI_TEXT.statWarnLabel), count: warnCount, colorClass: "bg-amber-500" },
            { label: t(UI_TEXT.statBlockedLabel), count: blockedCount, colorClass: "bg-rose-500" },
          ]}
        />
      </div>

      {canRunAgent && (
      <div className="grid gap-6 md:grid-cols-2">
        {/* Autonomy Selector */}
        <TourTarget tourId="agent-autonomy">
        <Card className="h-full">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">{t(UI_TEXT.autonomyTitle)}</CardTitle>
              <Badge variant="outline">{t(AUTONOMY_LABELS[autonomy].short)}</Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <ToggleGroup
              value={[autonomy]}
              disabled={degradedMode}
              onValueChange={(vals) => {
                const next = vals[0] as AutonomyLevel | undefined
                if (next) setAutonomy(next)
              }}
            >
              {LEVELS.map((lvl) => (
                <ToggleGroupItem key={lvl} value={lvl}>
                  {lvl}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">
              {t(AUTONOMY_LABELS[autonomy].plain)}
            </p>
          </CardContent>
        </Card>
        </TourTarget>

        {/* Live Adapter Switcher */}
        <TourTarget tourId="agent-adapters">
        <Card className="h-full">
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.adaptersTitle)}</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="adp-reason">{t(UI_TEXT.reasoningLabel)}</FieldLabel>
                <Select
                  value={reasoningAdapter}
                  disabled={degradedMode}
                  onValueChange={(v) => setAdapters({ reasoningAdapter: v as ReasoningAdapter })}
                >
                  <SelectTrigger id="adp-reason">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="llm">LLM</SelectItem>
                      <SelectItem value="rules">Rules</SelectItem>
                      <SelectItem value="fault">Fault</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="adp-tel">{t(UI_TEXT.telemetryLabel)}</FieldLabel>
                <Select
                  value={telemetryAdapter}
                  disabled={degradedMode}
                  onValueChange={(v) => setAdapters({ telemetryAdapter: v as TelemetryAdapter })}
                >
                  <SelectTrigger id="adp-tel">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="fixture">Fixture</SelectItem>
                      <SelectItem value="live">Live OTel</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
        </TourTarget>
      </div>
      )}

      {/* ReUI Agent Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatProgressCard
          label={t(UI_TEXT.statGuardrailPassRateLabel)}
          value={`${passPct}%`}
          percent={passPct}
          captionLeft={`${t(UI_TEXT.statPassedLabel)}: ${passCount}/${steps.length}`}
          captionRight={`${t(UI_TEXT.statBlockedLabel)}: ${blockedCount}`}
          badge={{
            label: blockedCount === 0 ? t(UI_TEXT.statPassedLabel) : t(UI_TEXT.statBlockedLabel),
            variant: blockedCount === 0 ? "secondary" : "destructive",
            className: blockedCount === 0 ? STAT_TONE.healthy : undefined,
          }}
        />
        <StatSplitCard
          label={t(UI_TEXT.statTrajectoryTokensLabel)}
          value={String(steps.length)}
          badge={{ label: `${totalTokens} tok`, variant: "outline" }}
          items={[
            { label: t(UI_TEXT.statPassedLabel), value: String(passCount) },
            { label: t(UI_TEXT.statWarnLabel), value: String(warnCount) },
            { label: t(UI_TEXT.statBlockedLabel), value: String(blockedCount) },
            { label: "Tokens", value: String(totalTokens) },
          ]}
        />
        <StatTrendCard
          label={t(UI_TEXT.statMeanLatencyLabel)}
          value={`${meanLatencyMs}ms`}
          footnote={`${autonomy} · ${reasoningAdapter} / ${telemetryAdapter}`}
          badge={{
            label: autonomy,
            variant: autonomy === "L0" ? "destructive" : "secondary",
            className: autonomy !== "L0" ? STAT_TONE.info : undefined,
          }}
        />
        <StatSegmentedCard
          label={t(UI_TEXT.guardrailsTitle)}
          value={String(steps.length)}
          badge={{ label: reasoningAdapter, variant: "outline" }}
          segments={[
            { label: t(UI_TEXT.statPassedLabel), count: passCount, colorClass: "bg-emerald-500" },
            { label: t(UI_TEXT.statWarnLabel), count: warnCount, colorClass: "bg-amber-500" },
            { label: t(UI_TEXT.statBlockedLabel), count: blockedCount, colorClass: "bg-rose-500" },
          ]}
        />
      </div>

      {/* Clarification if needed */}
      {activeScenario.clarificationQuestion && (
        <Alert variant="destructive">
          <ShieldAlertIcon />
          <AlertTitle>{t(activeScenario.clarificationQuestion)}</AlertTitle>
          <AlertDescription className="flex flex-wrap gap-2 pt-2">
            {activeScenario.clarificationOptions?.map((opt, idx) => (
              <Button
                key={idx}
                size="sm"
                disabled={degradedMode}
                variant={idx === 0 ? "default" : "outline"}
                onClick={() => answerClarification(idx)}
              >
                {t(opt)}
              </Button>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {/* 5 External Guardrail Layers (R16) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
            <CardTitle className="text-base">{t(UI_TEXT.guardrailsTitle)}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {[
            UI_TEXT.guardrailInputLabel,
            UI_TEXT.guardrailToolLabel,
            UI_TEXT.guardrailOutputLabel,
            UI_TEXT.guardrailPolicyLabel,
            UI_TEXT.guardrailBudgetLabel,
          ].map((label, idx) => (
            <Badge key={idx} variant="secondary" className={STAT_TONE.healthy}>
              {t(label)}
            </Badge>
          ))}
        </CardContent>
      </Card>

      {/* Interactive Step-by-Step Trajectory Viewer */}
      <TourTarget tourId="agent-trajectory">
        <TrajectoryViewer steps={activeScenario.trajectory} />
      </TourTarget>
    </div>
  )
}
