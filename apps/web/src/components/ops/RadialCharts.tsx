import { useState } from "react"
import { PolarAngleAxis, RadialBar, RadialBarChart } from "recharts"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { STAT_TONE } from "@/lib/status-styles"
import type { ServiceBudget } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const RING_COLORS = [
  "oklch(0.62 0.21 275)",
  "oklch(0.66 0.17 195)",
  "oklch(0.65 0.19 155)",
  "oklch(0.73 0.17 70)",
]

const radialChartConfig = {
  sli: {
    label: "SLI",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig

interface RadialServiceRingsCardProps {
  services: ServiceBudget[]
}

export function RadialServiceRingsCard({ services }: RadialServiceRingsCardProps) {
  const { t } = useLanguage()
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const topServices = services.slice(0, 4)
  const activeService =
    topServices.find((s) => s.id === hoveredId) ?? topServices[0] ?? null

  const chartData = topServices.map((svc, idx) => {
    const color = RING_COLORS[idx % RING_COLORS.length]
    const dimmed = hoveredId !== null && hoveredId !== svc.id
    return {
      id: svc.id,
      name: svc.name,
      value: Math.max(0, Math.min(100, svc.currentSli)),
      fill: color,
      opacity: dimmed ? 0.25 : 1,
    }
  })

  const avgSli =
    topServices.length > 0
      ? (topServices.reduce((sum, s) => sum + s.currentSli, 0) / topServices.length).toFixed(2)
      : "100.00"

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">{t(UI_TEXT.radialServiceRingsTitle)}</CardTitle>
          <Badge variant="outline" className="tabular-nums">
            {topServices.length}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="relative flex items-center justify-center lg:col-span-5">
          <ChartContainer config={radialChartConfig} className="h-64 w-full max-w-[280px]">
            <RadialBarChart
              data={chartData}
              innerRadius={52}
              outerRadius={114}
              startAngle={225}
              endAngle={-45}
              barSize={11}
            >
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} angleAxisId={0} />
              <RadialBar
                dataKey="value"
                cornerRadius={8}
                background={{ fill: "var(--muted)" }}
                isAnimationActive
                animationDuration={500}
                onMouseEnter={(entry) => {
                  const id = (entry as { id?: string } | undefined)?.id
                  if (id) setHoveredId(id)
                }}
                onMouseLeave={() => setHoveredId(null)}
              />
            </RadialBarChart>
          </ChartContainer>

          {activeService && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="max-w-[110px] truncate text-xs text-muted-foreground">
                {activeService.name}
              </span>
              <span className="text-xl font-semibold tracking-tight tabular-nums">
                {activeService.currentSli}%
              </span>
              <span className="text-xs text-muted-foreground">
                {t(UI_TEXT.radialCenterSloLabel)}
              </span>
            </div>
          )}
        </div>

        <div className="min-w-0 lg:col-span-7">
          <Table containerClassName="max-h-56" className="w-full table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-36">{t(UI_TEXT.tableService)}</TableHead>
                <TableHead className="w-20 text-right">{t(UI_TEXT.tableSuccess)}</TableHead>
                <TableHead>{t(UI_TEXT.tableBudgetLeft)}</TableHead>
                <TableHead className="w-24 text-right">{t(UI_TEXT.tableBurn)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topServices.map((svc, idx) => {
                const color = RING_COLORS[idx % RING_COLORS.length]
                const dimmed = hoveredId !== null && hoveredId !== svc.id
                const burning = svc.burnRate >= 14
                return (
                  <TableRow
                    key={svc.id}
                    className={`transition-opacity duration-200 ${dimmed ? "opacity-40" : "opacity-100"}`}
                    onMouseEnter={() => setHoveredId(svc.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <TableCell className="truncate font-medium">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{svc.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {svc.currentSli}%
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={Math.max(0, Math.min(100, svc.budgetRemainingPct))} />
                        <span className="w-10 text-right font-mono text-xs tabular-nums">
                          {svc.budgetRemainingPct}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant={burning ? "destructive" : "secondary"}
                        className={burning ? undefined : STAT_TONE.healthy}
                      >
                        {svc.burnRate}×
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block size-2 rounded-full bg-emerald-500" aria-hidden="true" />
          {t(UI_TEXT.radialLiveUpdatedLabel)}
        </span>
        <span className="font-mono tabular-nums">
          {t(UI_TEXT.radialCenterSloLabel)}: {avgSli}%
        </span>
      </CardFooter>
    </Card>
  )
}

export interface TickGaugeItem {
  id: string
  label: string
  percent: number
  primaryValue: string
  deltaLabel: string
  tone: "healthy" | "warning" | "critical"
  latestValue: string
  limitValue: string
  alertLabel: string
}

interface SegmentedTickGaugeGridProps {
  title: string
  items: TickGaugeItem[]
}

const TONE_STROKE: Record<TickGaugeItem["tone"], string> = {
  healthy: "oklch(0.646 0.222 142.495)",
  warning: "oklch(0.75 0.16 70)",
  critical: "oklch(0.62 0.22 25)",
}

export function SegmentedTickGaugeGrid({ title, items }: SegmentedTickGaugeGridProps) {
  const { t } = useLanguage()
  const totalTicks = 48

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          <Badge variant="outline" className="tabular-nums">
            {items.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {items.map((item) => {
            const clamped = Math.max(0, Math.min(100, item.percent))
            const activeTicks = Math.round((clamped / 100) * totalTicks)
            const activeColor = TONE_STROKE[item.tone]

            return (
              <div key={item.id} className="flex min-w-0 flex-col gap-3 rounded-lg bg-muted/35 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-muted-foreground">
                    {item.label}
                  </span>
                  <Badge
                    variant={item.tone === "critical" ? "destructive" : "secondary"}
                    className={
                      item.tone === "healthy"
                        ? STAT_TONE.healthy
                        : item.tone === "warning"
                          ? STAT_TONE.warning
                          : undefined
                    }
                  >
                    {item.deltaLabel}
                  </Badge>
                </div>

                <div className="flex items-center gap-4">
                  <div className="relative size-24 shrink-0">
                    <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
                      {Array.from({ length: totalTicks }).map((_, idx) => {
                        const angle = (idx / totalTicks) * 2 * Math.PI
                        const x1 = 50 + Math.cos(angle) * 36
                        const y1 = 50 + Math.sin(angle) * 36
                        const x2 = 50 + Math.cos(angle) * 44
                        const y2 = 50 + Math.sin(angle) * 44
                        const isActive = idx < activeTicks
                        return (
                          <line
                            key={idx}
                            x1={x1.toFixed(2)}
                            y1={y1.toFixed(2)}
                            x2={x2.toFixed(2)}
                            y2={y2.toFixed(2)}
                            stroke={isActive ? activeColor : "var(--muted-foreground)"}
                            strokeOpacity={isActive ? 1 : 0.2}
                            strokeWidth={2}
                            strokeLinecap="round"
                            className="transition-opacity duration-200"
                          />
                        )
                      })}
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-sm font-semibold tabular-nums">
                        {Math.round(clamped)}%
                      </span>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-xl font-semibold tracking-tight tabular-nums">
                      {item.primaryValue}
                    </span>
                    <span className="truncate text-xs text-muted-foreground tabular-nums">
                      {t(UI_TEXT.radialGaugeLimitLabel)}: {item.limitValue}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1 pt-1 text-xs text-muted-foreground tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span>{t(UI_TEXT.radialGaugeLatestLabel)}</span>
                    <span className="font-mono text-foreground">{item.latestValue}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>{t(UI_TEXT.radialGaugeAlertsLabel)}</span>
                    <span className="font-mono text-foreground">{item.alertLabel}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

export interface ClockSegmentItem {
  id: string
  label: string
  count: number
  color: string
  colorClass: string
}

interface RadialTrafficClockCardProps {
  totalRequests: number
  userVisibleErrorPct: number
  segments: ClockSegmentItem[]
  title?: string
  centerLabel?: string
  badgeLabel?: string
}

export function RadialTrafficClockCard({
  totalRequests,
  userVisibleErrorPct,
  segments,
  title,
  centerLabel,
  badgeLabel,
}: RadialTrafficClockCardProps) {
  const { t } = useLanguage()
  const [hoveredId, setHoveredId] = useState<string | null>(null)

  const totalCount = Math.max(
    1,
    segments.reduce((sum, s) => sum + Math.max(0, s.count), 0)
  )
  const spokesCount = 24
  const radius = 104
  const circumference = 2 * Math.PI * radius

  const arcs = segments.map((seg, idx) => {
    const share = Math.max(0, seg.count) / totalCount
    const dashLen = share * circumference
    const prevOffset = segments
      .slice(0, idx)
      .reduce((acc, prev) => acc + (Math.max(0, prev.count) / totalCount) * circumference, 0)
    return {
      ...seg,
      sharePct: (share * 100).toFixed(1),
      dashArray: `${dashLen.toFixed(2)} ${circumference.toFixed(2)}`,
      dashOffset: -prevOffset,
    }
  })

  const activeSegment = arcs.find((a) => a.id === hoveredId) ?? null

  // Allocate the 24 spokes proportionally to each segment's actual share (skip 0-count segments)
  const spokeSlots: Array<(typeof arcs)[number] | null> = []
  for (const arc of arcs) {
    if (arc.count <= 0) continue
    const countSlots = Math.max(1, Math.round((arc.count / totalCount) * spokesCount))
    for (let i = 0; i < countSlots && spokeSlots.length < spokesCount; i++) {
      spokeSlots.push(arc)
    }
  }
  while (spokeSlots.length < spokesCount) {
    const fallbackArc = arcs.find((a) => a.count > 0) ?? null
    spokeSlots.push(fallbackArc)
  }

  const paceAngleRad = ((1 - Math.min(1, userVisibleErrorPct / 100)) * 360 - 90) * (Math.PI / 180)
  const paceX = 120 + Math.cos(paceAngleRad) * radius
  const paceY = 120 + Math.sin(paceAngleRad) * radius

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">{title ?? t(UI_TEXT.radialClockTitle)}</CardTitle>
          <Badge
            variant={userVisibleErrorPct > 1 ? "destructive" : "secondary"}
            className={userVisibleErrorPct <= 1 ? STAT_TONE.healthy : undefined}
          >
            {badgeLabel ?? `${t(UI_TEXT.radialClockPaceLabel)}: ${userVisibleErrorPct}%`}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="relative flex items-center justify-center lg:col-span-5">
          <svg viewBox="0 0 240 240" className="size-60" aria-hidden="true">
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="10"
            />
            {arcs.map((arc) => (
              <circle
                key={arc.id}
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth="10"
                strokeDasharray={arc.dashArray}
                strokeDashoffset={arc.dashOffset}
                strokeOpacity={hoveredId && hoveredId !== arc.id ? 0.3 : 1}
                transform="rotate(-90 120 120)"
                className="transition-all duration-300 ease-out"
              />
            ))}

            <circle
              cx={paceX.toFixed(2)}
              cy={paceY.toFixed(2)}
              r="5"
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeWidth="2.5"
              className="transition-all duration-300 ease-out"
            />

            {Array.from({ length: spokesCount }).map((_, idx) => {
              const seg = spokeSlots[idx] ?? null
              const angle = ((idx / spokesCount) * 360 - 90) * (Math.PI / 180)
              const shareBoost = seg ? Math.min(28, Number(seg.sharePct) * 0.35 + 10) : 10
              const r1 = 62
              const r2 = r1 + shareBoost
              const x1 = 120 + Math.cos(angle) * r1
              const y1 = 120 + Math.sin(angle) * r1
              const x2 = 120 + Math.cos(angle) * r2
              const y2 = 120 + Math.sin(angle) * r2
              const dimmed = hoveredId !== null && seg?.id !== hoveredId
              return (
                <line
                  key={idx}
                  x1={x1.toFixed(2)}
                  y1={y1.toFixed(2)}
                  x2={x2.toFixed(2)}
                  y2={y2.toFixed(2)}
                  stroke={seg?.color ?? "var(--primary)"}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeOpacity={dimmed ? 0.25 : 0.9}
                  className="transition-opacity duration-200"
                  style={{
                    transformOrigin: "120px 120px",
                    animation: `flower-spoke-bloom 260ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 14}ms both`,
                  }}
                  onMouseEnter={() => seg && setHoveredId(seg.id)}
                  onMouseLeave={() => setHoveredId(null)}
                />
              )
            })}
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="max-w-[100px] truncate text-xs text-muted-foreground">
              {activeSegment ? activeSegment.label : (centerLabel ?? t(UI_TEXT.radialClockTotalLabel))}
            </span>
            <span className="text-xl font-semibold tracking-tight tabular-nums">
              {activeSegment
                ? activeSegment.count.toLocaleString()
                : totalRequests.toLocaleString()}
            </span>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {activeSegment ? `${activeSegment.sharePct}%` : `${userVisibleErrorPct}%`}
            </span>
          </div>
        </div>

        <ScrollArea className="h-56 w-full pr-3 lg:col-span-7">
          <div className="flex flex-col gap-2">
          {arcs.map((arc) => {
            const dimmed = hoveredId !== null && hoveredId !== arc.id
            return (
              <div
                key={arc.id}
                className={`flex items-center justify-between gap-3 rounded-lg bg-muted/35 px-3 py-2 transition-opacity duration-200 ${
                  dimmed ? "opacity-45" : "opacity-100"
                }`}
                onMouseEnter={() => setHoveredId(arc.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`inline-block size-2.5 shrink-0 rounded-full ${arc.colorClass}`}
                    aria-hidden="true"
                  />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">{arc.label}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {t(UI_TEXT.radialClockShareLabel)}: {arc.sharePct}%
                    </span>
                  </div>
                </div>
                <Badge variant="outline" className="font-mono tabular-nums">
                  {arc.count.toLocaleString()}
                </Badge>
              </div>
            )
          })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
