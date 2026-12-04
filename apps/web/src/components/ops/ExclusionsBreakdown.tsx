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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function ExclusionsBreakdown() {
  const { t } = useLanguage()
  const { exclusions, computedSli } = useOps()

  const rows = [
    {
      id: "canary",
      name: t(UI_TEXT.excludeCanary),
      active: exclusions.excludeCanary,
      removed: computedSli.removedCanary,
      withoutPct: computedSli.sliWithoutCanaryPct,
    },
    {
      id: "ratelimit",
      name: t(UI_TEXT.excludeRateLimit),
      active: exclusions.excludeRateLimited,
      removed: computedSli.removedRateLimited,
      withoutPct: computedSli.sliWithoutRateLimitPct,
    },
    {
      id: "retries",
      name: t(UI_TEXT.excludeRetries),
      active: exclusions.excludeRetries,
      removed: computedSli.removedRetries,
      withoutPct: computedSli.sliWithoutRetriesPct,
    },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t(UI_TEXT.exclusionsTitle)}</CardTitle>
        <CardDescription>{t(UI_TEXT.exclusionsSub)}</CardDescription>
      </CardHeader>
      <CardContent>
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
                  <Badge variant={r.active ? "default" : "outline"}>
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
      </CardContent>
    </Card>
  )
}
