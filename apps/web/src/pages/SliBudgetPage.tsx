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

export function SliBudgetPage() {
  const { t, lang } = useLanguage()
  const { computedSli, exclusions, updateExclusions, services } = useOps()

  const chartData = [
    {
      name: lang === "bn" ? "ড্যাশবোর্ড" : "Dashboard",
      rate: computedSli.rawErrorRatePct,
    },
    {
      name: lang === "bn" ? "আসল ত্রুটি" : "Real Users",
      rate: computedSli.userVisibleErrorRatePct,
    },
  ]

  const chartConfig = {
    rate: {
      label: lang === "bn" ? "ত্রুটি (%)" : "Error (%)",
      color: "var(--chart-1)",
    },
  } satisfies ChartConfig

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.sliHeader)}</h1>
        <p className="text-sm text-muted-foreground">{t(UI_TEXT.sliSub)}</p>
      </div>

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

        {/* Chart */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">
                {t(UI_TEXT.dashboardErrorRate)}: {computedSli.rawErrorRatePct}% →{" "}
                {computedSli.userVisibleErrorRatePct}%
              </CardTitle>
              <Badge variant={computedSli.isBurningAboveTarget ? "destructive" : "secondary"}>
                {computedSli.burnRate}×
              </Badge>
            </div>
            <CardDescription>
              {t(UI_TEXT.burnRateLabel)} ({lang === "bn" ? "১ ঘন্টা / ৫ মিনিট" : "1h / 5m"})
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-44 w-full">
              <BarChart data={chartData}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} unit="%" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="rate" fill="var(--color-rate)" radius={6} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      {/* Simple Service Budget Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {lang === "bn" ? "সার্ভিস অনুযায়ী বাজেট" : "Service Budgets"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{lang === "bn" ? "সার্ভিস" : "Service"}</TableHead>
                <TableHead>{lang === "bn" ? "সফলতা" : "Success"}</TableHead>
                <TableHead>{lang === "bn" ? "বার্ন" : "Burn"}</TableHead>
                <TableHead>{lang === "bn" ? "বাজেট বাকি" : "Budget Left"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((svc) => (
                <TableRow key={svc.id}>
                  <TableCell className="font-medium">{svc.name}</TableCell>
                  <TableCell>{svc.currentSli}%</TableCell>
                  <TableCell>
                    <Badge variant={svc.burnRate >= 14 ? "destructive" : "secondary"}>
                      {svc.burnRate}×
                    </Badge>
                  </TableCell>
                  <TableCell className="w-44">
                    <div className="flex items-center gap-2">
                      <Progress value={svc.budgetRemainingPct} />
                      <span className="text-xs">{svc.budgetRemainingPct}%</span>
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
