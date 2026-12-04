import { useEffect, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { apiFetch } from "@/lib/api"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import {
  StatSegmentedCard,
  StatSplitCard,
  StatTrendCard,
} from "@/components/ops/StatCards"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { TourTarget } from "@/components/ui/tour"

interface BackendAlertRule {
  id: string
  name: string
  condition: string
  observationWindow: string
  recoveryCondition: string
  firing: boolean
  evidence: string
}

interface PlatformHealthPayload {
  workerHealthy: boolean
  workerLastHeartbeatAt: string
  queueDepth: number
  oldestQueuedAgeMs: number
  actionSuccessCount: number
  actionFailureCount: number
  platformRequestCount: number
  platformErrorCount: number
  platformP99LatencyMs: number
  otlpExportedSpans: number
  otlpExportedMetrics: number
  otlpExportedLogs: number
}

export function ObservabilityPage() {
  const { t } = useLanguage()
  const { services, backendConnected } = useOps()
  const [health, setHealth] = useState<PlatformHealthPayload | null>(null)
  const [alertRules, setAlertRules] = useState<BackendAlertRule[]>([])

  useEffect(() => {
    if (!backendConnected) return
    let active = true
    const poll = () => {
      void apiFetch<{ platformHealth: PlatformHealthPayload; alerts: BackendAlertRule[] }>("/alerts")
        .then((res) => {
          if (!active) return
          if (res?.platformHealth) setHealth(res.platformHealth)
          if (Array.isArray(res?.alerts)) setAlertRules(res.alerts)
        })
        .catch(() => {
          // ignore when offline
        })
    }
    poll()
    const timer = setInterval(poll, 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [backendConnected])

  const workerHealthy = health?.workerHealthy !== false

  return (
    <div className="animate-in fade-in duration-200 flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.obsPageTitle)}</h1>

      {/* 14B Platform Health Metrics */}
      <TourTarget tourId="obs-platform-health" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTrendCard
          label={t(UI_TEXT.obsWorkerHealth)}
          value={workerHealthy ? t(UI_TEXT.statusClear) : t(UI_TEXT.statusActive)}
          footnote={`${t(UI_TEXT.obsQueueDepthLabel)}: ${health?.queueDepth ?? 0} / ${Math.round((health?.oldestQueuedAgeMs ?? 0) / 1000)}s`}
          badge={{
            label: workerHealthy ? t(UI_TEXT.workerHealthyBadge) : t(UI_TEXT.workerStalledBadge),
            variant: workerHealthy ? "secondary" : "destructive",
            className: workerHealthy ? STAT_TONE.healthy : undefined,
            pulse: workerHealthy,
          }}
        />

        <StatSplitCard
          label={t(UI_TEXT.obsActionCountsLabel)}
          value={`${health?.actionSuccessCount ?? 0} / ${health?.actionFailureCount ?? 0}`}
          badge={{
            label: String(health?.queueDepth ?? 0),
            variant: "outline",
          }}
          items={[
            { label: t(UI_TEXT.statCompletedLabel), value: String(health?.actionSuccessCount ?? 0) },
            { label: t(UI_TEXT.statFailedLabel), value: String(health?.actionFailureCount ?? 0) },
            { label: t(UI_TEXT.obsQueueDepthLabel), value: String(health?.queueDepth ?? 0) },
            { label: t(UI_TEXT.workerHeartbeatAge), value: `${Math.round((health?.oldestQueuedAgeMs ?? 0) / 1000)}s` },
          ]}
        />

        <StatTrendCard
          label={t(UI_TEXT.obsPlatformTrafficLabel)}
          value={`${health?.platformRequestCount ?? 0} · ${health?.platformP99LatencyMs ?? 0}ms`}
          footnote={`${t(UI_TEXT.statFailedLabel)}: ${health?.platformErrorCount ?? 0} (p99)`}
          badge={{
            label: `${health?.platformP99LatencyMs ?? 0}ms`,
            variant: (health?.platformErrorCount ?? 0) > 0 ? "destructive" : "secondary",
            className: (health?.platformErrorCount ?? 0) === 0 ? STAT_TONE.healthy : undefined,
          }}
        />

        <StatSegmentedCard
          label={t(UI_TEXT.obsOtlpLabel)}
          value={String(
            (health?.otlpExportedSpans ?? 0) +
              (health?.otlpExportedMetrics ?? 0) +
              (health?.otlpExportedLogs ?? 0)
          )}
          badge={{ label: "OTLP", variant: "outline" }}
          segments={[
            { label: t(UI_TEXT.obsSpansLabel), count: health?.otlpExportedSpans ?? 0, colorClass: "bg-blue-500" },
            { label: t(UI_TEXT.obsMetricsLabel), count: health?.otlpExportedMetrics ?? 0, colorClass: "bg-emerald-500" },
            { label: t(UI_TEXT.obsLogsLabel), count: health?.otlpExportedLogs ?? 0, colorClass: "bg-amber-500" },
          ]}
        />
      </TourTarget>

      {/* 3 Mandatory Alerts with Condition / Observation Window / Recovery Condition */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.obsAlertRulesTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="w-full table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-44">{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>{t(UI_TEXT.obsConditionLabel)}</TableHead>
                <TableHead className="w-24">{t(UI_TEXT.obsWindowLabel)}</TableHead>
                <TableHead>{t(UI_TEXT.obsRecoveryLabel)}</TableHead>
                <TableHead className="w-24 text-right">{t(UI_TEXT.tableStatus)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {alertRules.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className="whitespace-normal break-words font-medium">
                    {rule.name}
                  </TableCell>
                  <TableCell className="whitespace-normal break-words text-xs text-muted-foreground">
                    {rule.condition}
                  </TableCell>
                  <TableCell className="font-mono text-xs whitespace-nowrap">
                    {rule.observationWindow}
                  </TableCell>
                  <TableCell className="whitespace-normal break-words text-xs text-muted-foreground">
                    {rule.recoveryCondition}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge
                      variant={rule.firing ? "destructive" : "secondary"}
                      className={rule.firing ? undefined : STAT_TONE.healthy}
                    >
                      {rule.firing ? t(UI_TEXT.statusActive) : t(UI_TEXT.statusClear)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Per-Service Live Metrics */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.obsPerServiceTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>{t(UI_TEXT.tableSuccess)}</TableHead>
                <TableHead>{t(UI_TEXT.tableBurn)}</TableHead>
                <TableHead>{t(UI_TEXT.tableBudgetLeft)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((svc) => (
                <TableRow key={svc.id}>
                  <TableCell className="font-medium">{svc.name}</TableCell>
                  <TableCell className="tabular-nums">{svc.currentSli}%</TableCell>
                  <TableCell>
                    <Badge
                      variant={svc.burnRate >= 14 ? "destructive" : "secondary"}
                      className={svc.burnRate >= 14 ? undefined : STAT_TONE.healthy}
                    >
                      {svc.burnRate}×
                    </Badge>
                  </TableCell>
                  <TableCell className="w-44">
                    <div className="flex items-center gap-2">
                      <Progress value={svc.budgetRemainingPct} />
                      <span className="text-xs tabular-nums">{svc.budgetRemainingPct}%</span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
