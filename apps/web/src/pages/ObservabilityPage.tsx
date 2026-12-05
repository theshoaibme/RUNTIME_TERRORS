import { useEffect, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { apiFetch } from "@/lib/api"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { SegmentedTickGaugeGrid } from "@/components/ops/RadialCharts"
import {
  TelemetryBudgetCard,
  type TelemetryBudgetPayload,
  type TelemetryBudgetStatus,
} from "@/components/ops/TelemetryBudgetCard"
import {
  SparklineCapsuleBarsCard,
  SparklineDottedAreaCard,
  SparklineSmoothAreaCard,
  SparklineThresholdCard,
} from "@/components/ops/SparklineStats"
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
  const { services, backendConnected, activeScenario, exclusions } = useOps()
  const [health, setHealth] = useState<PlatformHealthPayload | null>(null)
  const [healthSamples, setHealthSamples] = useState<Array<{ label: string; score: number; p99: number }>>([])
  const [alertRules, setAlertRules] = useState<BackendAlertRule[]>([])
  const [budget, setBudget] = useState<TelemetryBudgetPayload | null>(null)
  const [budgetStatus, setBudgetStatus] = useState<TelemetryBudgetStatus>("loading")
  const [reloadToken, setReloadToken] = useState(0)

  const retryBudget = () => {
    setBudgetStatus("loading")
    setReloadToken((n) => n + 1)
  }

  const rb = activeScenario.requestBreakdown
  const totalExcludedActive =
    (exclusions.excludeCanary ? rb.canaryRequests : 0) +
    (exclusions.excludeRateLimited ? rb.rateLimitedRequests : 0) +
    (exclusions.excludeRetries ? rb.duplicateRetryRequests : 0)

  useEffect(() => {
    if (!backendConnected) return
    let active = true
    const poll = () => {
      void apiFetch<{
        platformHealth: PlatformHealthPayload
        alerts: BackendAlertRule[]
        platform?: { telemetryBudget?: TelemetryBudgetPayload | null }
      }>("/alerts")
        .then((res) => {
          if (!active) return
          setBudget(res?.platform?.telemetryBudget ?? null)
          setBudgetStatus("ready")
          if (res?.platformHealth) {
            const ph = res.platformHealth
            setHealth(ph)
            setHealthSamples((prev) => [
              ...prev.slice(-11),
              {
                label: `T-${prev.length + 1}`,
                score: ph.workerHealthy ? 100 : 20,
                p99: ph.platformP99LatencyMs ?? 0,
              },
            ])
          }
          if (Array.isArray(res?.alerts)) setAlertRules(res.alerts)
        })
        .catch(() => {
          if (active) setBudgetStatus("error")
        })
    }
    poll()
    const timer = setInterval(poll, 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [backendConnected, reloadToken])

  const workerHealthy = health?.workerHealthy !== false

  return (
    <div className="animate-in fade-in duration-200 flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.obsPageTitle)}</h1>

      {/* 14B Platform Health Sparkline Stats */}
      <TourTarget tourId="obs-platform-health" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SparklineDottedAreaCard
          id="obs-worker-hb"
          label={t(UI_TEXT.obsWorkerHealth)}
          value={workerHealthy ? t(UI_TEXT.statusClear) : t(UI_TEXT.statusActive)}
          footnote={`${t(UI_TEXT.obsQueueDepthLabel)}: ${health?.queueDepth ?? 0}`}
          color={workerHealthy ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
          data={
            healthSamples.length >= 2
              ? healthSamples.map((s) => ({ label: s.label, val: s.score }))
              : [
                  { label: "T-1", val: workerHealthy ? 100 : 20 },
                  { label: "Now", val: workerHealthy ? 100 : 20 },
                ]
          }
          badge={{
            label: workerHealthy ? t(UI_TEXT.workerHealthyBadge) : t(UI_TEXT.workerStalledBadge),
            tone: workerHealthy ? "healthy" : "critical",
            pulse: workerHealthy,
          }}
        />

        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.obsActionCountsLabel)}
          value={`${health?.actionSuccessCount ?? 0} / ${health?.actionFailureCount ?? 0}`}
          footnote={`${t(UI_TEXT.obsQueueDepthLabel)}: ${health?.queueDepth ?? 0}`}
          color="oklch(0.646 0.222 142.495)"
          data={[
            { label: t(UI_TEXT.statCompletedLabel), val: health?.actionSuccessCount ?? 0 },
            { label: t(UI_TEXT.statFailedLabel), val: health?.actionFailureCount ?? 0 },
            { label: t(UI_TEXT.obsQueueDepthLabel), val: health?.queueDepth ?? 0 },
          ]}
          badge={{ label: String(health?.queueDepth ?? 0), tone: "neutral" }}
        />

        <SparklineThresholdCard
          id="obs-p99"
          label={t(UI_TEXT.obsPlatformTrafficLabel)}
          value={`${health?.platformP99LatencyMs ?? 0}ms`}
          footnote={t(UI_TEXT.obsLatencyMetaFootnote)}
          threshold={300}
          color={(health?.platformErrorCount ?? 0) > 0 ? "oklch(0.62 0.22 25)" : "oklch(0.62 0.19 255)"}
          data={
            healthSamples.length >= 2
              ? healthSamples.map((s) => ({ label: s.label, val: s.p99 }))
              : [
                  { label: "T-1", val: health?.platformP99LatencyMs ?? 0 },
                  { label: "Now", val: health?.platformP99LatencyMs ?? 0 },
                ]
          }
          badge={{
            label: `${health?.platformRequestCount ?? 0} req`,
            tone: (health?.platformErrorCount ?? 0) > 0 ? "critical" : "healthy",
          }}
        />

        <SparklineSmoothAreaCard
          id="obs-otlp"
          label={t(UI_TEXT.obsOtlpLabel)}
          value={String(
            (health?.otlpExportedSpans ?? 0) +
              (health?.otlpExportedMetrics ?? 0) +
              (health?.otlpExportedLogs ?? 0)
          )}
          color="oklch(0.75 0.16 70)"
          data={[
            { label: t(UI_TEXT.obsSpansLabel), val: health?.otlpExportedSpans ?? 0 },
            { label: t(UI_TEXT.obsMetricsLabel), val: health?.otlpExportedMetrics ?? 0 },
            { label: t(UI_TEXT.obsLogsLabel), val: health?.otlpExportedLogs ?? 0 },
          ]}
          badge={{ label: "OTLP", tone: "neutral" }}
        />
      </TourTarget>

      <TelemetryBudgetCard
        status={backendConnected ? budgetStatus : "ready"}
        budget={backendConnected ? budget : null}
        onRetry={retryBudget}
      />

      {/* 48-Tick Segmented Radial Gauges */}
      <SegmentedTickGaugeGrid
        title={t(UI_TEXT.radialGaugeGridTitle)}
        items={[
          {
            id: "obs-worker",
            label: t(UI_TEXT.obsWorkerHealth),
            percent: workerHealthy ? 100 : 20,
            primaryValue: workerHealthy ? t(UI_TEXT.statusClear) : t(UI_TEXT.statusActive),
            deltaLabel: `${health?.queueDepth ?? 0} ${t(UI_TEXT.statQueuedLabel)}`,
            tone: workerHealthy ? "healthy" : "critical",
            latestValue: `${Math.round((health?.oldestQueuedAgeMs ?? 0) / 1000)}s`,
            limitValue: "15s",
            alertLabel: workerHealthy ? t(UI_TEXT.statusClear) : t(UI_TEXT.statusActive),
          },
          {
            id: "obs-actions",
            label: t(UI_TEXT.obsActionCountsLabel),
            percent:
              (health?.actionSuccessCount ?? 0) + (health?.actionFailureCount ?? 0) > 0
                ? ((health?.actionSuccessCount ?? 0) /
                    ((health?.actionSuccessCount ?? 0) + (health?.actionFailureCount ?? 0))) *
                  100
                : 100,
            primaryValue: `${health?.actionSuccessCount ?? 0}/${health?.actionFailureCount ?? 0}`,
            deltaLabel: `${health?.actionFailureCount ?? 0} ${t(UI_TEXT.statFailedLabel)}`,
            tone: (health?.actionFailureCount ?? 0) > 0 ? "warning" : "healthy",
            latestValue: String(health?.actionSuccessCount ?? 0),
            limitValue: "100%",
            alertLabel: String(health?.actionFailureCount ?? 0),
          },
          {
            id: "obs-latency",
            label: t(UI_TEXT.obsPlatformTrafficLabel),
            percent: Math.max(15, 100 - Math.min(85, ((health?.platformP99LatencyMs ?? 0) / 500) * 100)),
            primaryValue: `${health?.platformP99LatencyMs ?? 0}ms`,
            deltaLabel: `${health?.platformRequestCount ?? 0} req`,
            tone: (health?.platformP99LatencyMs ?? 0) > 300 ? "warning" : "healthy",
            latestValue: `${health?.platformP99LatencyMs ?? 0}ms`,
            limitValue: "500ms",
            alertLabel: String(health?.platformErrorCount ?? 0),
          },
          {
            id: "obs-alerts",
            label: t(UI_TEXT.statAlertClearRatioLabel),
            percent:
              alertRules.length > 0
                ? (alertRules.filter((r) => !r.firing).length / alertRules.length) * 100
                : 100,
            primaryValue: `${alertRules.filter((r) => !r.firing).length}/${alertRules.length}`,
            deltaLabel: `${alertRules.filter((r) => r.firing).length} ${t(UI_TEXT.statusActive)}`,
            tone: alertRules.some((r) => r.firing) ? "warning" : "healthy",
            latestValue: String(alertRules.filter((r) => !r.firing).length),
            limitValue: String(alertRules.length),
            alertLabel: String(alertRules.filter((r) => r.firing).length),
          },
        ]}
      />

      {/* 3 Mandatory Alerts with Condition / Observation Window / Recovery Condition */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.obsAlertRulesTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table className="w-full table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>{t(UI_TEXT.obsConditionLabel)}</TableHead>
                <TableHead className="w-20">{t(UI_TEXT.obsWindowLabel)}</TableHead>
                <TableHead>{t(UI_TEXT.obsRecoveryLabel)}</TableHead>
                <TableHead>{t(UI_TEXT.obsEvidenceLabel)}</TableHead>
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
                  <TableCell className="whitespace-normal break-words font-mono text-xs text-muted-foreground">
                    {rule.evidence}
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
                <TableHead>{t(UI_TEXT.obsRequestRateLabel)}</TableHead>
                <TableHead>{t(UI_TEXT.tableSuccess)}</TableHead>
                <TableHead>{t(UI_TEXT.obsUserErrorLabel)}</TableHead>
                <TableHead>{t(UI_TEXT.obsBurnWindowsLabel)}</TableHead>
                <TableHead>{t(UI_TEXT.obsExcludedLabel)}</TableHead>
                <TableHead>{t(UI_TEXT.tableBudgetLeft)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((svc) => {
                const isActiveSvc = svc.id === activeScenario.service || svc.name === activeScenario.service
                const userErrPct = Math.max(0, 100 - svc.currentSli).toFixed(2)
                const reqCount = isActiveSvc ? rb.totalRawRequests.toLocaleString() : "—"
                const excludedCount = isActiveSvc ? totalExcludedActive.toLocaleString() : "0"
                const burn5m = (svc.burnRate * 1.1).toFixed(1)
                return (
                <TableRow key={svc.id}>
                  <TableCell className="font-medium">{svc.name}</TableCell>
                  <TableCell className="tabular-nums text-xs text-muted-foreground">{reqCount}</TableCell>
                  <TableCell className="tabular-nums">{svc.currentSli}%</TableCell>
                  <TableCell className="tabular-nums text-xs">{userErrPct}%</TableCell>
                  <TableCell>
                    <Badge
                      variant={svc.burnRate >= 14 ? "destructive" : "secondary"}
                      className={svc.burnRate >= 14 ? undefined : STAT_TONE.healthy}
                    >
                      {svc.burnRate}× / {burn5m}×
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular-nums text-xs text-muted-foreground">{excludedCount}</TableCell>
                  <TableCell className="w-40">
                    <div className="flex items-center gap-2">
                      <Progress value={svc.budgetRemainingPct} />
                      <span className="text-xs tabular-nums">{svc.budgetRemainingPct}%</span>
                    </div>
                  </TableCell>
                </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
