import { useMemo, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import {
  SparklineCapsuleBarsCard,
  SparklineDottedAreaCard,
  SparklineLollipopCard,
  SparklineSmoothAreaCard,
} from "@/components/ops/SparklineStats"
import { TourTarget } from "@/components/ui/tour"
import type { HistoryEvent } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

type AlertFilter = "all" | "firing" | "clear"
type HistoryActorFilter = "all" | "human" | "worker" | "agent"

export function AlertsHistoryPage() {
  const { t } = useLanguage()
  const { alerts, activeScenario } = useOps()

  const [alertFilter, setAlertFilter] = useState<AlertFilter>("all")
  const [actorFilter, setActorFilter] = useState<HistoryActorFilter>("all")
  const [query, setQuery] = useState("")
  const [inspected, setInspected] = useState<HistoryEvent | null>(null)

  const firingAlerts = alerts.filter((a) => a.firing).length
  const clearAlerts = alerts.length - firingAlerts
  const clearRatio = alerts.length > 0 ? Math.round((clearAlerts / alerts.length) * 100) : 100
  const workerEvents = activeScenario.history.filter((h) => h.actor.includes("worker")).length
  const humanEvents = activeScenario.history.length - workerEvents

  const filteredAlerts = useMemo(() => {
    if (alertFilter === "firing") return alerts.filter((a) => a.firing)
    if (alertFilter === "clear") return alerts.filter((a) => !a.firing)
    return alerts
  }, [alerts, alertFilter])

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase()
    return activeScenario.history.filter((evt) => {
      const actor = evt.actor.toLowerCase()
      if (actorFilter === "worker" && !actor.includes("worker")) return false
      if (actorFilter === "agent" && !actor.includes("agent")) return false
      if (actorFilter === "human" && (actor.includes("worker") || actor.includes("agent"))) {
        return false
      }
      if (!q) return true
      return (
        evt.eventType.toLowerCase().includes(q) ||
        t(evt.role).toLowerCase().includes(q) ||
        t(evt.note).toLowerCase().includes(q)
      )
    })
  }, [activeScenario.history, actorFilter, query, t])

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.navAlerts)}</h1>

      {/* Alerts & Audit KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SparklineDottedAreaCard
          id="alerts-clear"
          label={t(UI_TEXT.statAlertClearRatioLabel)}
          value={`${clearRatio}%`}
          footnote={`${clearAlerts}/${alerts.length}`}
          color={firingAlerts === 0 ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
          data={[
            { label: "T-3", val: 100 },
            { label: "T-2", val: clearRatio },
            { label: "T-1", val: clearRatio },
          ]}
          badge={{
            label: firingAlerts === 0 ? t(UI_TEXT.statusClear) : t(UI_TEXT.statusActive),
            tone: firingAlerts === 0 ? "healthy" : "critical",
          }}
        />
        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.statAlertsRatioLabel)}
          value={`${firingAlerts} / ${alerts.length}`}
          footnote={`${t(UI_TEXT.statusClear)}: ${clearAlerts}`}
          color={firingAlerts > 0 ? "oklch(0.62 0.22 25)" : "oklch(0.646 0.222 142.495)"}
          data={[
            { label: t(UI_TEXT.statusClear), val: clearAlerts },
            { label: t(UI_TEXT.statusActive), val: firingAlerts },
          ]}
          badge={{
            label: String(firingAlerts),
            tone: firingAlerts > 0 ? "critical" : "healthy",
          }}
        />
        <SparklineLollipopCard
          label={t(UI_TEXT.statAuditEventsLabel)}
          value={String(activeScenario.history.length)}
          calloutLeft={t(UI_TEXT.navWorkers)}
          calloutRight={`${workerEvents} / ${humanEvents}`}
          color="oklch(0.62 0.19 255)"
          points={[workerEvents, humanEvents, filteredHistory.length, activeScenario.history.length]}
          badge={{ label: activeScenario.code, tone: "neutral" }}
        />
        <SparklineSmoothAreaCard
          id="alerts-sev"
          label={t(UI_TEXT.kpiActiveIncidents)}
          value={activeScenario.severity}
          color={activeScenario.severity === "SEV-1" ? "oklch(0.62 0.22 25)" : "oklch(0.75 0.16 70)"}
          data={[
            { label: "T-3", val: Math.max(0, activeScenario.budgetConsumedPct - 5) },
            { label: "T-2", val: activeScenario.budgetConsumedPct },
            { label: "T-1", val: activeScenario.budgetConsumedPct },
          ]}
          badge={{
            label: activeScenario.code,
            tone: activeScenario.severity === "SEV-1" ? "critical" : "warning",
          }}
        />
      </div>

      {/* Unified Alert Rules Table (no duplicate lists) */}
      <TourTarget tourId="alerts-history">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-base">{t(UI_TEXT.obsAlertRulesTitle)}</CardTitle>
              <Tabs value={alertFilter} onValueChange={(v) => setAlertFilter(v as AlertFilter)}>
                <TabsList className="h-auto flex-wrap gap-1 p-1">
                  <TabsTrigger value="all" className="gap-1.5">
                    <span>{t(UI_TEXT.logsTabAll)}</span>
                    <Badge variant="secondary" className="tabular-nums">
                      {alerts.length}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="firing" className="gap-1.5">
                    <span>{t(UI_TEXT.statusFiring)}</span>
                    <Badge variant="secondary" className="tabular-nums">
                      {firingAlerts}
                    </Badge>
                  </TabsTrigger>
                  <TabsTrigger value="clear" className="gap-1.5">
                    <span>{t(UI_TEXT.statusClear)}</span>
                    <Badge variant="secondary" className="tabular-nums">
                      {clearAlerts}
                    </Badge>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {filteredAlerts.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>{t(UI_TEXT.noResultsTitle)}</EmptyTitle>
                  <EmptyDescription>{t(UI_TEXT.noResultsDesc)}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t(UI_TEXT.obsAlertRulesTitle)}</TableHead>
                    <TableHead>{t(UI_TEXT.alertWindowLabel)}</TableHead>
                    <TableHead>{t(UI_TEXT.alertSummaryLabel)}</TableHead>
                    <TableHead>{t(UI_TEXT.tableStatus)}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAlerts.map((al) => (
                    <TableRow key={al.id}>
                      <TableCell className="font-medium whitespace-nowrap">{t(al.title)}</TableCell>
                      <TableCell className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                        {al.window}
                      </TableCell>
                      <TableCell className="max-w-md whitespace-normal break-words text-sm text-muted-foreground">
                        {t(al.plainMeaning)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={al.firing ? "destructive" : "success"}>
                          {al.firing ? t(UI_TEXT.statusFiring) : t(UI_TEXT.statusClear)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </TourTarget>

      {/* Faceted Audit History Table + Slide-Over Inspector */}
      <TourTarget tourId="audit-timeline">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-base">{t(UI_TEXT.historyTitle)}</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Tabs
                  value={actorFilter}
                  onValueChange={(v) => setActorFilter(v as HistoryActorFilter)}
                >
                  <TabsList className="h-auto flex-wrap gap-1 p-1">
                    <TabsTrigger value="all">{t(UI_TEXT.logsTabAll)}</TabsTrigger>
                    <TabsTrigger value="human">{t(UI_TEXT.historyFilterHuman)}</TabsTrigger>
                    <TabsTrigger value="worker">{t(UI_TEXT.navWorkers)}</TabsTrigger>
                    <TabsTrigger value="agent">{t(UI_TEXT.logsTabAgent)}</TabsTrigger>
                  </TabsList>
                </Tabs>
                <Input
                  className="w-52"
                  placeholder={t(UI_TEXT.searchPlaceholder)}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {filteredHistory.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>{t(UI_TEXT.noResultsTitle)}</EmptyTitle>
                  <EmptyDescription>{t(UI_TEXT.noResultsDesc)}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t(UI_TEXT.tableTime)}</TableHead>
                    <TableHead>{t(UI_TEXT.tableWho)}</TableHead>
                    <TableHead>{t(UI_TEXT.tableWhat)}</TableHead>
                    <TableHead>{t(UI_TEXT.inspectAction)}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredHistory.map((evt) => (
                    <TableRow key={evt.id}>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {evt.timestamp}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{t(evt.role)}</Badge>
                      </TableCell>
                      <TableCell className="max-w-md whitespace-normal break-words text-sm">
                        {t(evt.note)}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setInspected(evt)}
                        >
                          {t(UI_TEXT.inspectAction)}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </TourTarget>

      <Sheet open={inspected !== null} onOpenChange={(o) => !o && setInspected(null)}>
        <SheetContent side="right">
          {inspected && (
            <>
              <SheetHeader>
                <Badge variant="outline" className="w-fit">
                  {inspected.eventType}
                </Badge>
                <SheetTitle>{t(inspected.role)}</SheetTitle>
                <SheetDescription className="font-mono text-xs">
                  {inspected.timestamp}
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-3 px-4 text-sm">
                <div className="rounded-lg bg-muted p-3">{t(inspected.note)}</div>
                <div className="text-xs text-muted-foreground font-mono">
                  {inspected.id} • {inspected.actor}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
