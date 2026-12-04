import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function ExclusionsBreakdown() {
  const { t } = useLanguage()
  const { activeScenario, exclusions, computedSli } = useOps()

  const backendExclusions = activeScenario.exclusionsApplied
  const findBackend = (idPart: string) =>
    backendExclusions?.find(
      (e) => e.ruleId.toLowerCase().includes(idPart) || e.ruleName.toLowerCase().includes(idPart)
    )

  const canaryItem = findBackend("canary")
  const rlItem = findBackend("rate") ?? findBackend("limit")
  const retryItem = findBackend("retr")

  const rows = [
    {
      id: "canary",
      name: t(UI_TEXT.excludeCanary),
      active: exclusions.excludeCanary,
      removed: canaryItem ? canaryItem.removedCount : computedSli.removedCanary,
      withoutPct: canaryItem
        ? Number((canaryItem.sliWithoutExclusion * 100).toFixed(2))
        : computedSli.sliWithoutCanaryPct,
    },
    {
      id: "ratelimit",
      name: t(UI_TEXT.excludeRateLimit),
      active: exclusions.excludeRateLimited,
      removed: rlItem ? rlItem.removedCount : computedSli.removedRateLimited,
      withoutPct: rlItem
        ? Number((rlItem.sliWithoutExclusion * 100).toFixed(2))
        : computedSli.sliWithoutRateLimitPct,
    },
    {
      id: "retries",
      name: t(UI_TEXT.excludeRetries),
      active: exclusions.excludeRetries,
      removed: retryItem ? retryItem.removedCount : computedSli.removedRetries,
      withoutPct: retryItem
        ? Number((retryItem.sliWithoutExclusion * 100).toFixed(2))
        : computedSli.sliWithoutRetriesPct,
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t(UI_TEXT.exclusionsTitle)}</CardTitle>
      </CardHeader>
      <CardContent className="w-full overflow-x-auto">
        <ScrollArea className="h-48 w-full">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t(UI_TEXT.ruleName)}</TableHead>
              <TableHead>{t(UI_TEXT.tableStatus)}</TableHead>
              <TableHead>{t(UI_TEXT.removedCount)}</TableHead>
              <TableHead>{t(UI_TEXT.sliWithoutRule)}</TableHead>
              <TableHead>{t(UI_TEXT.sliWithRule)}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.name}</TableCell>
                <TableCell>
                  <Badge
                    variant={r.active ? "secondary" : "outline"}
                    className={r.active ? STAT_TONE.healthy : undefined}
                  >
                    {r.active ? t(UI_TEXT.ruleActive) : t(UI_TEXT.ruleOff)}
                  </Badge>
                </TableCell>
                <TableCell className="tabular-nums">{r.removed.toLocaleString()}</TableCell>
                <TableCell className="tabular-nums">{r.withoutPct}%</TableCell>
                <TableCell className="tabular-nums font-medium">
                  {computedSli.sliSuccessPct}%
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
