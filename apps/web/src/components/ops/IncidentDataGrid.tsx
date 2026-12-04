import { useMemo, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import type { ScenarioIncident } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

export function IncidentDataGrid() {
  const { t } = useLanguage()
  const { scenarios, activeScenarioId, setActiveScenarioId } = useOps()

  const [query, setQuery] = useState("")
  const [severityFilter, setSeverityFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [inspected, setInspected] = useState<ScenarioIncident | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return scenarios.filter((sc) => {
      if (severityFilter !== "ALL" && sc.severity !== severityFilter) return false
      if (statusFilter !== "ALL" && sc.status !== statusFilter) return false
      if (!q) return true
      return (
        sc.id.toLowerCase().includes(q) ||
        sc.service.toLowerCase().includes(q) ||
        t(sc.title).toLowerCase().includes(q)
      )
    })
  }, [scenarios, query, severityFilter, statusFilter, t])

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">{t(UI_TEXT.incidentDirectoryTitle)}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-44"
              placeholder={t(UI_TEXT.searchPlaceholder)}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Select value={severityFilter} onValueChange={(v) => v && setSeverityFilter(v)}>
              <SelectTrigger className="w-36">
                <SelectValue>
                  {severityFilter === "ALL" ? t(UI_TEXT.filterAllSeverity) : severityFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">{t(UI_TEXT.filterAllSeverity)}</SelectItem>
                  <SelectItem value="SEV-1">SEV-1</SelectItem>
                  <SelectItem value="SEV-2">SEV-2</SelectItem>
                  <SelectItem value="SEV-3">SEV-3</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={(v) => v && setStatusFilter(v)}>
              <SelectTrigger className="w-40">
                <SelectValue>
                  {statusFilter === "ALL"
                    ? t(UI_TEXT.filterAllStatus)
                    : t(STATUS_LABELS[statusFilter as ScenarioIncident["status"]])}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="ALL">{t(UI_TEXT.filterAllStatus)}</SelectItem>
                  <SelectItem value="AWAITING_APPROVAL">
                    {t(STATUS_LABELS.AWAITING_APPROVAL)}
                  </SelectItem>
                  <SelectItem value="ATTRIBUTED">{t(STATUS_LABELS.ATTRIBUTED)}</SelectItem>
                  <SelectItem value="NEEDS_REVIEW">{t(STATUS_LABELS.NEEDS_REVIEW)}</SelectItem>
                  <SelectItem value="ESCALATED">{t(STATUS_LABELS.ESCALATED)}</SelectItem>
                  <SelectItem value="RESOLVED">{t(STATUS_LABELS.RESOLVED)}</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {filtered.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t(UI_TEXT.noResultsTitle)}</EmptyTitle>
              <EmptyDescription>{t(UI_TEXT.noResultsDesc)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ScrollArea className="h-72 w-full">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(UI_TEXT.tableService)}</TableHead>
                <TableHead>{t(UI_TEXT.tableSeverity)}</TableHead>
                <TableHead>{t(UI_TEXT.tableStatus)}</TableHead>
                <TableHead>{t(UI_TEXT.tableBudgetLeft)}</TableHead>
                <TableHead>{t(UI_TEXT.inspectAction)}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((sc) => {
                const isActive = sc.id === activeScenarioId
                return (
                  <TableRow key={sc.id} data-state={isActive ? "selected" : undefined}>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">{t(sc.title)}</span>
                        <span className="text-xs text-muted-foreground">{sc.service}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={sc.severity === "SEV-1" ? "destructive" : "secondary"}>
                        {sc.severity}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{t(STATUS_LABELS[sc.status])}</Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">{sc.budgetRemainingPct}%</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setInspected(sc)}
                        >
                          {t(UI_TEXT.inspectAction)}
                        </Button>
                        <Button
                          size="sm"
                          variant={isActive ? "secondary" : "default"}
                          disabled={isActive}
                          onClick={() => setActiveScenarioId(sc.id)}
                        >
                          {t(UI_TEXT.openCaseAction)}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          </ScrollArea>
        )}
      </CardContent>

      {/* Slide-over Inspector Sheet */}
      <Sheet open={inspected !== null} onOpenChange={(o) => !o && setInspected(null)}>
        <SheetContent side="right">
          {inspected && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <Badge variant={inspected.severity === "SEV-1" ? "destructive" : "secondary"}>
                    {inspected.severity}
                  </Badge>
                  <Badge variant="outline">{t(STATUS_LABELS[inspected.status])}</Badge>
                </div>
                <SheetTitle>{t(inspected.title)}</SheetTitle>
                <SheetDescription>{t(inspected.plainSummary)}</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-4 px-4 text-sm">
                <div className="flex flex-col gap-1 rounded-lg bg-muted p-3">
                  <span className="text-xs text-muted-foreground">{t(UI_TEXT.q2Title)}</span>
                  <span className="font-medium">
                    {inspected.attribution.objectKind}/{inspected.attribution.objectName}
                  </span>
                  <span className="font-mono text-xs">
                    {inspected.attribution.field}: {inspected.attribution.previousValue} →{" "}
                    {inspected.attribution.currentValue}
                  </span>
                </div>
                <div className="flex flex-col gap-1 rounded-lg bg-muted p-3">
                  <span className="text-xs text-muted-foreground">{t(UI_TEXT.tableBudgetLeft)}</span>
                  <span className="font-medium tabular-nums">
                    {inspected.budgetRemainingPct}%
                  </span>
                </div>
              </div>
              <SheetFooter>
                <Button
                  className="w-full"
                  onClick={() => {
                    setActiveScenarioId(inspected.id)
                    setInspected(null)
                  }}
                >
                  {t(UI_TEXT.openCaseAction)}
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </Card>
  )
}
