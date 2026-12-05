import { useMemo } from "react"
import { CheckCircle2Icon, PauseIcon, PlayIcon, ShieldAlertIcon, UserCheckIcon, XCircleIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { AUTONOMY_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { hasPermission } from "@/lib/routes"
import { STAT_TONE } from "@/lib/status-styles"
import type { AutonomyLevel, ReasoningAdapter } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AgentAiWorkspace } from "@/components/ops/AgentAiWorkspace"
import { HumanReviewPanel } from "@/components/ops/HumanReviewPanel"
import { LlmConfigDialog } from "@/components/ops/LlmConfigDialog"
import {
  SparklineCapsuleBarsCard,
  SparklineLollipopCard,
  SparklineMiniLineCard,
  SparklineThresholdCard,
} from "@/components/ops/SparklineStats"
import { TrajectoryViewer } from "@/components/ops/TrajectoryViewer"
import { TourTarget } from "@/components/ui/tour"

const LEVELS: AutonomyLevel[] = ["L0", "L1", "L2", "L3"]

export function AgentControlPage() {
  const { t } = useLanguage()
  const {
    activeScenario,
    services,
    scenarios,
    backendConnected,
    role,
    autonomy,
    degradedMode,
    killSwitchActive,
    agentBusy,
    setAutonomy,
    triggerKillSwitch,
    clearKillSwitch,
    takeOverAgent,
    runAgentOnActive,
    reasoningAdapter,
    telemetryAdapter,
    setAdapters,
  } = useOps()

  const canRunAgent = !degradedMode && hasPermission(role, "agent:run")
  const canKillSwitch = !degradedMode && hasPermission(role, "agent:kill_switch")

  const steps = activeScenario.trajectory
  const { blockedCount, totalTokens, meanLatencyMs, passPct, guardrailLayers } = useMemo(() => {
    let pass = 0
    let blocked = 0
    let tokens = 0
    let duration = 0
    const layerStats: Record<string, { passed: number; blocked: number }> = {
      Input: { passed: 0, blocked: 0 },
      Tool: { passed: 0, blocked: 0 },
      Output: { passed: 0, blocked: 0 },
      Policy: { passed: 0, blocked: 0 },
      Budget: { passed: 0, blocked: 0 },
    }
    for (const s of steps) {
      if (s.guardrailStatus === "pass") pass++
      else if (s.guardrailStatus === "blocked") blocked++
      tokens += s.tokens
      duration += s.durationMs
      for (const v of s.guardrailVerdicts ?? []) {
        const key = Object.keys(layerStats).find((k) => v.layer.toLowerCase().includes(k.toLowerCase()))
        if (key) {
          if (v.allowed) layerStats[key]!.passed++
          else layerStats[key]!.blocked++
        }
      }
    }
    const layers = [
      { key: "Input", label: UI_TEXT.guardrailInputLabel, ...layerStats.Input! },
      { key: "Tool", label: UI_TEXT.guardrailToolLabel, ...layerStats.Tool! },
      { key: "Output", label: UI_TEXT.guardrailOutputLabel, ...layerStats.Output! },
      { key: "Policy", label: UI_TEXT.guardrailPolicyLabel, ...layerStats.Policy! },
      { key: "Budget", label: UI_TEXT.guardrailBudgetLabel, ...layerStats.Budget! },
    ]
    return {
      passCount: pass,
      blockedCount: blocked,
      totalTokens: tokens,
      meanLatencyMs: steps.length > 0 ? Math.round(duration / steps.length) : 0,
      passPct: steps.length > 0 ? Math.round((pass / steps.length) * 100) : 100,
      guardrailLayers: layers,
    }
  }, [steps])

  const healthyLayers = guardrailLayers.filter((l) => l.blocked === 0).length
  const isTakeover = activeScenario.status === "ESCALATED"
  const activeIncidentsCount = scenarios.filter((s) => s.status !== "RESOLVED").length
  const avgBudgetPct =
    services.length > 0
      ? Number(
          (services.reduce((sum, s) => sum + s.budgetRemainingPct, 0) / services.length).toFixed(1)
        )
      : activeScenario.budgetRemainingPct
  const budgetSeries =
    services.length >= 2
      ? services.map((s) => ({ label: s.id, val: s.budgetRemainingPct }))
      : [
          { label: activeScenario.service, val: activeScenario.budgetRemainingPct },
          { label: "target", val: 99.9 },
        ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.agentTitle)}</h1>
          {agentBusy && <Badge variant="secondary">{t(UI_TEXT.agentRunningLabel)}</Badge>}
          {killSwitchActive && (
            <Badge variant="destructive">{t(UI_TEXT.agentKillSwitchActiveBadge)}</Badge>
          )}
          {isTakeover && (
            <Badge variant="outline">{t(UI_TEXT.agentTakeoverActiveBadge)}</Badge>
          )}
        </div>

        <TourTarget tourId="agent-killswitch" className="flex flex-wrap items-center gap-2">
          {canRunAgent && (
            <LlmConfigDialog
              disabled={degradedMode || agentBusy}
              onSaved={(cfg) => {
                if (cfg.enabled) setAdapters({ reasoningAdapter: "llm" })
              }}
            />
          )}

          {(canRunAgent || canKillSwitch) && (
            agentBusy ? (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => triggerKillSwitch()}
              >
                <PauseIcon data-icon="inline-start" />
                {t(UI_TEXT.pauseStopBtn)}
              </Button>
            ) : killSwitchActive ? (
              <Button
                variant="secondary"
                size="sm"
                className={STAT_TONE.healthy}
                onClick={() => void clearKillSwitch()}
              >
                <PlayIcon data-icon="inline-start" />
                {t(UI_TEXT.clearKillSwitchBtn)}
              </Button>
            ) : (
              <Button
                variant="default"
                size="sm"
                disabled={activeScenario.id === "NONE" || activeScenario.status === "RESOLVED"}
                onClick={() => void runAgentOnActive()}
              >
                <PlayIcon data-icon="inline-start" />
                {t(UI_TEXT.runBtnShort)}
              </Button>
            )
          )}

          {canRunAgent && (
            <Button
              variant={isTakeover ? "secondary" : "outline"}
              size="sm"
              className={isTakeover ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : undefined}
              disabled={agentBusy || activeScenario.id === "NONE" || isTakeover}
              onClick={takeOverAgent}
            >
              <UserCheckIcon data-icon="inline-start" />
              {isTakeover ? t(UI_TEXT.takenOverBtn) : t(UI_TEXT.takeOverLabel)}
            </Button>
          )}

          {canKillSwitch && !killSwitchActive && !agentBusy && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => triggerKillSwitch()}
            >
              <ShieldAlertIcon data-icon="inline-start" />
              {t(UI_TEXT.killSwitch)}
            </Button>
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
              : [{ label: "S0", val: 100 }]
          }
          badge={{
            label: blockedCount === 0 ? t(UI_TEXT.statPassedLabel) : t(UI_TEXT.statBlockedLabel),
            tone: blockedCount === 0 ? "healthy" : "critical",
          }}
        />
        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.statTrajectoryTokensLabel)}
          value={String(steps.length)}
          footnote={totalTokens > 0 ? `${totalTokens} ${t(UI_TEXT.statTokensLabel)}` : `${meanLatencyMs}ms`}
          color="oklch(0.62 0.19 255)"
          data={
            steps.length > 0
              ? steps.slice(-12).map((s) => ({
                  label: `S${s.step}`,
                  val: s.tokens > 0 ? s.tokens : s.step,
                }))
              : [{ label: "S0", val: 1 }]
          }
          badge={{ label: totalTokens > 0 ? `${totalTokens}` : `${meanLatencyMs}ms`, tone: "neutral" }}
        />
        <SparklineMiniLineCard
          label={t(UI_TEXT.kpiBudgetLeft)}
          value={`${avgBudgetPct}%`}
          caption={`${services.length} ${t(UI_TEXT.servicesCountLabel)}`}
          strokeColor={
            avgBudgetPct >= 50
              ? "oklch(0.646 0.222 142.495)"
              : "oklch(0.62 0.22 25)"
          }
          data={budgetSeries}
          badge={{
            label: `${activeIncidentsCount} ${t(UI_TEXT.kpiActiveIncidents)}`,
            tone: activeIncidentsCount > 0 ? "critical" : "healthy",
          }}
        />
        <SparklineLollipopCard
          label={t(UI_TEXT.guardrailsTitle)}
          value={`${healthyLayers}/5`}
          calloutLeft={autonomy}
          calloutRight={`${reasoningAdapter} / ${telemetryAdapter}`}
          color={blockedCount > 0 ? "oklch(0.62 0.22 25)" : "oklch(0.646 0.222 142.495)"}
          points={guardrailLayers.map((l) => (l.blocked > 0 ? 0 : Math.max(1, l.passed)))}
          badge={{
            label: reasoningAdapter,
            tone: reasoningAdapter === "fault" ? "critical" : "neutral",
          }}
        />
      </div>

      <div className={canRunAgent ? "grid gap-4 lg:grid-cols-3" : "grid gap-4"}>
        {canRunAgent && (
          <>
            {/* Autonomy Selector */}
            <TourTarget tourId="agent-autonomy">
              <Card className="h-full">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{t(UI_TEXT.autonomyTitle)}</CardTitle>
                    <Badge variant="outline">{t(AUTONOMY_LABELS[autonomy].short)}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2.5 pt-1">
                    <Slider
                      value={[Math.max(0, LEVELS.indexOf(autonomy))]}
                      min={0}
                      max={LEVELS.length - 1}
                      step={1}
                      disabled={degradedMode || agentBusy}
                      aria-label={t(UI_TEXT.autonomyTitle)}
                      onValueChange={(val) => {
                        const idx = Array.isArray(val) ? val[0] : val
                        const next = LEVELS[idx]
                        if (next && next !== autonomy) setAutonomy(next)
                      }}
                    />
                    <div className="flex items-center justify-between text-xs font-mono">
                      {LEVELS.map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          disabled={degradedMode || agentBusy}
                          onClick={() => setAutonomy(lvl)}
                          className={
                            lvl === autonomy
                              ? "font-semibold text-primary"
                              : "text-muted-foreground hover:text-foreground"
                          }
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col">
                    {AUTONOMY_LABELS[autonomy].features.map((feat, idx) => (
                      <div key={feat.label.en}>
                        {idx > 0 && <Separator />}
                        <div className="flex items-center gap-2.5 py-2 text-sm">
                          {feat.enabled ? (
                            <CheckCircle2Icon className="size-4 shrink-0 fill-emerald-500 text-background" />
                          ) : (
                            <XCircleIcon className="size-4 shrink-0 fill-muted-foreground/40 text-background" />
                          )}
                          <span className={feat.enabled ? "font-medium" : "text-muted-foreground"}>
                            {t(feat.label)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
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
                  <FieldGroup className="flex flex-col gap-4">
                    <Field>
                      <FieldLabel>{t(UI_TEXT.reasoningLabel)}</FieldLabel>
                      <ToggleGroup
                        value={[reasoningAdapter]}
                        disabled={degradedMode || agentBusy}
                        className="grid w-full grid-cols-3 gap-1 rounded-full bg-muted/50 p-1"
                        onValueChange={(vals) => {
                          const next = vals[0] as ReasoningAdapter | undefined
                          if (next) setAdapters({ reasoningAdapter: next })
                        }}
                      >
                        {(
                          [
                            { id: "llm", label: UI_TEXT.adapterLlm },
                            { id: "rules", label: UI_TEXT.adapterRules },
                            { id: "fault", label: UI_TEXT.adapterFault },
                          ] as const
                        ).map((item) => (
                          <ToggleGroupItem
                            key={item.id}
                            value={item.id}
                            className={
                              reasoningAdapter === item.id
                                ? item.id === "fault"
                                  ? "w-full rounded-full! bg-destructive! text-destructive-foreground! hover:bg-destructive/90!"
                                  : "w-full rounded-full! bg-primary! text-primary-foreground! hover:bg-primary/90!"
                                : "w-full rounded-full! text-muted-foreground hover:text-foreground"
                            }
                          >
                            {t(item.label)}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </Field>
                    <Field>
                      <div className="flex items-center justify-between gap-3 py-1">
                        <FieldLabel htmlFor="adp-tel-switch">
                          {telemetryAdapter === "live"
                            ? t(UI_TEXT.adapterLiveOtel)
                            : t(UI_TEXT.adapterFixture)}
                        </FieldLabel>
                        <Switch
                          id="adp-tel-switch"
                          checked={telemetryAdapter === "live"}
                          disabled={degradedMode || agentBusy}
                          onCheckedChange={(checked) =>
                            setAdapters({ telemetryAdapter: checked ? "live" : "fixture" })
                          }
                        />
                      </div>
                    </Field>
                  </FieldGroup>
                </CardContent>
              </Card>
            </TourTarget>
          </>
        )}

        {/* 5 External Guardrail Layers (R16) */}
        <Card className="h-full">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">{t(UI_TEXT.guardrailsTitle)}</CardTitle>
              <Badge
                variant={healthyLayers === 5 ? "secondary" : "destructive"}
                className={healthyLayers === 5 ? STAT_TONE.healthy : undefined}
              >
                {healthyLayers}/5
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col">
            {guardrailLayers.map((layer, idx) => {
              const isBlocked = layer.blocked > 0
              return (
                <div key={layer.key}>
                  {idx > 0 && <Separator />}
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isBlocked ? (
                        <XCircleIcon className="size-4 shrink-0 fill-rose-500 text-background" />
                      ) : (
                        <CheckCircle2Icon className="size-4 shrink-0 fill-emerald-500 text-background" />
                      )}
                      <span className="truncate text-sm font-medium">{t(layer.label)}</span>
                    </div>
                    {(layer.passed > 0 || layer.blocked > 0) && (
                      <Badge
                        variant={isBlocked ? "destructive" : "secondary"}
                        className={!isBlocked ? STAT_TONE.healthy : undefined}
                      >
                        {isBlocked
                          ? `${layer.blocked} ${t(UI_TEXT.statBlockedLabel)}`
                          : `${layer.passed} ${t(UI_TEXT.statPassedLabel)}`}
                      </Badge>
                    )}
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      {/* Section 7 AI Investigation & Code Fix Workspace + Human Review Gate */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <AgentAiWorkspace />
        </div>
        <div className="min-w-0">
          <HumanReviewPanel />
        </div>
      </div>

      {/* Interactive Step-by-Step Trajectory Viewer */}
      <TourTarget tourId="agent-trajectory">
        <TrajectoryViewer
          key={activeScenario.id}
          steps={activeScenario.trajectory}
          incidentId={activeScenario.id}
          backendConnected={backendConnected}
        />
      </TourTarget>
    </div>
  )
}
