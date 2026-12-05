import { useMemo } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import {
  SparklineCapsuleBarsCard,
  SparklineDottedAreaCard,
  SparklineMiniLineCard,
  SparklineThresholdCard,
} from "@/components/ops/SparklineStats"

export function KpiSparklineGrid() {
  const { t } = useLanguage()
  const { activeScenario, computedSli, scenarios, liveSamples, exclusions } = useOps()

  const activeCount = useMemo(
    () => scenarios.filter((s) => s.status !== "RESOLVED").length,
    [scenarios]
  )
  const resolvedCount = scenarios.length - activeCount

  const { sliSeries, budgetSeries, burnSeries, incidentSeries } = useMemo(() => {
    if (liveSamples.length >= 2) {
      return {
        sliSeries: liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.sli })),
        budgetSeries: liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.budget })),
        burnSeries: liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.burnRate })),
        incidentSeries: liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.activeCount })),
      }
    }
    if (activeScenario.id === "NONE") {
      return {
        sliSeries: [],
        budgetSeries: [],
        burnSeries: [],
        incidentSeries: [],
      }
    }
    return {
      sliSeries: [
        { label: "T-1", val: computedSli.sliSuccessPct },
        { label: "Now", val: computedSli.sliSuccessPct },
      ],
      budgetSeries: [
        { label: "T-1", val: activeScenario.budgetRemainingPct },
        { label: "Now", val: activeScenario.budgetRemainingPct },
      ],
      burnSeries: [
        { label: "T-1", val: computedSli.burnRate },
        { label: "Now", val: computedSli.burnRate },
      ],
      incidentSeries: [
        { label: t(UI_TEXT.kpiActiveIncidents), val: activeCount },
        { label: t(UI_TEXT.statResolvedLabel), val: resolvedCount },
      ],
    }
  }, [
    liveSamples,
    activeScenario.id,
    computedSli.sliSuccessPct,
    computedSli.burnRate,
    activeScenario.budgetRemainingPct,
    activeCount,
    resolvedCount,
    t,
  ])

  const sliHealthy = computedSli.userVisibleErrorRatePct <= 1
  const burnHealthy = !computedSli.isBurningAboveTarget
  const budgetHealthy = activeScenario.budgetRemainingPct >= 50 && burnHealthy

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

      <SparklineDottedAreaCard
        id="overview-budget"
        label={t(UI_TEXT.kpiBudgetLeft)}
        value={`${activeScenario.budgetRemainingPct}%`}
        footnote={`${t(UI_TEXT.statConsumedLabel)}: ${activeScenario.budgetConsumedPct}%`}
        data={budgetSeries}
        color={budgetHealthy ? "oklch(0.62 0.19 255)" : "oklch(0.75 0.16 70)"}
        badge={{
          label: `-${activeScenario.budgetConsumedPct}%`,
          tone: budgetHealthy ? "healthy" : "warning",
          pulse: budgetHealthy,
        }}
      />

      <SparklineThresholdCard
        id="overview-burn"
        label={t(UI_TEXT.kpiBurnRate)}
        value={`${computedSli.burnRate}×`}
        footnote={`${t(UI_TEXT.statTargetLabel)}: ≤14.4×`}
        threshold={14.4}
        data={burnSeries}
        color={burnHealthy ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
        badge={{
          label: activeScenario.service,
          tone: burnHealthy ? "healthy" : "critical",
          pulse: burnHealthy,
        }}
      />

      <SparklineCapsuleBarsCard
        label={t(UI_TEXT.kpiActiveIncidents)}
        value={String(activeCount)}
        footnote={`${t(UI_TEXT.statResolvedLabel)}: ${resolvedCount}`}
        data={incidentSeries}
        color={activeCount === 0 ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 300)"}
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
