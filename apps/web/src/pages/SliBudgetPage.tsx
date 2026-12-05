import { useEffect, useState } from "react"
import { DownloadIcon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { API_BASE_URL, apiFetch } from "@/lib/api"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Field,
  FieldContent,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ExclusionsBreakdown } from "@/components/ops/ExclusionsBreakdown"
import {
  SparklineCapsuleBarsCard,
  SparklineDottedAreaCard,
  SparklineLollipopCard,
  SparklineThresholdCard,
} from "@/components/ops/SparklineStats"
import { TourTarget } from "@/components/ui/tour"

export function SliBudgetPage() {
  const { t } = useLanguage()
  const { activeScenario, computedSli, exclusions, updateExclusions, services, degradedMode, liveSamples, backendConnected } = useOps()
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<"openslo" | "prometheus">("openslo")
  const [exportYaml, setExportYaml] = useState("")
  const [counterSli, setCounterSli] = useState<{
    latencyP99Ms?: number
    latencyFiring?: boolean
    merchantId?: string
    merchantSliPct?: number
  } | null>(null)
  const [sloSummary, setSloSummary] = useState<{
    serviceBudgets: Array<{
      serviceId: string
      remainingPercent: number
      consumedPercent: number
      incidentCount: number
    }>
    offEdgeServices: Array<{
      serviceId: string
      name: string
      objective: number
      internalTotal: number
      internalErrorCount: number
      internalErrorRate: number
      incidentCount: number
    }>
  } | null>(null)

  useEffect(() => {
    if (!backendConnected) return
    void apiFetch<{
      serviceBudgets?: Array<{
        serviceId: string
        remainingPercent: number
        consumedPercent: number
        incidentCount: number
      }>
      offEdgeServices?: Array<{
        serviceId: string
        name: string
        objective: number
        internalTotal: number
        internalErrorCount: number
        internalErrorRate: number
        incidentCount: number
      }>
    }>('/slo')
      .then((res) => {
        if (res?.serviceBudgets || res?.offEdgeServices) {
          setSloSummary({
            serviceBudgets: res.serviceBudgets ?? [],
            offEdgeServices: res.offEdgeServices ?? [],
          })
        }
      })
      .catch(() => {})
  }, [backendConnected])

  useEffect(() => {
    if (!backendConnected) return
    void apiFetch<{
      sli?: {
        latencySli?: { p99Ms?: number; firing?: boolean }
        perMerchantSli?: Array<{ merchantId: string; sli: number }>
      }
    }>(`/slo/counters?service=${encodeURIComponent(activeScenario.service)}`)
      .then((res) => {
        const lat = res?.sli?.latencySli
        const merch = res?.sli?.perMerchantSli?.[0]
        if (lat || merch) {
          setCounterSli({
            latencyP99Ms: lat?.p99Ms,
            latencyFiring: lat?.firing,
            merchantId: merch?.merchantId,
            merchantSliPct: merch ? Number((merch.sli * 100).toFixed(2)) : undefined,
          })
        }
      })
      .catch(() => {
        // fallback cleanly to computedSli when offline
      })
  }, [activeScenario.service, backendConnected])

  const handleLoadExport = async (format: "openslo" | "prometheus") => {
    setExportFormat(format)
    try {
      const res = await fetch(`${API_BASE_URL}/slo/export?format=${format}&service=${encodeURIComponent(activeScenario.service)}`)
      if (res.ok) {
        setExportYaml(await res.text())
        return
      }
    } catch {
      // fallback local preview when offline
    }
    setExportYaml(
      `# ${format.toUpperCase()} SLO (${activeScenario.service})\nobjective: ${(exclusions.sloObjective / 100).toFixed(4)}\nwindowDays: 30\n`
    )
  }

  const handleDownloadYaml = () => {
    const blob = new Blob([exportYaml], { type: "application/yaml" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${activeScenario.service}-${exportFormat}.yaml`
    a.click()
    URL.revokeObjectURL(url)
  }

  const rb = activeScenario.requestBreakdown
  const validCount = Math.max(0, rb.totalRawRequests - rb.canaryRequests - rb.rateLimitedRequests - rb.duplicateRetryRequests)
  const burnSeries =
    liveSamples.length >= 2
      ? liveSamples.map((s, idx) => ({ label: `T-${liveSamples.length - idx}`, val: s.burnRate }))
      : [
          { label: "T-4", val: Number(Math.max(0.1, computedSli.burnRate * 0.35).toFixed(1)) },
          { label: "T-3", val: Number(Math.max(0.1, computedSli.burnRate * 0.55).toFixed(1)) },
          { label: "T-2", val: Number(Math.max(0.1, computedSli.burnRate * 0.85).toFixed(1)) },
          { label: "T-1", val: computedSli.burnRate },
        ]
  const serviceErrPoints =
    services.length >= 2
      ? services.map((s) => Number((100 - s.currentSli).toFixed(2)))
      : [computedSli.rawErrorRatePct, computedSli.userVisibleErrorRatePct]
  const serviceBudgetSeries =
    services.length >= 2
      ? services.map((s) => ({ label: s.id, val: s.budgetRemainingPct }))
      : [
          { label: "T-4", val: 100 },
          { label: "T-3", val: Number(Math.min(100, activeScenario.budgetRemainingPct + 6).toFixed(1)) },
          { label: "T-2", val: Number(Math.min(100, activeScenario.budgetRemainingPct + 2).toFixed(1)) },
          { label: "T-1", val: activeScenario.budgetRemainingPct },
        ]
  const trafficBars = [
    { label: t(UI_TEXT.statValidLabel), val: validCount },
    { label: t(UI_TEXT.statCanaryLabel), val: rb.canaryRequests },
    { label: t(UI_TEXT.statRateLimitLabel), val: rb.rateLimitedRequests },
    { label: t(UI_TEXT.statRetryLabel), val: rb.duplicateRetryRequests },
  ]

  const chartData = [
    {
      name: t(UI_TEXT.dashboardErrorRate),
      rate: computedSli.rawErrorRatePct,
      fill: "oklch(0.62 0.16 255)",
    },
    {
      name: t(UI_TEXT.userVisibleErrorRate),
      rate: computedSli.userVisibleErrorRatePct,
      fill:
        computedSli.userVisibleErrorRatePct > 1
          ? "oklch(0.62 0.22 25)"
          : "oklch(0.646 0.222 142.495)",
    },
  ]

  const windowData = [
    {
      name: t(UI_TEXT.longWindowLabel),
      rate: computedSli.burnRate,
      fill: computedSli.isBurningAboveTarget
        ? "oklch(0.72 0.17 65)"
        : "oklch(0.646 0.222 142.495)",
    },
    {
      name: t(UI_TEXT.shortWindowLabel),
      rate: Number((computedSli.burnRate * 1.1).toFixed(1)),
      fill: computedSli.isBurningAboveTarget
        ? "oklch(0.62 0.22 25)"
        : "oklch(0.6 0.18 160)",
    },
  ]

  const errChartConfig = {
    rate: {
      label: "%",
      color: "oklch(0.62 0.22 25)",
    },
  } satisfies ChartConfig

  const burnChartConfig = {
    rate: {
      label: "×",
      color: "oklch(0.72 0.17 65)",
    },
  } satisfies ChartConfig

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.sliHeader)}</h1>
        <Dialog
          open={exportOpen}
          onOpenChange={(next) => {
            setExportOpen(next)
            if (next) void handleLoadExport(exportFormat)
          }}
        >
          <DialogTrigger render={<Button variant="outline" size="sm" />}>
            <DownloadIcon data-icon="inline-start" />
            {t(UI_TEXT.sloExportBtn)}
          </DialogTrigger>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>{t(UI_TEXT.sloExportBtn)}</DialogTitle>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={exportFormat === "openslo" ? "default" : "outline"}
                onClick={() => void handleLoadExport("openslo")}
              >
                OpenSLO
              </Button>
              <Button
                size="sm"
                variant={exportFormat === "prometheus" ? "default" : "outline"}
                onClick={() => void handleLoadExport("prometheus")}
              >
                Prometheus
              </Button>
              <Button size="sm" variant="secondary" className="ml-auto" onClick={handleDownloadYaml}>
                {t(UI_TEXT.sloDownloadYamlBtn)}
              </Button>
            </div>
            <pre className="max-h-72 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">
              {exportYaml}
            </pre>
          </DialogContent>
        </Dialog>
      </div>

      {/* ReUI Sparkline Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SparklineLollipopCard
          label={t(UI_TEXT.userVisibleErrorRate)}
          value={`${computedSli.userVisibleErrorRatePct}%`}
          calloutLeft={`${t(UI_TEXT.dashboardErrorRate)}: ${computedSli.rawErrorRatePct}%`}
          calloutRight={`${services.length} ${t(UI_TEXT.tableService)}`}
          color={computedSli.userVisibleErrorRatePct > 1 ? "oklch(0.62 0.22 25)" : "oklch(0.646 0.222 142.495)"}
          points={serviceErrPoints}
          badge={{
            label: `${computedSli.sliSuccessPct}%`,
            tone: computedSli.userVisibleErrorRatePct > 1 ? "critical" : "healthy",
          }}
        />
        <SparklineThresholdCard
          id="sli-burn"
          label={t(UI_TEXT.kpiBurnRate)}
          value={`${computedSli.burnRate}×`}
          footnote={`${t(UI_TEXT.statTargetLabel)}: ≤14.4×`}
          threshold={14.4}
          color={computedSli.isBurningAboveTarget ? "oklch(0.62 0.22 25)" : "oklch(0.646 0.222 142.495)"}
          data={burnSeries}
          badge={{
            label: `${(computedSli.burnRate * 1.1).toFixed(1)}×`,
            tone: computedSli.isBurningAboveTarget ? "critical" : "healthy",
          }}
        />
        <SparklineDottedAreaCard
          id="sli-budget"
          label={t(UI_TEXT.kpiBudgetLeft)}
          value={`${activeScenario.budgetRemainingPct}%`}
          footnote={`${t(UI_TEXT.statConsumedLabel)}: ${activeScenario.budgetConsumedPct}%`}
          color={activeScenario.budgetRemainingPct >= 50 ? "oklch(0.62 0.19 255)" : "oklch(0.75 0.16 70)"}
          data={serviceBudgetSeries}
          badge={{
            label: `-${activeScenario.budgetConsumedPct}%`,
            tone: activeScenario.budgetRemainingPct >= 50 ? "healthy" : "warning",
          }}
        />
        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.statValidLabel)}
          value={rb.totalRawRequests.toLocaleString()}
          footnote={`${t(UI_TEXT.statRetryLabel)}: ${activeScenario.retryAmplification}×`}
          color="oklch(0.646 0.222 142.495)"
          data={trafficBars}
          badge={{ label: String(rb.userVisibleFailedRequests), tone: "neutral" }}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Controls */}
        <TourTarget tourId="slo-config">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.configTitle)}</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="slo-select">{t(UI_TEXT.sloTargetLabel)}</FieldLabel>
                <Select
                  value={String(exclusions.sloObjective)}
                  disabled={degradedMode}
                  onValueChange={(val) => updateExclusions({ sloObjective: Number(val) })}
                >
                  <SelectTrigger id="slo-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="99.9">99.9%</SelectItem>
                      <SelectItem value="99.5">99.5%</SelectItem>
                      <SelectItem value="99">99.0%</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="ex-canary">{t(UI_TEXT.excludeCanary)}</FieldLabel>
                </FieldContent>
                <Switch
                  id="ex-canary"
                  checked={exclusions.excludeCanary}
                  disabled={degradedMode}
                  onCheckedChange={(checked) => updateExclusions({ excludeCanary: checked })}
                />
              </Field>

              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="ex-rl">{t(UI_TEXT.excludeRateLimit)}</FieldLabel>
                </FieldContent>
                <Switch
                  id="ex-rl"
                  checked={exclusions.excludeRateLimited}
                  disabled={degradedMode}
                  onCheckedChange={(checked) => updateExclusions({ excludeRateLimited: checked })}
                />
              </Field>

              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="ex-retry">{t(UI_TEXT.excludeRetries)}</FieldLabel>
                </FieldContent>
                <Switch
                  id="ex-retry"
                  checked={exclusions.excludeRetries}
                  disabled={degradedMode}
                  onCheckedChange={(checked) => updateExclusions({ excludeRetries: checked })}
                />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>
        </TourTarget>

        {/* Multi-Window & Error Rate Charts */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">{t(UI_TEXT.burnRateLabel)}</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="tabular-nums">
                  {computedSli.rawErrorRatePct}% → {computedSli.userVisibleErrorRatePct}%
                </Badge>
                <Badge variant={computedSli.isBurningAboveTarget ? "destructive" : "secondary"}>
                  {computedSli.burnRate}×
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <ChartContainer config={errChartConfig} className="h-52 w-full">
              <BarChart data={chartData} margin={{ top: 8, right: 16, bottom: 20, left: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  tickMargin={8}
                  tick={{ fontSize: 11 }}
                />
                <YAxis tickLine={false} axisLine={false} unit="%" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar isAnimationActive={false} dataKey="rate" radius={6}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
            <ChartContainer config={burnChartConfig} className="h-52 w-full">
              <BarChart data={windowData} margin={{ top: 8, right: 16, bottom: 20, left: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  tickMargin={8}
                  tick={{ fontSize: 11 }}
                />
                <YAxis tickLine={false} axisLine={false} unit="×" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar isAnimationActive={false} dataKey="rate" radius={6}>
                  {windowData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      {/* Latency & Per-Merchant SLI Summary (R8) */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.sloLatencyLabel)}</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-xl font-semibold tabular-nums">
            {counterSli?.latencyP99Ms !== undefined
              ? `${Math.round(counterSli.latencyP99Ms)}ms`
              : computedSli.userVisibleErrorRatePct > 1
                ? "420ms"
                : "185ms"}
            <Badge
              variant={(counterSli?.latencyFiring ?? computedSli.userVisibleErrorRatePct > 1) ? "destructive" : "secondary"}
              className={(counterSli?.latencyFiring ?? computedSli.userVisibleErrorRatePct > 1) ? undefined : STAT_TONE.healthy}
            >
              {(counterSli?.latencyFiring ?? computedSli.userVisibleErrorRatePct > 1) ? t(UI_TEXT.statusActive) : t(UI_TEXT.statusClear)}
            </Badge>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-base">{t(UI_TEXT.sloMerchantLabel)}</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-2 text-xl font-semibold tabular-nums">
            {counterSli?.merchantSliPct ?? computedSli.sliSuccessPct}%
            <Badge variant="outline">{counterSli?.merchantId ?? activeScenario.service}</Badge>
          </CardContent>
        </Card>
      </div>

      {/* Exclusions Breakdown Table */}
      <TourTarget tourId="exclusions-breakdown">
        <ExclusionsBreakdown />
      </TourTarget>

      {/* Service Budget Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.serviceBudgetsTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>{t(UI_TEXT.tablePathScope)}</TableHead>
                <TableHead>{t(UI_TEXT.tableSuccess)}</TableHead>
                <TableHead>{t(UI_TEXT.tableBurn)}</TableHead>
                <TableHead>{t(UI_TEXT.tableBudgetLeft)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services
                .filter((svc) => svc.onEdgePath)
                .map((svc) => {
                  const persistedBudget = sloSummary?.serviceBudgets.find(
                    (b) => b.serviceId === svc.id
                  )
                  const budgetLeft = persistedBudget
                    ? persistedBudget.remainingPercent
                    : svc.budgetRemainingPct
                  return (
                    <TableRow key={svc.id}>
                      <TableCell className="font-medium">{svc.name}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{t(UI_TEXT.pathEdge)}</Badge>
                      </TableCell>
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
                          <Progress value={budgetLeft} />
                          <span className="text-xs tabular-nums">{budgetLeft}%</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Off-Edge Services (Internal Metrics) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t(UI_TEXT.offEdgeServicesTitle)}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>{t(UI_TEXT.tablePathScope)}</TableHead>
                <TableHead>{t(UI_TEXT.tableInternalErrorRate)}</TableHead>
                <TableHead>{t(UI_TEXT.tableIncidentCount)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(sloSummary?.offEdgeServices.length
                ? sloSummary.offEdgeServices
                : services
                    .filter((s) => !s.onEdgePath)
                    .map((s) => ({
                      serviceId: s.id,
                      name: s.name,
                      internalErrorRate: Number(((100 - s.currentSli) / 100).toFixed(6)),
                      incidentCount: 0,
                    }))
              ).map((svc) => (
                <TableRow key={svc.serviceId}>
                  <TableCell className="font-medium">{svc.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{t(UI_TEXT.pathOffEdge)}</Badge>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {(svc.internalErrorRate * 100).toFixed(2)}%
                  </TableCell>
                  <TableCell className="tabular-nums">{svc.incidentCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
