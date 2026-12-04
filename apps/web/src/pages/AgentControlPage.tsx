import { useState } from "react"
import { ShieldAlertIcon } from "lucide-react"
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
                <ToggleGroupItem key={lvl} value={lvl}>
                  {lvl}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">
              {t(AUTONOMY_LABELS[autonomy].plain)}
            </p>
            <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              {AUTONOMY_LABELS[autonomy].features.map((feat) => (
                <li key={feat.en} className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-foreground">•</span>
                  <span>{t(feat)}</span>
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
                    <SelectValue />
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
          <CardTitle className="text-base">{t(UI_TEXT.guardrailsTitle)}</CardTitle>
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
