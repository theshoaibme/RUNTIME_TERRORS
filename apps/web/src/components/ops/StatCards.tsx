import { Area, AreaChart, YAxis } from "recharts"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import { Progress } from "@/components/ui/progress"

const sparkConfig = {
  val: {
    color: "var(--chart-1)",
  },
} satisfies ChartConfig

export interface StatBadgeProps {
  label: string
  variant?: "default" | "secondary" | "destructive" | "outline"
  className?: string
  pulse?: boolean
}

function StatBadge({ label, variant = "secondary", className, pulse }: StatBadgeProps) {
  return (
    <Badge variant={variant} className={`shrink-0 gap-1.5 tabular-nums ${className ?? ""}`}>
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

export interface StatTrendCardProps {
  label: string
  value: string
  footnote: string
  badge?: StatBadgeProps
}

export function StatTrendCard({ label, value, footnote, badge }: StatTrendCardProps) {
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <StatBadge {...badge} />}
        </div>
        <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground tabular-nums">
        {footnote}
      </CardContent>
    </Card>
  )
}

export interface StatProgressCardProps {
  label: string
  value: string
  percent: number
  captionLeft: string
  captionRight?: string
  badge?: StatBadgeProps
}

export function StatProgressCard({
  label,
  value,
  percent,
  captionLeft,
  captionRight,
  badge,
}: StatProgressCardProps) {
  const clamped = Math.max(0, Math.min(100, percent))
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <StatBadge {...badge} />}
        </div>
        <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Progress value={clamped} />
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span className="truncate">{captionLeft}</span>
          {captionRight && <span className="shrink-0">{captionRight}</span>}
        </div>
      </CardContent>
    </Card>
  )
}

export interface StatSparklineCardProps {
  id: string
  label: string
  value: string
  color: string
  data: Array<{ val: number }>
  badge?: StatBadgeProps
}

export function StatSparklineCard({
  id,
  label,
  value,
  color,
  data,
  badge,
}: StatSparklineCardProps) {
  const gradId = `stat-spark-${id}`
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <StatBadge {...badge} />}
        </div>
        <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ChartContainer config={sparkConfig} className="h-11 w-full">
          <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                <stop offset="95%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis domain={["dataMin", "dataMax"]} hide />
            <Area
              type="monotone"
              dataKey="val"
              stroke={color}
              strokeWidth={1.75}
              fill={`url(#${gradId})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

export interface StatSplitItem {
  label: string
  value: string
}

export interface StatSplitCardProps {
  label: string
  value: string
  items: StatSplitItem[]
  badge?: StatBadgeProps
}

export function StatSplitCard({ label, value, items, badge }: StatSplitCardProps) {
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <StatBadge {...badge} />}
        </div>
        <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          {items.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-1 text-xs">
              <span className="truncate text-muted-foreground">{item.label}</span>
              <span className="font-mono font-medium tabular-nums">{item.value}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export interface StatSegment {
  label: string
  count: number
  colorClass: string
}

export interface StatSegmentedCardProps {
  label: string
  value: string
  segments: StatSegment[]
  badge?: StatBadgeProps
}

export function StatSegmentedCard({
  label,
  value,
  segments,
  badge,
}: StatSegmentedCardProps) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.count), 0)
  return (
    <Card size="sm" className="h-full min-w-0">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate text-sm font-medium text-muted-foreground">
            {label}
          </CardTitle>
          {badge && <StatBadge {...badge} />}
        </div>
        <CardTitle className="text-2xl font-semibold tracking-tight tabular-nums">
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted gap-0.5">
          {segments.map((seg) => {
            const pct = total > 0 ? (Math.max(0, seg.count) / total) * 100 : 0
            if (pct <= 0) return null
            return (
              <div
                key={seg.label}
                className={`h-full ${seg.colorClass}`}
                style={{ width: `${pct}%` }}
                aria-label={`${seg.label}: ${seg.count}`}
              />
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
          {segments.map((seg) => (
            <span key={seg.label} className="inline-flex items-center gap-1">
              <span className={`inline-block size-2 rounded-full ${seg.colorClass}`} aria-hidden="true" />
              <span>{seg.label}:</span>
              <span className="font-mono font-medium text-foreground">{seg.count}</span>
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
