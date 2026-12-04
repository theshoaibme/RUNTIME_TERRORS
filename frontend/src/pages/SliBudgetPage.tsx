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
  FieldDescription,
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
  const { activeScenario, computedSli, exclusions, updateExclusions, services } = useOps()

  const chartData = [
    {
      name: lang === "bn" ? "ড্যাশবোর্ড" : "Dashboard",
      rate: computedSli.rawErrorRatePct,
    },
    {
      name: lang === "bn" ? "গ্রাহকের আসল" : "User-Visible",
      rate: computedSli.userVisibleErrorRatePct,
    },
  ]

  const chartConfig = {
    rate: {
      label: lang === "bn" ? "ত্রুটির হার (%)" : "Error Rate (%)",
      color: "var(--chart-1)",
    },
  } satisfies ChartConfig

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t(UI_TEXT.sliHeader)}</CardTitle>
          <CardDescription>{t(UI_TEXT.sliSub)}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          {/* Left: Live Controls */}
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
                        <SelectItem value="99.9">99.9% (Strict)</SelectItem>
                        <SelectItem value="99.5">99.5% (Balanced)</SelectItem>
                        <SelectItem value="99">99.0% (Relaxed)</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    {lang === "bn"
                      ? "লক্ষ্য পরিবর্তন করলে সাথে সাথে বার্ন রেট বদলাবে।"
                      : "Changing the objective recomputes burn rate immediately."}
                  </FieldDescription>
                </Field>

                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="ex-canary">{t(UI_TEXT.excludeCanary)}</FieldLabel>
                    <FieldDescription>
                      {lang === "bn"
                        ? `বাদ দেওয়া হয়েছে: ${computedSli.removedCanary.toLocaleString()} রিকোয়েস্ট`
                        : `Removed: ${computedSli.removedCanary.toLocaleString()} requests`}
                    </FieldDescription>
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
                    <FieldDescription>
                      {lang === "bn"
                        ? `বাদ দেওয়া হয়েছে: ${computedSli.removedRateLimited.toLocaleString()} রিকোয়েস্ট`
                        : `Removed: ${computedSli.removedRateLimited.toLocaleString()} requests`}
                    </FieldDescription>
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
                    <FieldDescription>
                      {lang === "bn"
                        ? `বাদ দেওয়া হয়েছে: ${computedSli.removedRetries.toLocaleString()} রিকোয়েস্ট`
                        : `Removed: ${computedSli.removedRetries.toLocaleString()} requests`}
                    </FieldDescription>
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

          {/* Right: Live Comparison Chart & Metrics */}
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardDescription>{t(UI_TEXT.dashboardErrorRate)}</CardDescription>
                  <CardTitle className="text-2xl">{computedSli.rawErrorRatePct}%</CardTitle>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <CardDescription>{t(UI_TEXT.userVisibleErrorRate)}</CardDescription>
                  <CardTitle className="text-2xl">{computedSli.userVisibleErrorRatePct}%</CardTitle>
                </CardHeader>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{t(UI_TEXT.burnRateLabel)}</CardTitle>
                  <Badge variant={computedSli.isBurningAboveTarget ? "destructive" : "secondary"}>
                    {computedSli.burnRate}× (1h / 5m)
                  </Badge>
                </div>
                <CardDescription>
                  {lang === "bn"
                    ? `রিট্রাই অ্যামপ্লিফিকেশন: ${activeScenario.retryAmplification}× | সফলতা: ${computedSli.sliSuccessPct}%`
                    : `Retry amplification: ${activeScenario.retryAmplification}× | Success: ${computedSli.sliSuccessPct}%`}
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
        </CardContent>
      </Card>

      {/* Per-service 30-day error budget table */}
      <Card>
        <CardHeader>
          <CardTitle>
            {lang === "bn" ? "সব সার্ভিসের ৩০ দিনের বাজেট অবস্থা" : "30-Day Error Budget by Service"}
          </CardTitle>
          <CardDescription>
            {lang === "bn"
              ? "শুধুমাত্র মূল পথের (Edge Path) সার্ভিসগুলো গ্রাহকের বাজেট খরচ করে।"
              : "Only Edge Path services consume customer-facing error budget."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{lang === "bn" ? "সার্ভিস" : "Service"}</TableHead>
                <TableHead>{lang === "bn" ? "দায়িত্বশীল দল" : "Team"}</TableHead>
                <TableHead>{lang === "bn" ? "পথ" : "Path"}</TableHead>
                <TableHead>{lang === "bn" ? "সফলতা" : "Current SLI"}</TableHead>
                <TableHead>{lang === "bn" ? "বার্ন রেট" : "Burn Rate"}</TableHead>
                <TableHead>{lang === "bn" ? "বাকি বাজেট" : "Budget Left"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((svc) => (
                <TableRow key={svc.id}>
                  <TableCell className="font-medium">{svc.name}</TableCell>
                  <TableCell>{svc.team}</TableCell>
                  <TableCell>
                    <Badge variant={svc.onEdgePath ? "default" : "outline"}>
                      {svc.onEdgePath
                        ? lang === "bn"
                          ? "মূল পথ (Edge)"
                          : "Edge Path"
                        : lang === "bn"
                          ? "অভ্যন্তরীণ"
                          : "Off-Edge"}
                    </Badge>
                  </TableCell>
                  <TableCell>{svc.currentSli}%</TableCell>
                  <TableCell>
                    <Badge variant={svc.burnRate >= 14 ? "destructive" : "secondary"}>
                      {svc.burnRate}×
                    </Badge>
                  </TableCell>
                  <TableCell className="w-48">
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
