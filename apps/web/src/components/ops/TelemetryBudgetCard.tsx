import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"

export interface TelemetryBudgetPayload {
  maxQueriesPerCycle: number
  outboundQueriesLastMinute: number
  cacheHits: number
  cacheMisses: number
  activeMetricsPath: string | null
  fixtureFallbackActive: boolean
  lastCycle: { label: string; outboundQueries: number } | null
}

export type TelemetryBudgetStatus = "loading" | "error" | "ready"

interface TelemetryBudgetCardProps {
  status: TelemetryBudgetStatus
  budget: TelemetryBudgetPayload | null
  onRetry: () => void
}

function BudgetMetric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium tabular-nums">{value}</dd>
    </div>
  )
}

function BudgetLoading() {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex flex-col gap-1">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
  )
}

function BudgetMetrics({ budget }: { budget: TelemetryBudgetPayload }) {
  const { t } = useLanguage()
  const lookups = budget.cacheHits + budget.cacheMisses
  const hitRatio = lookups > 0 ? Math.round((budget.cacheHits / lookups) * 100) : 0

  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      <BudgetMetric
        label={t(UI_TEXT.obsActivePathLabel)}
        value={
          budget.activeMetricsPath ? (
            <Badge variant={budget.fixtureFallbackActive ? "warning" : "success"}>
              {budget.activeMetricsPath}
            </Badge>
          ) : (
            <Badge variant="destructive">{t(UI_TEXT.obsNoActivePath)}</Badge>
          )
        }
      />
      <BudgetMetric
        label={t(UI_TEXT.obsQueriesLastCycleLabel)}
        value={budget.lastCycle?.outboundQueries ?? 0}
      />
      <BudgetMetric label={t(UI_TEXT.obsBudgetCapLabel)} value={budget.maxQueriesPerCycle} />
      <BudgetMetric
        label={t(UI_TEXT.obsQueriesPerMinuteLabel)}
        value={budget.outboundQueriesLastMinute}
      />
      <BudgetMetric label={t(UI_TEXT.obsCacheHitRatioLabel)} value={`${hitRatio}%`} />
    </dl>
  )
}

function BudgetBody({ status, budget, onRetry }: TelemetryBudgetCardProps) {
  const { t } = useLanguage()

  if (status === "loading") return <BudgetLoading />
  if (status === "error") {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex items-center justify-between gap-2">
          <span>{t(UI_TEXT.obsTelemetryBudgetError)}</span>
          <Button variant="outline" onClick={onRetry}>
            {t(UI_TEXT.workerRetryBtn)}
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  if (!budget) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyDescription>{t(UI_TEXT.obsTelemetryBudgetEmpty)}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onRetry}>
            {t(UI_TEXT.workerRetryBtn)}
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
  return <BudgetMetrics budget={budget} />
}

export function TelemetryBudgetCard(props: TelemetryBudgetCardProps) {
  const { t } = useLanguage()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(UI_TEXT.obsTelemetryBudgetTitle)}</CardTitle>
        <CardDescription>{t(UI_TEXT.obsTelemetryBudgetDesc)}</CardDescription>
      </CardHeader>
      <CardContent>
        <BudgetBody {...props} />
      </CardContent>
    </Card>
  )
}
