import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Line,
  LineChart,
  ReferenceLine,
  YAxis,
} from "recharts"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { ScrollArea } from "@/components/ui/scroll-area"

const baseConfig = {
  val: {
    label: "Value",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig

export interface SparkPoint {
  label: string
  val: number
}

export interface SparkToneBadge {
  label: string
  tone?: "healthy" | "warning" | "critical" | "neutral"
  pulse?: boolean
}

function ToneBadge({ label, tone = "neutral", pulse }: SparkToneBadge) {
  const variant =
    tone === "critical" ? "destructive" : tone === "neutral" ? "outline" : "secondary"
  const toneClass =
    tone === "healthy"
      ? STAT_TONE.healthy
      : tone === "warning"
        ? STAT_TONE.warning
        : ""
  return (
    <Badge variant={variant} className={`shrink-0 gap-1.5 tabular-nums ${toneClass}`}>
      {pulse && (
        <span className="relative flex size-2 items-center justify-center" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
          <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
        </span>
      )}
      {label}
    </Badge>
  )
}

/**
 * 1. ReUI @reui/chart-2 + @reui/chart-1 style:
 * Seamless KPI card with top-right compact line sparkline & bottom delta pill.
 */
export interface SparklineMiniLineCardProps {
  label: string
  value: string
  caption: string
  data: SparkPoint[]
  strokeColor?: string
  badge?: SparkToneBadge
}

export function SparklineMiniLineCard({
  label,
  value,
  caption,
  data,
  strokeColor = "var(--chart-1)",
  badge,
}: SparklineMiniLineCardProps) {
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardContent className="flex h-full flex-col justify-between gap-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
            <span className="truncate text-xs text-muted-foreground">{label}</span>
          </div>
          <ChartContainer config={baseConfig} className="h-10 w-24 shrink-0">
            <LineChart data={data} margin={{ top: 4, right: 2, bottom: 4, left: 2 }}>
              <YAxis domain={["dataMin", "dataMax"]} hide />
              <ChartTooltip
                allowEscapeViewBox={{ x: true, y: true }}
                wrapperStyle={{ zIndex: 50 }}
                content={<ChartTooltipContent hideLabel />}
              />
              <Line
                type="monotone"
                dataKey="val"
                stroke={strokeColor}
                strokeWidth={1.75}
                dot={false}
                activeDot={{ r: 3 }}
                isAnimationActive
                animationDuration={280}
                animationEasing="linear"
              />
            </LineChart>
          </ChartContainer>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          {badge && <ToneBadge {...badge} />}
          <span className="truncate tabular-nums">{caption}</span>
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * 2. ReUI @reui/chart-15 + @reui/chart-5 style:
 * Smooth gradient area sparkline card with crosshair & active hollow ring dot on hover.
 */
export interface SparklineSmoothAreaCardProps {
  id: string
  label: string
  value: string
  color: string
  data: SparkPoint[]
  badge?: SparkToneBadge
}

export function SparklineSmoothAreaCard({
  id,
  label,
  value,
  color,
  data,
  badge,
}: SparklineSmoothAreaCardProps) {
  const gradId = `reui-area-${id}`
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <ToneBadge {...badge} />}
        </div>
      </CardHeader>
      <CardContent className="flex items-end justify-between gap-2">
        <span className="whitespace-nowrap text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
        <ChartContainer config={baseConfig} className="h-14 w-28 shrink-0">
          <AreaChart data={data} margin={{ top: 4, right: 2, bottom: 0, left: 2 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.35} />
                <stop offset="95%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis domain={["dataMin", "dataMax"]} hide />
            <ChartTooltip
              allowEscapeViewBox={{ x: true, y: true }}
              wrapperStyle={{ zIndex: 50 }}
              cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
              content={<ChartTooltipContent hideLabel />}
            />
            <Area
              type="monotone"
              dataKey="val"
              stroke={color}
              strokeWidth={1.75}
              fill={`url(#${gradId})`}
              activeDot={{ r: 4, fill: "var(--background)", stroke: color, strokeWidth: 2 }}
              isAnimationActive
              animationDuration={280}
              animationEasing="linear"
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

/**
 * 3. ReUI @reui/chart-11 + @reui/chart-3 style:
 * Dotted-matrix SVG pattern area sparkline with bottom-anchored curve & peak dot.
 */
export interface SparklineDottedAreaCardProps {
  id: string
  label: string
  value: string
  footnote: string
  color: string
  data: SparkPoint[]
  badge?: SparkToneBadge
}

export function SparklineDottedAreaCard({
  id,
  label,
  value,
  footnote,
  color,
  data,
  badge,
}: SparklineDottedAreaCardProps) {
  const patternId = `reui-dots-${id}`
  const pts = data.length >= 2 ? data : [{ label: "1", val: 0 }, { label: "2", val: 0 }]
  const minVal = Math.min(...pts.map((p) => p.val))
  const maxVal = Math.max(...pts.map((p) => p.val))
  const span = Math.max(0.0001, maxVal - minVal)

  const width = 240
  const height = 64
  const coords = pts.map((p, idx) => {
    const x = (idx / (pts.length - 1)) * width
    const y = height - 8 - ((p.val - minVal) / span) * (height - 18)
    return { x, y, val: p.val }
  })

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ")
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`
  const peak = coords.reduce((best, c) => (c.val >= best.val ? c : best), coords[0])

  return (
    <Card size="sm" className="h-full min-w-0 overflow-hidden">
      <CardHeader className="pb-1">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <ToneBadge {...badge} />}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
          {footnote && (
            <span className="truncate text-xs text-muted-foreground tabular-nums">{footnote}</span>
          )}
        </div>
          <span className="truncate text-xs text-muted-foreground tabular-nums">{footnote}</span>
        </div>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-14 w-full" aria-hidden="true">
          <defs>
            <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1" fill={color} fillOpacity="0.35" />
            </pattern>
          </defs>
          <path d={areaPath} fill={`url(#${patternId})`} className="transition-all duration-300 ease-linear" />
          <path d={linePath} fill="none" stroke={color} strokeWidth="1.75" className="transition-all duration-300 ease-linear" />
          <circle
            cx={peak.x.toFixed(1)}
            cy={peak.y.toFixed(1)}
            r="3.2"
            fill="var(--background)"
            stroke={color}
            strokeWidth="2"
            className="transition-all duration-300 ease-linear"
          />
        </svg>
      </CardContent>
    </Card>
  )
}

/**
 * 4. ReUI @reui/chart-46 (Card 4) style:
 * Capsule bar sparkline inside rounded full-height muted tracks.
 */
export interface SparklineCapsuleBarsCardProps {
  label: string
  value: string
  footnote: string
  color: string
  data: SparkPoint[]
  badge?: SparkToneBadge
}

export function SparklineCapsuleBarsCard({
  label,
  value,
  footnote,
  color,
  data,
  badge,
}: SparklineCapsuleBarsCardProps) {
  const safeData = data.length > 0 ? data : [{ label: "—", val: 0 }]
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <ToneBadge {...badge} />}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
          {footnote && (
            <span className="truncate text-xs text-muted-foreground tabular-nums">{footnote}</span>
          )}
        </div>
          <span className="truncate text-xs text-muted-foreground tabular-nums">{footnote}</span>
        </div>
      </CardHeader>
      <CardContent>
        <ChartContainer config={baseConfig} className="h-12 w-full">
          <BarChart data={safeData} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
            <YAxis domain={[0, "dataMax"]} hide />
            <ChartTooltip
              allowEscapeViewBox={{ x: true, y: true }}
              wrapperStyle={{ zIndex: 50 }}
              content={<ChartTooltipContent hideLabel />}
            />
            <Bar
              dataKey="val"
              fill={color}
              minPointSize={4}
              radius={[4, 4, 4, 4]}
              background={{ fill: "var(--muted)", radius: 4 }}
              isAnimationActive
              animationDuration={280}
              animationEasing="linear"
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

/**
 * 5. ReUI @reui/chart-31 (Card 2) style:
 * Threshold-referenced area sparkline with dotted limit line.
 */
export interface SparklineThresholdCardProps {
  id: string
  label: string
  value: string
  footnote?: string
  threshold: number
  color: string
  data: SparkPoint[]
  badge?: SparkToneBadge
}

export function SparklineThresholdCard({
  id,
  label,
  value,
  footnote,
  threshold,
  color,
  data,
  badge,
}: SparklineThresholdCardProps) {
  const gradId = `reui-thresh-${id}`
  const safeData = data.length > 0 ? data : [{ label: "—", val: 0 }, { label: "—", val: 0 }]
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <ToneBadge {...badge} />}
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
          {footnote && (
            <span className="truncate text-xs text-muted-foreground tabular-nums">{footnote}</span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <ChartContainer config={baseConfig} className="h-12 w-full">
          <AreaChart data={safeData} margin={{ top: 4, right: 2, bottom: 0, left: 2 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                <stop offset="95%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis domain={[0, "auto"]} hide />
            <ReferenceLine
              y={threshold}
              stroke="oklch(0.62 0.22 25)"
              strokeDasharray="3 3"
              strokeWidth={1.2}
            />
            <ChartTooltip
              allowEscapeViewBox={{ x: true, y: true }}
              wrapperStyle={{ zIndex: 50 }}
              content={<ChartTooltipContent hideLabel />}
            />
            <Area
              type="monotone"
              dataKey="val"
              stroke={color}
              strokeWidth={1.75}
              fill={`url(#${gradId})`}
              isAnimationActive
              animationDuration={280}
              animationEasing="linear"
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

/**
 * 6. ReUI @reui/chart-41 style:
 * Lollipop stem-and-dot sparkline with bottom callout row.
 */
export interface SparklineLollipopCardProps {
  label: string
  value: string
  calloutLeft: string
  calloutRight: string
  color: string
  points: number[]
  badge?: SparkToneBadge
}

export function SparklineLollipopCard({
  label,
  value,
  calloutLeft,
  calloutRight,
  color,
  points,
  badge,
}: SparklineLollipopCardProps) {
  const vals = points.length > 0 ? points : [0, 0, 0, 0, 0, 0]
  const max = Math.max(1, ...vals)
  const w = 220
  const h = 42

  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-1">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <ToneBadge {...badge} />}
        </div>
        <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <svg viewBox={`0 0 ${w} ${h}`} className="h-10 w-full" aria-hidden="true">
          <line x1="0" y1={h - 4} x2={w} y2={h - 4} stroke="var(--muted)" strokeWidth="1" />
          {vals.map((v, idx) => {
            const x = 10 + (idx / Math.max(1, vals.length - 1)) * (w - 20)
            const y = h - 6 - (Math.max(0, v) / max) * (h - 14)
            const isLast = idx === vals.length - 1
            return (
              <g key={idx}>
                {isLast && (
                  <rect
                    x={x - 6}
                    y={2}
                    width={12}
                    height={h - 4}
                    rx={6}
                    fill={color}
                    fillOpacity={0.14}
                  />
                )}
                <line
                  x1={x}
                  y1={h - 4}
                  x2={x}
                  y2={y}
                  stroke={color}
                  strokeOpacity={isLast ? 1 : 0.6}
                  strokeWidth="1.75"
                  className="transition-all duration-300 ease-linear"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={isLast ? 3.5 : 2.5}
                  fill={color}
                  className="transition-all duration-300 ease-linear"
                />
              </g>
            )
          })}
        </svg>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span className="truncate">{calloutLeft}</span>
          <span className="shrink-0 font-mono text-foreground">{calloutRight}</span>
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * 7. ReUI @reui/chart-44 style:
 * Multi-row objectives/status list with bullet range track & dot-step sparklines inside ScrollArea.
 */
export interface DotStepRowItem {
  id: string
  title: string
  subtitle: string
  statusText: string
  tone: "healthy" | "warning" | "critical"
  percent: number
  dots: number[]
}

interface SparklineDotStepListCardProps {
  title: string
  rows: DotStepRowItem[]
}

const DOT_TONE_COLOR: Record<DotStepRowItem["tone"], string> = {
  healthy: "oklch(0.646 0.222 142.495)",
  warning: "oklch(0.75 0.16 70)",
  critical: "oklch(0.62 0.22 25)",
}

export function SparklineDotStepListCard({ title, rows }: SparklineDotStepListCardProps) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          <Badge variant="outline" className="tabular-nums">
            {rows.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-56 w-full pr-3">
          <div className="flex flex-col gap-2">
            {rows.map((row) => {
              const color = DOT_TONE_COLOR[row.tone]
              const dotSeries = row.dots.length > 0 ? row.dots : [1, 1, 1, 1, 1, 1, 1, 1]
              return (
                <div
                  key={row.id}
                  className="grid grid-cols-1 items-center gap-3 rounded-lg bg-muted/35 px-3 py-2 sm:grid-cols-12"
                >
                  <div className="flex min-w-0 flex-col sm:col-span-5">
                    <span className="truncate text-sm font-medium">{row.title}</span>
                    <span className="truncate text-xs text-muted-foreground">{row.subtitle}</span>
                  </div>

                  {/* Bullet range track */}
                  <div className="hidden items-center sm:col-span-3 sm:flex">
                    <div className="relative h-1.5 w-full rounded-full bg-muted">
                      <span
                        className="absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full"
                        style={{
                          left: `${Math.max(4, Math.min(94, row.percent))}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>

                  {/* Status + dot-step sparkline */}
                  <div className="flex items-center justify-between gap-3 sm:col-span-4 sm:justify-end">
                    <span
                      className="text-xs font-medium tabular-nums"
                      style={{ color }}
                    >
                      {row.statusText}
                    </span>
                    <svg viewBox="0 0 96 18" className="h-4 w-24 shrink-0" aria-hidden="true">
                      {dotSeries.slice(0, 12).map((val, idx) => {
                        const x = 4 + idx * 8
                        const y = val >= 2 ? 4 : val === 1 ? 9 : 14
                        const isLast = idx === Math.min(11, dotSeries.length - 1)
                        return (
                          <circle
                            key={idx}
                            cx={x}
                            cy={y}
                            r={isLast ? 2.6 : 1.7}
                            fill={val > 0 ? color : "var(--muted-foreground)"}
                            fillOpacity={val > 0 ? 1 : 0.35}
                          />
                        )
                      })}
                    </svg>
                  </div>
                </div>
              )
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
