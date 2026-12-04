import { useMemo, useState } from "react"
import { BellRingIcon, CheckCircle2Icon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { STAT_TONE } from "@/lib/status-styles"
import { TourTarget } from "@/components/ui/tour"
import type { HistoryEvent } from "@/types/ops"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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

export function AlertsHistoryPage() {
  const { t } = useLanguage()
  const { alerts, activeScenario } = useOps()

  const [query, setQuery] = useState("")
  const [inspected, setInspected] = useState<HistoryEvent | null>(null)

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return activeScenario.history
    return activeScenario.history.filter(
      (evt) =>
        evt.eventType.toLowerCase().includes(q) ||
        t(evt.role).toLowerCase().includes(q) ||
        t(evt.note).toLowerCase().includes(q)
    )
  }, [activeScenario.history, query, t])

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.alertsTitle)}</h1>

      {/* 3 Clean Alerts */}
      <TourTarget tourId="alerts-history" className="grid gap-4 md:grid-cols-3">
        {alerts.map((al) => (
          <Alert key={al.id} variant={al.firing ? "destructive" : "default"}>
            {al.firing ? <BellRingIcon /> : <CheckCircle2Icon />}
            <AlertTitle className="flex items-center justify-between gap-2">
              <span>{t(al.title)}</span>
              <Badge
                variant={al.firing ? "destructive" : "secondary"}
                className={al.firing ? undefined : STAT_TONE.healthy}
              >
                {al.firing ? t(UI_TEXT.statusActive) : t(UI_TEXT.statusClear)}
              </Badge>
            </AlertTitle>
            <AlertDescription>{t(al.plainMeaning)}</AlertDescription>
          </Alert>
        ))}
      </TourTarget>

      {/* Faceted Audit History Table + Slide-Over Inspector */}
      <TourTarget tourId="audit-timeline">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-base">{t(UI_TEXT.historyTitle)}</CardTitle>
            <Input
              className="w-52"
              placeholder={t(UI_TEXT.searchPlaceholder)}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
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
