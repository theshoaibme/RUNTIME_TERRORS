import { useMemo, useState } from "react"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"

interface DailyMetricPoint {
  date: string
  sliPct: number
  budgetPct: number
  burnRate: number
}

export function DailyMultiLineOverviewCard() {
  const { lang, t } = useLanguage()
  const { scenarios, computedSli, activeScenario, exclusions } = useOps()
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(14)

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      sliPct: {
        label: t(UI_TEXT.dailySliLineLabel),
        color: "oklch(0.646 0.222 142.495)",
      },
      budgetPct: {
        label: t(UI_TEXT.dailyBudgetLineLabel),
        color: "oklch(0.62 0.19 255)",
      },
      burnRate: {
        label: t(UI_TEXT.dailyBurnLineLabel),
        color: "oklch(0.62 0.22 25)",
      },
    }),
    [t]
  )

  const dailyData = useMemo<DailyMetricPoint[]>(() => {
    const now = new Date()
    const locale = lang === "bn" ? "bn-BD" : "en-US"
    const byDay = new Map<string, { sliSum: number; budgetSum: number; burnSum: number; count: number }>()

    for (const sc of scenarios) {
      const rawTs = sc.history[0]?.timestamp
      const ts = rawTs ? Date.parse(rawTs) : now.getTime()
      const dayKey = new Date(Number.isFinite(ts) ? ts : now.getTime()).toISOString().slice(0, 10)
      const prev = byDay.get(dayKey) ?? { sliSum: 0, budgetSum: 0, burnSum: 0, count: 0 }
      const scSli = sc.backendSli?.sliSuccessPct ?? computedSli.sliSuccessPct
      const scBurn = sc.backendSli?.burnRate ?? computedSli.burnRate
      byDay.set(dayKey, {
        sliSum: prev.sliSum + scSli,
        budgetSum: prev.budgetSum + sc.budgetRemainingPct,
        burnSum: prev.burnSum + scBurn,
        count: prev.count + 1,
      })
    }

    const points: DailyMetricPoint[] = []
    for (let offset = windowDays - 1; offset >= 0; offset--) {
      const d = new Date(now)
      d.setUTCDate(now.getUTCDate() - offset)
      const dayKey = d.toISOString().slice(0, 10)
      const label = d.toLocaleDateString(locale, { month: "short", day: "numeric", timeZone: "Asia/Dhaka" })
      const agg = byDay.get(dayKey)

      if (offset === 0) {
        points.push({
          date: label,
          sliPct: Number(computedSli.sliSuccessPct.toFixed(2)),
          budgetPct: Number(activeScenario.budgetRemainingPct.toFixed(2)),
          burnRate: Number(computedSli.burnRate.toFixed(2)),
        })
      } else if (agg && agg.count > 0) {
        points.push({
          date: label,
          sliPct: Number((agg.sliSum / agg.count).toFixed(2)),
          budgetPct: Number((agg.budgetSum / agg.count).toFixed(2)),
          burnRate: Number((agg.burnSum / agg.count).toFixed(2)),
        })
      } else {
        points.push({
          date: label,
          sliPct: 100,
          budgetPct: 100,
          burnRate: 0,
        })
      }
    }
    return points
  }, [scenarios, computedSli, activeScenario.budgetRemainingPct, windowDays, lang])

  return (
    <Card className="w-full min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CardTitle className="text-base">{t(UI_TEXT.dailyTrendTitle)}</CardTitle>
          <Badge variant="outline" className="tabular-nums">
            {exclusions.sloObjective}%
          </Badge>
        </div>
        <div className="flex items-center gap-1.5">
          {([7, 14, 30] as const).map((days) => (
            <Button
              key={days}
              type="button"
              size="xs"
              variant={windowDays === days ? "secondary" : "ghost"}
              onClick={() => setWindowDays(days)}
            >
              {days}D
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="h-64 w-full">
          <LineChart data={dailyData} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--muted)" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={24}
              className="text-xs"
            />
            <YAxis
              yAxisId="pct"
              domain={[0, 100]}
              tickLine={false}
              axisLine={false}
              width={36}
              tickFormatter={(v: number) => `${v}%`}
              className="text-xs"
            />
            <YAxis
              yAxisId="burn"
              orientation="right"
              domain={[0, "auto"]}
              tickLine={false}
              axisLine={false}
              width={40}
              tickFormatter={(v: number) => `${v}×`}
              className="text-xs"
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Line
              yAxisId="pct"
              type="monotone"
              dataKey="sliPct"
              stroke="var(--color-sliPct)"
              strokeWidth={2.25}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={true}
              animationDuration={800}
              animationEasing="ease-out"
            />
            <Line
              yAxisId="pct"
              type="monotone"
              dataKey="budgetPct"
              stroke="var(--color-budgetPct)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={true}
              animationDuration={950}
              animationEasing="ease-out"
            />
            <Line
              yAxisId="burn"
              type="monotone"
              dataKey="burnRate"
              stroke="var(--color-burnRate)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={true}
              animationDuration={1100}
              animationEasing="ease-out"
            />
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
