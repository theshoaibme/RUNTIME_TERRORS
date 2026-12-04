import { Area, AreaChart } from "recharts"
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
  const { activeScenario, computedSli, scenarios } = useOps()

  const activeCount = scenarios.filter((s) => s.status !== "RESOLVED").length
  const sliSeries = [
    { val: 99.9 },
    { val: 99.8 },
    { val: 96.4 },
    { val: computedSli.sliSuccessPct },
  ]
  const budgetSeries = [
    { val: 65 },
    { val: 58 },
    { val: 50 },
    { val: activeScenario.budgetRemainingPct },
  ]
  const burnSeries = [
    { val: 1.0 },
    { val: 4.2 },
    { val: 9.8 },
    { val: computedSli.burnRate },
  ]
  const incidentSeries = [
    { val: 1 },
    { val: 2 },
    { val: 3 },
    { val: activeCount },
  ]

  const kpis = [
    {
      id: "sli",
      label: t(UI_TEXT.kpiEdgeSli),
      value: `${computedSli.sliSuccessPct}%`,
      badge: `${computedSli.userVisibleErrorRatePct}%`,
      destructive: computedSli.userVisibleErrorRatePct > 1,
      data: sliSeries,
    },
    {
      id: "budget",
      label: t(UI_TEXT.kpiBudgetLeft),
      value: `${activeScenario.budgetRemainingPct}%`,
      badge: `-${activeScenario.budgetConsumedPct}%`,
      destructive: activeScenario.budgetRemainingPct < 50,
      data: budgetSeries,
    },
    {
      id: "burn",
      label: t(UI_TEXT.kpiBurnRate),
      value: `${computedSli.burnRate}×`,
      badge: `${computedSli.burnRate}× / ${(computedSli.burnRate * 1.1).toFixed(1)}×`,
      destructive: computedSli.isBurningAboveTarget,
      data: burnSeries,
    },
    {
      id: "incidents",
      label: t(UI_TEXT.kpiActiveIncidents),
      value: String(activeCount),
      badge: activeScenario.severity,
      destructive: activeScenario.severity === "SEV-1",
      data: incidentSeries,
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {kpis.map((item) => (
        <Card key={item.id}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription>{item.label}</CardDescription>
              <Badge variant={item.destructive ? "destructive" : "secondary"}>
                {item.badge}
              </Badge>
            </div>
            <CardTitle className="text-2xl tabular-nums">{item.value}</CardTitle>
          </CardHeader>
          <CardContent>
            <ChartContainer config={sparkConfig} className="h-12 w-full">
              <AreaChart data={item.data}>
                <Area
                  type="monotone"
                  dataKey="val"
                  stroke="var(--color-val)"
                  fill="var(--color-val)"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
