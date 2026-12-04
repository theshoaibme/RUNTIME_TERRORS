import { motion } from "motion/react"
import { useShouldReduceMotion } from "@animate-ui/react/utils/motion"
import { Area, AreaChart, YAxis } from "recharts"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"

const sparkConfig = {
  val: {
    color: "var(--chart-1)",
  },
} satisfies ChartConfig

export function KpiSparklineGrid() {
  const { t } = useLanguage()
  const { activeScenario, computedSli, scenarios, liveSamples } = useOps()
  const reduceMotion = useShouldReduceMotion()

  const activeCount = scenarios.filter((s) => s.status !== "RESOLVED").length

  const sliSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s) => ({ val: s.sli }))
      : [
          { val: Number(Math.min(100, computedSli.sliSuccessPct + 2.4).toFixed(2)) },
          { val: Number(Math.min(100, computedSli.sliSuccessPct + 1.1).toFixed(2)) },
          { val: computedSli.sliSuccessPct },
        ]

  const budgetSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s) => ({ val: s.budget }))
      : [
          { val: Number(Math.min(100, activeScenario.budgetRemainingPct + 8).toFixed(1)) },
          { val: Number(Math.min(100, activeScenario.budgetRemainingPct + 3).toFixed(1)) },
          { val: activeScenario.budgetRemainingPct },
        ]

  const burnSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s) => ({ val: s.burnRate }))
      : [
          { val: Number(Math.max(0.1, computedSli.burnRate * 0.4).toFixed(1)) },
          { val: Number(Math.max(0.1, computedSli.burnRate * 0.75).toFixed(1)) },
          { val: computedSli.burnRate },
        ]

  const incidentSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s) => ({ val: s.activeCount }))
      : [{ val: Math.max(0, activeCount - 1) }, { val: activeCount }, { val: activeCount }]

  const kpis = [
    {
      id: "sli",
      label: t(UI_TEXT.kpiEdgeSli),
      value: `${computedSli.sliSuccessPct}%`,
      badge: `${computedSli.userVisibleErrorRatePct}%`,
      isHealthy: computedSli.userVisibleErrorRatePct <= 1,
      badgeVariant: (computedSli.userVisibleErrorRatePct > 1 ? "destructive" : "secondary") as
        | "destructive"
        | "secondary",
      badgeClass: computedSli.userVisibleErrorRatePct > 1 ? undefined : STAT_TONE.healthy,
      color: "oklch(0.646 0.222 142.495)",
      data: sliSeries,
    },
    {
      id: "budget",
      label: t(UI_TEXT.kpiBudgetLeft),
      value: `${activeScenario.budgetRemainingPct}%`,
      badge: `-${activeScenario.budgetConsumedPct}%`,
      isHealthy: activeScenario.budgetRemainingPct >= 50,
      badgeVariant: "secondary" as const,
      badgeClass:
        activeScenario.budgetRemainingPct < 50 ? STAT_TONE.warning : STAT_TONE.healthy,
      color: "oklch(0.546 0.245 262.881)",
      data: budgetSeries,
    },
    {
      id: "burn",
      label: t(UI_TEXT.kpiBurnRate),
      value: `${computedSli.burnRate}×`,
      badge: `${computedSli.burnRate}× / ${(computedSli.burnRate * 1.1).toFixed(1)}×`,
      isHealthy: !computedSli.isBurningAboveTarget,
      badgeVariant: (computedSli.isBurningAboveTarget ? "destructive" : "secondary") as
        | "destructive"
        | "secondary",
      badgeClass: computedSli.isBurningAboveTarget ? undefined : STAT_TONE.healthy,
      color: computedSli.isBurningAboveTarget
        ? "oklch(0.577 0.245 27.325)"
        : "oklch(0.646 0.222 142.495)",
      data: burnSeries,
    },
    {
      id: "incidents",
      label: t(UI_TEXT.kpiActiveIncidents),
      value: String(activeCount),
      badge: activeScenario.severity,
      isHealthy: activeCount === 0,
      badgeVariant: (activeScenario.severity === "SEV-1" ? "destructive" : "secondary") as
        | "destructive"
        | "secondary",
      badgeClass: activeCount === 0 ? STAT_TONE.healthy : activeScenario.severity === "SEV-1" ? undefined : STAT_TONE.warning,
      color: "oklch(0.558 0.288 302.321)",
      data: incidentSeries,
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {kpis.map((item) => (
        <div key={item.id} className="min-w-0">
          <Card size="sm" className="h-full">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="truncate">{item.label}</CardDescription>
              <Badge variant={item.badgeVariant} className={`shrink-0 gap-1.5 ${item.badgeClass ?? ""}`}>
                {item.isHealthy && (
                  <span className="relative flex size-2 items-center justify-center" aria-hidden="true">
                    {!reduceMotion && (
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                    )}
                    <motion.span
                      className="relative inline-flex size-1.5 rounded-full bg-emerald-500"
                      animate={
                        reduceMotion
                          ? undefined
                          : { scale: [1, 1.35, 1, 1.2, 1], opacity: [0.85, 1, 0.85, 1, 0.85] }
                      }
                      transition={
                        reduceMotion
                          ? undefined
                          : { duration: 0.9, repeat: Infinity, repeatDelay: 1.1, ease: "easeInOut" }
                      }
                    />
                  </span>
                )}
                {item.badge}
              </Badge>
            </div>
            <CardTitle className="text-2xl tabular-nums">
              {item.isHealthy && !reduceMotion ? (
                <motion.span
                  className="inline-block origin-left"
                  animate={{ opacity: [1, 0.78, 1, 0.88, 1] }}
                  transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 1.1, ease: "easeInOut" }}
                >
                  {item.value}
                </motion.span>
              ) : (
                item.value
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={sparkConfig} className="h-14 w-full">
              <AreaChart data={item.data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                <YAxis hide domain={["dataMin - 1", "dataMax + 1"]} />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="val"
                  stroke={item.color}
                  fill={item.color}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
        </div>
      ))}
    </div>
  )
}
