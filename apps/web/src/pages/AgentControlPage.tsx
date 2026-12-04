import { useState } from "react"
import { CheckCircle2Icon, ShieldAlertIcon, XCircleIcon } from "lucide-react"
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
  SparklineCapsuleBarsCard,
  SparklineLollipopCard,
  SparklineSmoothAreaCard,
  SparklineThresholdCard,
} from "@/components/ops/SparklineStats"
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

      {/* ReUI Sparkline Agent Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SparklineThresholdCard
          id="agent-guardrails"
          label={t(UI_TEXT.statGuardrailPassRateLabel)}
          value={`${passPct}%`}
          threshold={90}
          color={blockedCount === 0 ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
          data={
            steps.length > 0
              ? steps.map((s) => ({
                  label: `S${s.step}`,
                  val: s.guardrailStatus === "pass" ? 100 : s.guardrailStatus === "warn" ? 60 : 20,
                }))
              : [
                  { label: "S1", val: 100 },
                  { label: "S2", val: 100 },
                ]
          }
          badge={{
            label: blockedCount === 0 ? t(UI_TEXT.statPassedLabel) : t(UI_TEXT.statBlockedLabel),
            tone: blockedCount === 0 ? "healthy" : "critical",
          }}
        />
        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.statTrajectoryTokensLabel)}
          value={String(steps.length)}
          footnote={`${totalTokens} ${t(UI_TEXT.statTokensLabel)}`}
          color="oklch(0.62 0.19 255)"
          data={
            steps.length > 0
              ? steps.map((s) => ({ label: `S${s.step}`, val: s.tokens }))
              : [
                  { label: "S1", val: 0 },
                  { label: "S2", val: 0 },
                ]
          }
          badge={{ label: `${totalTokens}`, tone: "neutral" }}
        />
        <SparklineLollipopCard
          label={t(UI_TEXT.statMeanLatencyLabel)}
          value={`${meanLatencyMs}ms`}
          calloutLeft={autonomy}
          calloutRight={`${reasoningAdapter} / ${telemetryAdapter}`}
          color="oklch(0.62 0.22 300)"
          points={steps.length > 0 ? steps.map((s) => s.durationMs) : [120, 140, 110]}
          badge={{
            label: autonomy,
            tone: autonomy === "L0" ? "critical" : "healthy",
          }}
        />
        <SparklineSmoothAreaCard
          id="agent-verdicts"
          label={t(UI_TEXT.guardrailsTitle)}
          value={`${passCount}/${steps.length}`}
          color={blockedCount > 0 ? "oklch(0.62 0.22 25)" : "oklch(0.646 0.222 142.495)"}
          data={[
            { label: t(UI_TEXT.statPassedLabel), val: passCount },
            { label: t(UI_TEXT.statWarnLabel), val: warnCount },
            { label: t(UI_TEXT.statBlockedLabel), val: blockedCount },
          ]}
          badge={{ label: reasoningAdapter, tone: "neutral" }}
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
                <ToggleGroupItem
                  key={lvl}
                  value={lvl}
                  className={
                    lvl === autonomy
                      ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                      : undefined
                  }
                >
                  {lvl}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-sm text-muted-foreground">
              {t(AUTONOMY_LABELS[autonomy].plain)}
            </p>
            <ul className="flex flex-col gap-2 text-sm">
              {AUTONOMY_LABELS[autonomy].features.map((feat) => (
                <li key={feat.label.en} className="flex items-center gap-2">
                  {feat.enabled ? (
                    <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircleIcon className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className={feat.enabled ? undefined : "text-muted-foreground"}>
                    {t(feat.label)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        </TourTarget>

        {/* Live Adapter Switcher */}
        <TourTarget tourId="agent-adapters">
        <Card className="h-full">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">{t(UI_TEXT.adaptersTitle)}</CardTitle>
              <div className="flex items-center gap-1.5">
                <Badge
                  variant={reasoningAdapter === "fault" ? "destructive" : "secondary"}
                  className={reasoningAdapter !== "fault" ? STAT_TONE.healthy : undefined}
                >
                  {reasoningAdapter}
                </Badge>
                <Badge variant="outline">{telemetryAdapter}</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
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
                      <SelectItem value="llm">{t(UI_TEXT.adapterLlm)}</SelectItem>
                      <SelectItem value="rules">{t(UI_TEXT.adapterRules)}</SelectItem>
                      <SelectItem value="fault">{t(UI_TEXT.adapterFault)}</SelectItem>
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
                    <SelectValue>
                      {telemetryAdapter === "live"
                        ? t(UI_TEXT.adapterLiveOtel)
                        : t(UI_TEXT.adapterFixture)}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="fixture">{t(UI_TEXT.adapterFixture)}</SelectItem>
                      <SelectItem value="live">{t(UI_TEXT.adapterLiveOtel)}</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
            <ul className="flex flex-col gap-2 text-sm">
              <li className="flex items-center gap-2">
                <CheckCircle2Icon
                  className={
                    reasoningAdapter === "fault"
                      ? "size-4 shrink-0 text-rose-500"
                      : "size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  }
                />
                <span className="text-muted-foreground">
                  {reasoningAdapter === "llm"
                    ? t(UI_TEXT.adapterLlmDesc)
                    : reasoningAdapter === "fault"
                      ? t(UI_TEXT.adapterFaultDesc)
                      : t(UI_TEXT.adapterRulesDesc)}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="text-muted-foreground">
                  {telemetryAdapter === "live"
                    ? t(UI_TEXT.adapterLiveOtelDesc)
                    : t(UI_TEXT.adapterFixtureDesc)}
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>
        </TourTarget>
      </div>
      )}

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
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">{t(UI_TEXT.guardrailsTitle)}</CardTitle>
            <Badge variant="secondary" className={STAT_TONE.healthy}>
              5/5
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            UI_TEXT.guardrailInputLabel,
            UI_TEXT.guardrailToolLabel,
            UI_TEXT.guardrailOutputLabel,
            UI_TEXT.guardrailPolicyLabel,
            UI_TEXT.guardrailBudgetLabel,
          ].map((label, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">#{idx + 1}</span>
                <span className="truncate text-sm font-medium">{t(label)}</span>
              </div>
              <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            </div>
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
