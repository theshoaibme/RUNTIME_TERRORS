import { useEffect, useState } from "react"
import { DownloadIcon, ShieldAlertIcon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { API_BASE_URL, apiFetch } from "@/lib/api"
import { STAT_TONE } from "@/lib/status-styles"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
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
  StatProgressCard,
  StatSegmentedCard,
  StatSparklineCard,
  StatSplitCard,
} from "@/components/ops/StatCards"
import { TourTarget } from "@/components/ui/tour"

export function SliBudgetPage() {
  const { t } = useLanguage()
  const { activeScenario, computedSli, exclusions, updateExclusions, services, role, degradedMode, liveSamples, backendConnected } = useOps()
  const canConfigureSlo = role === "super_admin" || role === "platform"
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<"openslo" | "prometheus">("openslo")
  const [exportYaml, setExportYaml] = useState("")
  const [counterSli, setCounterSli] = useState<{
    latencyP99Ms?: number
    latencyFiring?: boolean
    merchantId?: string
    merchantSliPct?: number
  } | null>(null)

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
      ? liveSamples.map((s) => ({ val: s.burnRate }))
      : [
          { val: Number(Math.max(0.1, computedSli.burnRate * 0.5).toFixed(1)) },
          { val: Number(Math.max(0.1, computedSli.burnRate * 0.85).toFixed(1)) },
          { val: computedSli.burnRate },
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
    <div className="flex flex-col gap-6">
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

      {!canConfigureSlo && (
        <Alert>
          <ShieldAlertIcon />
          <AlertTitle>{t(UI_TEXT.sloPlatformOnlyNotice)}</AlertTitle>
        </Alert>
      )}

      {/* ReUI SLI & Budget Stats Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatSplitCard
          label={t(UI_TEXT.userVisibleErrorRate)}
          value={`${computedSli.userVisibleErrorRatePct}%`}
          badge={{
            label: `${computedSli.sliSuccessPct}%`,
            variant: computedSli.userVisibleErrorRatePct > 1 ? "destructive" : "secondary",
            className: computedSli.userVisibleErrorRatePct <= 1 ? STAT_TONE.healthy : undefined,
          }}
          items={[
            { label: t(UI_TEXT.dashboardErrorRate), value: `${computedSli.rawErrorRatePct}%` },
            { label: t(UI_TEXT.kpiEdgeSli), value: `${computedSli.sliSuccessPct}%` },
            { label: t(UI_TEXT.statRetryLabel), value: `${activeScenario.retryAmplification}×` },
            { label: t(UI_TEXT.statTargetLabel), value: `${exclusions.sloObjective}%` },
          ]}
        />
        <StatProgressCard
          label={t(UI_TEXT.kpiBudgetLeft)}
          value={`${activeScenario.budgetRemainingPct}%`}
          percent={activeScenario.budgetRemainingPct}
          captionLeft={`${t(UI_TEXT.statConsumedLabel)}: ${activeScenario.budgetConsumedPct}%`}
          captionRight={`${t(UI_TEXT.statTargetLabel)}: ${exclusions.sloObjective}%`}
          badge={{
            label: `-${activeScenario.budgetConsumedPct}%`,
            variant: "secondary",
            className: activeScenario.budgetRemainingPct >= 50 ? STAT_TONE.healthy : STAT_TONE.warning,
          }}
        />
        <StatSparklineCard
          id="sli-burn"
          label={t(UI_TEXT.kpiBurnRate)}
          value={`${computedSli.burnRate}×`}
          color={computedSli.isBurningAboveTarget ? "oklch(0.577 0.245 27.325)" : "oklch(0.646 0.222 142.495)"}
          data={burnSeries}
          badge={{
            label: `${(computedSli.burnRate * 1.1).toFixed(1)}×`,
            variant: computedSli.isBurningAboveTarget ? "destructive" : "secondary",
            className: !computedSli.isBurningAboveTarget ? STAT_TONE.healthy : undefined,
          }}
        />
        <StatSegmentedCard
          label={t(UI_TEXT.statValidLabel)}
          value={rb.totalRawRequests.toLocaleString()}
          badge={{ label: `${rb.userVisibleFailedRequests}`, variant: "outline" }}
          segments={[
            { label: t(UI_TEXT.statValidLabel), count: validCount, colorClass: "bg-emerald-500" },
            { label: t(UI_TEXT.statCanaryLabel), count: rb.canaryRequests, colorClass: "bg-blue-500" },
            { label: t(UI_TEXT.statRateLimitLabel), count: rb.rateLimitedRequests, colorClass: "bg-amber-500" },
            { label: t(UI_TEXT.statRetryLabel), count: rb.duplicateRetryRequests, colorClass: "bg-purple-500" },
          ]}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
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
                  disabled={!canConfigureSlo || degradedMode}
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
                  disabled={!canConfigureSlo || degradedMode}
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
                  disabled={!canConfigureSlo || degradedMode}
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
                  disabled={!canConfigureSlo || degradedMode}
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
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">
                {computedSli.rawErrorRatePct}% → {computedSli.userVisibleErrorRatePct}%
              </CardTitle>
              <Badge variant={computedSli.isBurningAboveTarget ? "destructive" : "secondary"}>
                {computedSli.burnRate}×
              </Badge>
            </div>
            <CardDescription>{t(UI_TEXT.burnRateLabel)}</CardDescription>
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
            <CardDescription>{t(UI_TEXT.sloLatencyLabel)}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-xl tabular-nums">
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
            </CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>{t(UI_TEXT.sloMerchantLabel)}</CardDescription>
            <CardTitle className="flex items-center gap-2 text-xl tabular-nums">
              {counterSli?.merchantSliPct ?? computedSli.sliSuccessPct}%
              <Badge variant="outline">{counterSli?.merchantId ?? activeScenario.service}</Badge>
            </CardTitle>
          </CardHeader>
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
