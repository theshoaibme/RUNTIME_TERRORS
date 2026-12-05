import { useCallback, useEffect, useMemo, useState } from "react"
import { RefreshCwIcon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { SCENARIO_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { API_BASE_URL } from "@/lib/api"
import { fetchUnifiedLogs } from "@/lib/backend-sync"
import type { LogCategory, UnifiedLogItem } from "@/types/ops"
import { LogDetailSheet } from "@/components/ops/LogDetailSheet"
import { LogsTerminalView } from "@/components/ops/LogsTerminalView"
import { RadialTrafficClockCard } from "@/components/ops/RadialCharts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TourTarget } from "@/components/ui/tour"

type CategoryTab = "all" | LogCategory
type LogViewMode = "terminal" | "table"

function formatTableTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso || "--:--:--"
  return d.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Dhaka",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

export function LogsPage() {
  const { lang, t } = useLanguage()
  const { backendConnected, activeScenario, alerts } = useOps()

  const [category, setCategory] = useState<CategoryTab>("all")
  const [level, setLevel] = useState("ALL")
  const [source, setSource] = useState("ALL")
  const [scenario, setScenario] = useState("ALL")
  const [query, setQuery] = useState("")
  const [liveEnabled, setLiveEnabled] = useState(true)
  const [paused, setPaused] = useState(false)
  const [viewMode, setViewMode] = useState<LogViewMode>("terminal")
  const [backendLogs, setBackendLogs] = useState<UnifiedLogItem[]>([])
  const [inspected, setInspected] = useState<UnifiedLogItem | null>(null)

  const loadLogs = useCallback(async () => {
    if (!backendConnected) return
    try {
      const res = await fetchUnifiedLogs({
        type: "all",
        scenario,
        limit: 300,
        lang,
      })
      if (!paused) {
        setBackendLogs(res.logs)
      }
    } catch {
      // ignore transient errors; fallback handles offline
    }
  }, [backendConnected, lang, paused, scenario])

  useEffect(() => {
    if (!backendConnected) return
    let cancelled = false
    fetchUnifiedLogs({
      type: "all",
      scenario,
      limit: 300,
      lang,
    })
      .then((res) => {
        if (!cancelled && !paused) {
          setBackendLogs(res.logs)
        }
      })
      .catch(() => {
        // ignore transient errors; fallback handles offline
      })
    const timer = setInterval(() => {
      if (!liveEnabled || paused) return
      fetchUnifiedLogs({
        type: "all",
        scenario,
        limit: 300,
        lang,
      })
        .then((res) => {
          if (!cancelled && !paused) {
            setBackendLogs(res.logs)
          }
        })
        .catch(() => {
          // ignore transient poll errors
        })
    }, 3000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [backendConnected, lang, liveEnabled, paused, scenario])

  useEffect(() => {
    if (!backendConnected || !liveEnabled || paused || typeof EventSource === "undefined") {
      return
    }
    const es = new EventSource(`${API_BASE_URL}/logs/stream`)
    es.addEventListener("unified_log", (evt) => {
      try {
        const entry = JSON.parse((evt as MessageEvent<string>).data) as UnifiedLogItem
        setBackendLogs((prev) => {
          if (prev.some((p) => p.id === entry.id)) return prev
          return [entry, ...prev].slice(0, 350)
        })
      } catch {
        // ignore malformed SSE frame
      }
    })
    return () => {
      es.close()
    }
  }, [backendConnected, liveEnabled, paused])

  const fallbackLogs = useMemo<UnifiedLogItem[]>(() => {
    const items: UnifiedLogItem[] = []
    for (const h of activeScenario.history) {
      items.push({
        id: h.id,
        category: h.actor.includes("worker") ? "worker" : "audit",
        timestamp: h.timestamp,
        level: h.eventType.includes("refused") || h.eventType.includes("escalated") ? "WARN" : "INFO",
        source: h.actor,
        eventType: h.eventType,
        message: t(h.note),
        incidentId: activeScenario.id,
        scenarioId: activeScenario.code,
      })
    }
    for (const step of activeScenario.trajectory) {
      items.push({
        id: `TRAJ-${step.step}-${step.tool}`,
        category: "agent",
        timestamp: activeScenario.history[0]?.timestamp ?? "",
        level: step.guardrailStatus === "blocked" ? "BLOCKED" : step.guardrailStatus === "warn" ? "WARN" : "INFO",
        source: step.tool,
        eventType: `step_${step.step}`,
        message: t(step.summary),
        incidentId: activeScenario.id,
        scenarioId: activeScenario.code,
        details: {
          arguments: step.arguments,
          guardrailCategory: step.guardrailCategory,
          durationMs: step.durationMs,
          tokens: step.tokens,
        },
      })
    }
    for (const al of alerts) {
      items.push({
        id: `AL-${al.id}`,
        category: "platform",
        timestamp: al.lastChangedAt,
        level: al.firing ? "WARN" : "INFO",
        source: "self-telemetry",
        eventType: al.firing ? "alert_firing" : "alert_clear",
        message: `${t(al.title)}: ${t(al.plainMeaning)}`,
        incidentId: al.id,
      })
    }
    return items
  }, [activeScenario, alerts, t])

  const allLogs = backendConnected ? backendLogs : fallbackLogs

  const availableSources = useMemo(() => {
    const set = new Set<string>()
    for (const item of allLogs) {
      if (item.source) set.add(item.source)
    }
    return Array.from(set).sort()
  }, [allLogs])

  const countsByCategory = useMemo(() => {
    const counts: Record<CategoryTab, number> = {
      all: allLogs.length,
      service: 0,
      worker: 0,
      audit: 0,
      agent: 0,
      platform: 0,
    }
    for (const item of allLogs) {
      counts[item.category] += 1
    }
    return counts
  }, [allLogs])

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allLogs.filter((item) => {
      if (category !== "all" && item.category !== category) return false
      if (level !== "ALL" && item.level !== level) return false
      if (source !== "ALL" && item.source !== source) return false
      if (scenario !== "ALL" && item.scenarioId && item.scenarioId !== scenario) return false
      if (!q) return true
      return (
        item.message.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.eventType.toLowerCase().includes(q) ||
        (item.incidentId?.toLowerCase().includes(q) ?? false) ||
        (item.traceId?.toLowerCase().includes(q) ?? false) ||
        (item.requestId?.toLowerCase().includes(q) ?? false) ||
        (item.responseFlags?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [allLogs, category, level, query, scenario, source])

  const scenarioCodes = Object.keys(SCENARIO_LABELS)
  const errorOrWarnCount = filteredLogs.filter((l) => l.level === "ERROR" || l.level === "BLOCKED" || l.level === "WARN").length
  const errorPct = filteredLogs.length > 0 ? Number(((errorOrWarnCount / filteredLogs.length) * 100).toFixed(1)) : 0

  const categoryLabels: Record<CategoryTab, string> = {
    all: t(UI_TEXT.logsTabAll),
    service: t(UI_TEXT.logsTabService),
    worker: t(UI_TEXT.logsTabWorker),
    audit: t(UI_TEXT.logsTabAudit),
    agent: t(UI_TEXT.logsTabAgent),
    platform: t(UI_TEXT.logsTabPlatform),
  }

  const radialSegments = useMemo(() => {
    if (category === "all") {
      const counts = { service: 0, worker: 0, audit: 0, agent: 0, platform: 0 }
      for (const item of filteredLogs) {
        if (item.category in counts) {
          counts[item.category as keyof typeof counts] += 1
        }
      }
      return [
        {
          id: "service",
          label: t(UI_TEXT.logsTabService),
          count: counts.service,
          color: "oklch(0.62 0.19 255)",
          colorClass: "bg-blue-500",
        },
        {
          id: "worker",
          label: t(UI_TEXT.logsTabWorker),
          count: counts.worker,
          color: "oklch(0.646 0.222 142.495)",
          colorClass: "bg-emerald-500",
        },
        {
          id: "audit",
          label: t(UI_TEXT.logsTabAudit),
          count: counts.audit,
          color: "oklch(0.62 0.21 275)",
          colorClass: "bg-indigo-500",
        },
        {
          id: "agent",
          label: t(UI_TEXT.logsTabAgent),
          count: counts.agent,
          color: "oklch(0.62 0.22 300)",
          colorClass: "bg-purple-500",
        },
        {
          id: "platform",
          label: t(UI_TEXT.logsTabPlatform),
          count: counts.platform,
          color: "oklch(0.75 0.16 70)",
          colorClass: "bg-amber-500",
        },
      ]
    }

    const levelCounts = { INFO: 0, WARN: 0, ERROR: 0, BLOCKED: 0 }
    for (const item of filteredLogs) {
      if (item.level in levelCounts) {
        levelCounts[item.level as keyof typeof levelCounts] += 1
      }
    }
    return [
      {
        id: "INFO",
        label: "INFO",
        count: levelCounts.INFO,
        color: "oklch(0.62 0.19 255)",
        colorClass: "bg-blue-500",
      },
      {
        id: "WARN",
        label: "WARN",
        count: levelCounts.WARN,
        color: "oklch(0.75 0.16 70)",
        colorClass: "bg-amber-500",
      },
      {
        id: "ERROR",
        label: "ERROR",
        count: levelCounts.ERROR,
        color: "oklch(0.62 0.22 25)",
        colorClass: "bg-red-500",
      },
      {
        id: "BLOCKED",
        label: "BLOCKED",
        count: levelCounts.BLOCKED,
        color: "oklch(0.62 0.22 300)",
        colorClass: "bg-purple-500",
      },
    ]
  }, [category, filteredLogs, t])

  return (
    <div className="animate-in fade-in duration-200 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.logsTitle)}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch
              id="logs-live-stream"
              checked={liveEnabled}
              onCheckedChange={setLiveEnabled}
            />
            <Label htmlFor="logs-live-stream" className="text-xs font-medium">
              {t(UI_TEXT.workerLiveStream)}
            </Label>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? t(UI_TEXT.workerResumeStream) : t(UI_TEXT.workerPauseStream)}
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label={t(UI_TEXT.logsRefreshBtn)}
            title={t(UI_TEXT.logsRefreshBtn)}
            onClick={() => void loadLogs()}
          >
            <RefreshCwIcon className="size-4" />
          </Button>
        </div>
      </div>

      {/* Category Tabs */}
      <Tabs value={category} onValueChange={(v) => setCategory(v as CategoryTab)} className="w-full min-w-0">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1.5 p-1">
          <TabsTrigger value="all" className="gap-2">
            <span>{t(UI_TEXT.logsTabAll)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {countsByCategory.all}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="service" className="gap-2">
            <span>{t(UI_TEXT.logsTabService)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {countsByCategory.service}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="worker" className="gap-2">
            <span>{t(UI_TEXT.logsTabWorker)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {countsByCategory.worker}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-2">
            <span>{t(UI_TEXT.logsTabAudit)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {countsByCategory.audit}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="agent" className="gap-2">
            <span>{t(UI_TEXT.logsTabAgent)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {countsByCategory.agent}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="platform" className="gap-2">
            <span>{t(UI_TEXT.logsTabPlatform)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {countsByCategory.platform}
            </Badge>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Radial Log Category Distribution */}
      <RadialTrafficClockCard
        title={category === "all" ? t(UI_TEXT.logsTitle) : `${t(UI_TEXT.logsTitle)} · ${categoryLabels[category]}`}
        centerLabel={categoryLabels[category]}
        badgeLabel={`${t(UI_TEXT.statWarnLabel)} / ERROR: ${errorPct}%`}
        totalRequests={filteredLogs.length}
        userVisibleErrorPct={errorPct}
        segments={radialSegments}
      />

      {/* Filterable Log Table */}
      <TourTarget tourId="logs-stream">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle className="text-base tabular-nums">
                {t(UI_TEXT.logsTitle)} ({filteredLogs.length})
              </CardTitle>
              <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as LogViewMode)}>
                <TabsList className="h-8 p-0.5">
                  <TabsTrigger value="terminal" className="h-7 px-2.5 text-xs">
                    {t(UI_TEXT.logsViewTerminal)}
                  </TabsTrigger>
                  <TabsTrigger value="table" className="h-7 px-2.5 text-xs">
                    {t(UI_TEXT.logsViewTable)}
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="w-56"
                placeholder={t(UI_TEXT.searchPlaceholder)}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Select value={level} onValueChange={(v) => v && setLevel(v)}>
                <SelectTrigger size="sm" className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">{t(UI_TEXT.logsLevelAll)}</SelectItem>
                    <SelectItem value="INFO">INFO</SelectItem>
                    <SelectItem value="WARN">WARN</SelectItem>
                    <SelectItem value="ERROR">ERROR</SelectItem>
                    <SelectItem value="BLOCKED">BLOCKED</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Select value={source} onValueChange={(v) => v && setSource(v)}>
                <SelectTrigger size="sm" className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">{t(UI_TEXT.logsSourceAll)}</SelectItem>
                    {availableSources.map((src) => (
                      <SelectItem key={src} value={src}>
                        {src}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Select value={scenario} onValueChange={(v) => v && setScenario(v)}>
                <SelectTrigger size="sm" className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">{t(UI_TEXT.logsScenarioAll)}</SelectItem>
                    {scenarioCodes.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {filteredLogs.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>{t(UI_TEXT.logsEmptyTitle)}</EmptyTitle>
                <EmptyDescription>{t(UI_TEXT.logsEmptyDesc)}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : viewMode === "terminal" ? (
            <LogsTerminalView
              logs={filteredLogs}
              liveEnabled={liveEnabled}
              paused={paused}
              onInspect={setInspected}
            />
          ) : (
            <Table containerClassName="max-h-[520px]" className="w-full table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24">{t(UI_TEXT.tableTime)}</TableHead>
                    <TableHead className="w-24">{t(UI_TEXT.logsColCategory)}</TableHead>
                    <TableHead className="w-24">{t(UI_TEXT.logsColLevel)}</TableHead>
                    <TableHead className="w-36">{t(UI_TEXT.logsColSource)}</TableHead>
                    <TableHead>{t(UI_TEXT.logsColMessage)}</TableHead>
                    <TableHead className="w-24 text-right">{t(UI_TEXT.inspectAction)}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((item) => {
                    const categoryStyle =
                      item.category === "service"
                        ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                        : item.category === "worker"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : item.category === "audit"
                            ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                            : item.category === "agent"
                              ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                              : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    const levelStyle =
                      item.level === "ERROR" || item.level === "BLOCKED"
                        ? "bg-red-500/15 text-red-600 dark:text-red-400"
                        : item.level === "WARN"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                    const rowAccent =
                      item.level === "ERROR" || item.level === "BLOCKED"
                        ? "bg-red-500/[0.03]"
                        : item.level === "WARN"
                          ? "bg-amber-500/[0.03]"
                          : undefined
                    return (
                      <TableRow key={item.id} className={rowAccent}>
                        <TableCell title={item.timestamp} className="truncate font-mono text-xs tabular-nums text-muted-foreground">
                          {formatTableTime(item.timestamp)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={categoryStyle}>
                            {item.category}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={levelStyle}>
                            {item.level}
                          </Badge>
                        </TableCell>
                        <TableCell className="truncate font-mono text-xs font-medium text-foreground">
                          {item.source}
                        </TableCell>
                        <TableCell className="min-w-0 whitespace-normal break-words text-sm">
                          <div className="flex flex-col gap-1.5">
                            <span>{item.message}</span>
                            {(item.traceId || item.responseFlags || item.incidentId) && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {item.incidentId && (
                                  <Badge variant="secondary" className="font-mono text-[11px] bg-primary/10 text-primary">
                                    {item.incidentId}
                                  </Badge>
                                )}
                                {item.responseFlags && (
                                  <Badge variant="secondary" className="font-mono text-[11px] bg-amber-500/10 text-amber-600 dark:text-amber-400">
                                    {item.responseFlags}
                                  </Badge>
                                )}
                                {item.traceId && (
                                  <Badge variant="secondary" className="font-mono text-[11px]">
                                    {item.traceId.slice(0, 12)}
                                  </Badge>
                                )}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setInspected(item)}
                          >
                            {t(UI_TEXT.inspectAction)}
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
          )}
        </CardContent>
      </Card>
      </TourTarget>

      <LogDetailSheet entry={inspected} onOpenChange={(open) => !open && setInspected(null)} />
    </div>
  )
}
