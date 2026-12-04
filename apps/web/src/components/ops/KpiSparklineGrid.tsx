import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { STAT_TONE } from "@/lib/status-styles"
import {
  StatProgressCard,
  StatSparklineCard,
  StatSplitCard,
} from "@/components/ops/StatCards"

export function KpiSparklineGrid() {
  const { t } = useLanguage()
  const { activeScenario, computedSli, scenarios, liveSamples, exclusions } = useOps()

  const activeCount = scenarios.filter((s) => s.status !== "RESOLVED").length
  const resolvedCount = scenarios.length - activeCount

  const sliSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s) => ({ val: s.sli }))
      : [
          { val: Number(Math.min(100, computedSli.sliSuccessPct + 2.4).toFixed(2)) },
          { val: Number(Math.min(100, computedSli.sliSuccessPct + 1.1).toFixed(2)) },
          { val: computedSli.sliSuccessPct },
        ]

  const burnSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s) => ({ val: s.burnRate }))
      : [
          { val: Number(Math.max(0.1, computedSli.burnRate * 0.4).toFixed(1)) },
          { val: Number(Math.max(0.1, computedSli.burnRate * 0.75).toFixed(1)) },
          { val: computedSli.burnRate },
        ]

  const sliHealthy = computedSli.userVisibleErrorRatePct <= 1
  const budgetHealthy = activeScenario.budgetRemainingPct >= 50
  const burnHealthy = !computedSli.isBurningAboveTarget

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatSparklineCard
        id="dashboard-sli"
        label={t(UI_TEXT.kpiEdgeSli)}
        value={`${computedSli.sliSuccessPct}%`}
        color={sliHealthy ? "oklch(0.646 0.222 142.495)" : "oklch(0.577 0.245 27.325)"}
        data={sliSeries}
        badge={{
          label: `${computedSli.userVisibleErrorRatePct}%`,
          variant: sliHealthy ? "secondary" : "destructive",
          className: sliHealthy ? STAT_TONE.healthy : undefined,
          pulse: sliHealthy,
        }}
      />

      <StatProgressCard
        label={t(UI_TEXT.kpiBudgetLeft)}
        value={`${activeScenario.budgetRemainingPct}%`}
        percent={activeScenario.budgetRemainingPct}
        captionLeft={`${t(UI_TEXT.statConsumedLabel)}: ${activeScenario.budgetConsumedPct}%`}
        captionRight={`${t(UI_TEXT.statTargetLabel)}: ${exclusions.sloObjective}%`}
        badge={{
          label: `-${activeScenario.budgetConsumedPct}%`,
          variant: "secondary",
          className: budgetHealthy ? STAT_TONE.healthy : STAT_TONE.warning,
          pulse: budgetHealthy,
        }}
      />

      <StatSparklineCard
        id="dashboard-burn"
        label={t(UI_TEXT.kpiBurnRate)}
        value={`${computedSli.burnRate}×`}
        color={burnHealthy ? "oklch(0.646 0.222 142.495)" : "oklch(0.577 0.245 27.325)"}
        data={burnSeries}
        badge={{
          label: `${computedSli.burnRate}× / ${(computedSli.burnRate * 1.1).toFixed(1)}×`,
          variant: burnHealthy ? "secondary" : "destructive",
          className: burnHealthy ? STAT_TONE.healthy : undefined,
          pulse: burnHealthy,
        }}
      />

      <StatSplitCard
        label={t(UI_TEXT.kpiActiveIncidents)}
        value={String(activeCount)}
        badge={{
          label: activeScenario.severity,
          variant: activeScenario.severity === "SEV-1" ? "destructive" : "secondary",
          className:
            activeCount === 0
              ? STAT_TONE.healthy
              : activeScenario.severity === "SEV-1"
                ? undefined
                : STAT_TONE.warning,
          pulse: activeCount === 0,
        }}
        items={[
          { label: t(UI_TEXT.statOpenLabel), value: String(activeCount) },
          { label: t(UI_TEXT.statResolvedLabel), value: String(resolvedCount) },
          { label: t(UI_TEXT.tableService), value: activeScenario.service },
          { label: t(UI_TEXT.statRoutesLabel), value: String(activeScenario.affectedRoutes.length) },
        ]}
      />
    </div>
  )
}
