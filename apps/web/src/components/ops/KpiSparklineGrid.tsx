import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { SparklineMiniLineCard } from "@/components/ops/SparklineStats"

export function KpiSparklineGrid() {
  const { t } = useLanguage()
  const { activeScenario, computedSli, scenarios, liveSamples, exclusions } = useOps()

  const activeCount = scenarios.filter((s) => s.status !== "RESOLVED").length
  const resolvedCount = scenarios.length - activeCount

  const sliSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.sli }))
      : [
          { label: "T-3", val: Number(Math.min(100, computedSli.sliSuccessPct + 2.4).toFixed(2)) },
          { label: "T-2", val: Number(Math.min(100, computedSli.sliSuccessPct + 1.1).toFixed(2)) },
          { label: "T-1", val: computedSli.sliSuccessPct },
        ]

  const budgetSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.budget }))
      : [
          { label: "T-3", val: Number(Math.min(100, activeScenario.budgetRemainingPct + 8).toFixed(1)) },
          { label: "T-2", val: Number(Math.min(100, activeScenario.budgetRemainingPct + 3).toFixed(1)) },
          { label: "T-1", val: activeScenario.budgetRemainingPct },
        ]

  const burnSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.burnRate }))
      : [
          { label: "T-3", val: Number(Math.max(0.1, computedSli.burnRate * 0.4).toFixed(1)) },
          { label: "T-2", val: Number(Math.max(0.1, computedSli.burnRate * 0.75).toFixed(1)) },
          { label: "T-1", val: computedSli.burnRate },
        ]

  const incidentSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.activeCount }))
      : [
          { label: "T-3", val: Math.max(0, activeCount - 1) },
          { label: "T-2", val: activeCount },
          { label: "T-1", val: activeCount },
        ]

  const sliHealthy = computedSli.userVisibleErrorRatePct <= 1
  const budgetHealthy = activeScenario.budgetRemainingPct >= 50
  const burnHealthy = !computedSli.isBurningAboveTarget

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <SparklineMiniLineCard
        label={t(UI_TEXT.kpiEdgeSli)}
        value={`${computedSli.sliSuccessPct}%`}
        caption={`${t(UI_TEXT.statTargetLabel)}: ${exclusions.sloObjective}%`}
        data={sliSeries}
        strokeColor={sliHealthy ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
        badge={{
          label: `${computedSli.userVisibleErrorRatePct}%`,
          tone: sliHealthy ? "healthy" : "critical",
          pulse: sliHealthy,
        }}
      />

      <SparklineMiniLineCard
        label={t(UI_TEXT.kpiBudgetLeft)}
        value={`${activeScenario.budgetRemainingPct}%`}
        caption={`${t(UI_TEXT.statConsumedLabel)}: ${activeScenario.budgetConsumedPct}%`}
        data={budgetSeries}
        strokeColor={budgetHealthy ? "oklch(0.62 0.19 255)" : "oklch(0.75 0.16 70)"}
        badge={{
          label: `-${activeScenario.budgetConsumedPct}%`,
          tone: budgetHealthy ? "healthy" : "warning",
          pulse: budgetHealthy,
        }}
      />

      <SparklineMiniLineCard
        label={t(UI_TEXT.kpiBurnRate)}
        value={`${computedSli.burnRate}×`}
        caption={`${activeScenario.service}`}
        data={burnSeries}
        strokeColor={burnHealthy ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
        badge={{
          label: `${computedSli.burnRate}× / ${(computedSli.burnRate * 1.1).toFixed(1)}×`,
          tone: burnHealthy ? "healthy" : "critical",
          pulse: burnHealthy,
        }}
      />

      <SparklineMiniLineCard
        label={t(UI_TEXT.kpiActiveIncidents)}
        value={String(activeCount)}
        caption={`${t(UI_TEXT.statResolvedLabel)}: ${resolvedCount}`}
        data={incidentSeries}
        strokeColor={activeCount === 0 ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 300)"}
        badge={{
          label: activeScenario.severity,
          tone:
            activeCount === 0
              ? "healthy"
              : activeScenario.severity === "SEV-1"
                ? "critical"
                : "warning",
          pulse: activeCount === 0,
        }}
      />
    </div>
  )
}
