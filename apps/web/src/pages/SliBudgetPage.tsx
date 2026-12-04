import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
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

export function SliBudgetPage() {
  const { t } = useLanguage()
  const { computedSli, exclusions, updateExclusions, services } = useOps()

  const chartData = [
    {
      name: t(UI_TEXT.dashboardErrorRate),
      rate: computedSli.rawErrorRatePct,
    },
    {
      name: t(UI_TEXT.userVisibleErrorRate),
      rate: computedSli.userVisibleErrorRatePct,
    },
  ]

  const windowData = [
    {
      name: t(UI_TEXT.longWindowLabel),
      rate: computedSli.burnRate,
    },
    {
      name: t(UI_TEXT.shortWindowLabel),
      rate: Number((computedSli.burnRate * 1.1).toFixed(1)),
    },
  ]

  const errChartConfig = {
    rate: {
      label: "%",
      color: "var(--chart-4)",
    },
  } satisfies ChartConfig

  const burnChartConfig = {
    rate: {
      label: "×",
      color: "var(--chart-3)",
    },
  } satisfies ChartConfig

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.sliHeader)}</h1>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Controls */}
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
                  onCheckedChange={(checked) => updateExclusions({ excludeRetries: checked })}
                />
              </Field>
            </FieldGroup>
          </CardContent>
        </Card>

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
            <ChartContainer config={errChartConfig} className="h-44 w-full">
              <BarChart data={chartData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} unit="%" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar isAnimationActive={false} dataKey="rate" fill="var(--color-rate)" radius={6} />
              </BarChart>
            </ChartContainer>
            <ChartContainer config={burnChartConfig} className="h-44 w-full">
              <BarChart data={windowData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} unit="×" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar isAnimationActive={false} dataKey="rate" fill="var(--color-rate)" radius={6} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      {/* Exclusions Breakdown Table */}
      <ExclusionsBreakdown />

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
                    <Badge variant={svc.burnRate >= 14 ? "destructive" : "success"}>
                      {svc.burnRate}×
                    </Badge>
                  </TableCell>
                  <TableCell className="w-44">
                    <div className="flex items-center gap-2">
                      <Progress
                        value={svc.budgetRemainingPct}
                        variant={
                          svc.budgetRemainingPct >= 75
                            ? "success"
                            : svc.budgetRemainingPct >= 45
                              ? "warning"
                              : "destructive"
                        }
                      />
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
