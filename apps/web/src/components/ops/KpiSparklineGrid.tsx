import { motion } from "motion/react"
import {
  transition as motionTransition,
  useShouldReduceMotion,
  useTempoTransition,
} from "@animate-ui/react/utils/motion"
import { Area, AreaChart, YAxis } from "recharts"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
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
  const baseTransition = useTempoTransition(motionTransition.menu)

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
      badgeVariant: (computedSli.userVisibleErrorRatePct > 1 ? "destructive" : "default") as
        | "destructive"
        | "default",
      color: "var(--chart-1)",
      data: sliSeries,
    },
    {
      id: "budget",
      label: t(UI_TEXT.kpiBudgetLeft),
      value: `${activeScenario.budgetRemainingPct}%`,
      badge: `-${activeScenario.budgetConsumedPct}%`,
      badgeVariant: (activeScenario.budgetRemainingPct < 50 ? "secondary" : "default") as
        | "secondary"
        | "default",
      color: "var(--chart-2)",
      data: budgetSeries,
    },
    {
      id: "burn",
      label: t(UI_TEXT.kpiBurnRate),
      value: `${computedSli.burnRate}×`,
      badge: `${computedSli.burnRate}× / ${(computedSli.burnRate * 1.1).toFixed(1)}×`,
      badgeVariant: (computedSli.isBurningAboveTarget ? "destructive" : "default") as
        | "destructive"
        | "default",
      color: "var(--chart-3)",
      data: burnSeries,
    },
    {
      id: "incidents",
      label: t(UI_TEXT.kpiActiveIncidents),
      value: String(activeCount),
      badge: activeScenario.severity,
      badgeVariant: (activeScenario.severity === "SEV-1" ? "destructive" : "secondary") as
        | "destructive"
        | "secondary",
      color: "var(--chart-4)",
      data: incidentSeries,
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {kpis.map((item, idx) => (
        <motion.div
          key={item.id}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...baseTransition, delay: reduceMotion ? 0 : idx * 0.04 }}
          className="min-w-0"
        >
          <Card className="min-w-0">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription className="truncate">{item.label}</CardDescription>
              <Badge variant={item.badgeVariant} className="shrink-0">
                {item.badge}
              </Badge>
            </div>
            <CardTitle className="text-2xl tabular-nums">{item.value}</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={sparkConfig} className="h-12 w-full">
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
        </motion.div>
      ))}
    </div>
  )
}
