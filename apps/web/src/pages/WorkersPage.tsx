import { useCallback, useEffect, useMemo, useState } from "react"
import { PauseIcon, PlayIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { API_BASE_URL } from "@/lib/api"
import {
  fetchWorkerStatus,
  retryOutboxEntry,
  triggerWorkerTick,
} from "@/lib/backend-sync"
import { STAT_TONE } from "@/lib/status-styles"
import type {
  OutboxItem,
  UnifiedLogItem,
  WorkerLogItem,
  WorkerStatusSnapshot,
} from "@/types/ops"
import { LogDetailSheet } from "@/components/ops/LogDetailSheet"
import { SegmentedTickGaugeGrid } from "@/components/ops/RadialCharts"
import {
  SparklineCapsuleBarsCard,
  SparklineDottedAreaCard,
  SparklineLollipopCard,
  SparklineThresholdCard,
} from "@/components/ops/SparklineStats"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TourTarget } from "@/components/ui/tour"

function toUnifiedWorkerLog(item: WorkerLogItem): UnifiedLogItem {
  return {
    id: item.id,
    category: "worker",
    timestamp: item.timestamp,
    level: item.level,
    source: item.workerId,
    eventType: item.eventType,
    message: item.message,
    incidentId: item.incidentId,
    details: {
      actionId: item.actionId,
      outboxId: item.outboxId,
      ...(item.details ?? {}),
    },
  }
}

export function WorkersPage() {
  const { t } = useLanguage()
  const { backendConnected, degradedMode, activeScenario } = useOps()

  const [snapshot, setSnapshot] = useState<WorkerStatusSnapshot | null>(null)
  const [heartbeatSamples, setHeartbeatSamples] = useState<Array<{ label: string; val: number }>>([])
  const [liveLogs, setLiveLogs] = useState<WorkerLogItem[]>([])
  const [liveEnabled, setLiveEnabled] = useState(true)
  const [paused, setPaused] = useState(false)
  const [tickBusy, setTickBusy] = useState(false)

  const [logLevel, setLogLevel] = useState("ALL")
  const [eventType, setEventType] = useState("ALL")
  const [logQuery, setLogQuery] = useState("")

  const [outboxStatus, setOutboxStatus] = useState("ALL")
  const [outboxQuery, setOutboxQuery] = useState("")
  const [agentTasksOnly, setAgentTasksOnly] = useState(false)
  const [inspected, setInspected] = useState<UnifiedLogItem | null>(null)

  const refreshStatus = useCallback(async () => {
    if (!backendConnected) return
    try {
      const next = await fetchWorkerStatus()
      setSnapshot(next)
      const ageSec = Number((next.heartbeatAgeMs / 1000).toFixed(1))
      setHeartbeatSamples((prev) => [...prev.slice(-11), { label: `T-${prev.length + 1}`, val: ageSec }])
      if (!paused) {
        setLiveLogs(next.recentLogs)
      }
    } catch {
      // ignore transient poll errors; OpsContext tracks backendConnected
    }
  }, [backendConnected, paused])

  useEffect(() => {
    if (!backendConnected) return
    let cancelled = false
    fetchWorkerStatus()
      .then((next) => {
        if (cancelled) return
        setSnapshot(next)
        if (!paused) {
          setLiveLogs(next.recentLogs)
        }
      })
      .catch(() => {
        // ignore transient poll errors; OpsContext tracks backendConnected
      })
    return () => {
      cancelled = true
    }
  }, [backendConnected, paused])

  useEffect(() => {
    if (!backendConnected || !liveEnabled) return
    const timer = setInterval(() => {
      void refreshStatus()
    }, 3000)
    return () => clearInterval(timer)
  }, [backendConnected, liveEnabled, refreshStatus])

  useEffect(() => {
    if (!backendConnected || !liveEnabled || paused || typeof EventSource === "undefined") {
      return
    }
    const es = new EventSource(`${API_BASE_URL}/workers/logs/stream`)
    es.addEventListener("worker_log", (evt) => {
      try {
        const entry = JSON.parse((evt as MessageEvent<string>).data) as WorkerLogItem
        setLiveLogs((prev) => {
          if (prev.some((p) => p.id === entry.id)) return prev
          return [entry, ...prev].slice(0, 250)
        })
      } catch {
        // ignore malformed SSE frame
      }
    })
    return () => {
      es.close()
    }
  }, [backendConnected, liveEnabled, paused])

  const fallbackLogs = useMemo<WorkerLogItem[]>(() => {
    return activeScenario.history
      .filter((h) => h.actor.includes("worker") || h.eventType.includes("action"))
      .map((h) => ({
        id: h.id,
        workerId: h.actor || "worker-1",
        timestamp: h.timestamp,
        level: h.eventType.includes("refused") || h.eventType.includes("escalated") ? "WARN" : "INFO",
        eventType: h.eventType.includes("refused")
          ? "action_refused"
          : h.eventType.includes("escalated")
            ? "incident_escalated"
            : "action_executed",
        incidentId: activeScenario.id,
        message: t(h.note),
      }))
  }, [activeScenario.history, activeScenario.id, t])

  const allWorkerLogs = backendConnected ? liveLogs : fallbackLogs

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase()
    return allWorkerLogs.filter((item) => {
      if (logLevel !== "ALL" && item.level !== logLevel) return false
      if (eventType !== "ALL" && item.eventType !== eventType) return false
      if (!q) return true
      return (
        item.message.toLowerCase().includes(q) ||
        item.workerId.toLowerCase().includes(q) ||
        item.eventType.toLowerCase().includes(q) ||
        (item.incidentId?.toLowerCase().includes(q) ?? false) ||
        (item.actionId?.toLowerCase().includes(q) ?? false) ||
        (item.outboxId?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [allWorkerLogs, eventType, logLevel, logQuery])

  const filteredOutbox = useMemo<OutboxItem[]>(() => {
    const items = snapshot?.outbox ?? []
    const q = outboxQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (outboxStatus !== "ALL" && item.status !== outboxStatus) return false
      if (agentTasksOnly && !item.incidentId && !item.actionId) return false
      if (!q) return true
      return (
        item.id.toLowerCase().includes(q) ||
        item.incidentId.toLowerCase().includes(q) ||
        item.actionId.toLowerCase().includes(q) ||
        item.idempotencyKey.toLowerCase().includes(q)
      )
    })
  }, [agentTasksOnly, outboxQuery, outboxStatus, snapshot?.outbox])

  const handleRunTick = async () => {
    if (!backendConnected || degradedMode || tickBusy) return
    setTickBusy(true)
    try {
      await triggerWorkerTick()
      await refreshStatus()
    } finally {
      setTickBusy(false)
    }
  }

  const handleRetryOutbox = async (id: string) => {
    if (!backendConnected || degradedMode) return
    await retryOutboxEntry(id)
    await refreshStatus()
  }

  const counts = snapshot?.counts ?? { queued: 0, processing: 0, completed: 0, failed: 0 }
  const isHealthy = snapshot ? snapshot.healthy : true
  const heartbeatAgeSec = snapshot ? (snapshot.heartbeatAgeMs / 1000).toFixed(1) : "0.0"

  return (
    <div className="animate-in fade-in duration-200 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl font-semibold tracking-tight">{t(UI_TEXT.workersTitle)}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pr-1">
            <Switch
              id="worker-live-stream"
              checked={liveEnabled}
              onCheckedChange={setLiveEnabled}
            />
            <Label htmlFor="worker-live-stream" className="text-xs font-medium">
              {t(UI_TEXT.workerLiveShort)}
            </Label>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? <PlayIcon data-icon="inline-start" /> : <PauseIcon data-icon="inline-start" />}
            {paused ? t(UI_TEXT.workerResumeStream) : t(UI_TEXT.workerPauseStream)}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setLiveLogs([])}
          >
            <Trash2Icon data-icon="inline-start" />
            {t(UI_TEXT.workerClearShort)}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!backendConnected || degradedMode || tickBusy}
            onClick={() => void handleRunTick()}
          >
            <RefreshCwIcon data-icon="inline-start" className={tickBusy ? "animate-spin" : undefined} />
            {t(UI_TEXT.workerPollShort)}
          </Button>
        </div>
      </div>

      {/* ReUI Sparkline Worker KPI Cards */}
      <TourTarget tourId="workers-status" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SparklineThresholdCard
          id="worker-hb"
          label={t(UI_TEXT.workerHealthLabel)}
          value={`${heartbeatAgeSec}s`}
          threshold={(snapshot?.stallThresholdMs ?? 15000) / 1000}
          color={isHealthy ? "oklch(0.646 0.222 142.495)" : "oklch(0.62 0.22 25)"}
          data={
            heartbeatSamples.length >= 2
              ? heartbeatSamples
              : [
                  { label: "T-1", val: Number(heartbeatAgeSec) },
                  { label: "Now", val: Number(heartbeatAgeSec) },
                ]
          }
          badge={{
            label: isHealthy ? t(UI_TEXT.workerHealthyBadge) : t(UI_TEXT.workerStalledBadge),
            tone: isHealthy ? "healthy" : "critical",
            pulse: isHealthy,
          }}
        />

        <SparklineCapsuleBarsCard
          label={t(UI_TEXT.workerQueueDepth)}
          value={String(counts.queued + counts.processing)}
          footnote={`${t(UI_TEXT.statQueuedLabel)}: ${counts.queued}`}
          color={counts.queued > 0 ? "oklch(0.75 0.16 70)" : "oklch(0.646 0.222 142.495)"}
          data={[
            { label: t(UI_TEXT.statQueuedLabel), val: counts.queued },
            { label: t(UI_TEXT.statProcessingLabel), val: counts.processing },
            { label: t(UI_TEXT.statCompletedLabel), val: counts.completed },
            { label: t(UI_TEXT.statFailedLabel), val: counts.failed },
          ]}
          badge={{
            label: String(counts.queued + counts.processing),
            tone: counts.queued > 0 ? "warning" : "healthy",
          }}
        />

        <SparklineLollipopCard
          label={t(UI_TEXT.workerExecutionsLabel)}
          value={`${counts.completed} / ${counts.failed}`}
          calloutLeft={t(UI_TEXT.workerTabLogs)}
          calloutRight={String(filteredLogs.length)}
          color={counts.failed > 0 ? "oklch(0.62 0.22 25)" : "oklch(0.646 0.222 142.495)"}
          points={[
            Math.max(1, counts.completed - 2),
            Math.max(1, counts.completed - 1),
            counts.completed,
            counts.failed,
            filteredLogs.length,
          ]}
          badge={{
            label: `${counts.failed} ${t(UI_TEXT.statFailedLabel)}`,
            tone: counts.failed > 0 ? "critical" : "healthy",
          }}
        />

        <SparklineDottedAreaCard
          id="worker-reverts"
          label={t(UI_TEXT.statRevertsLabel)}
          value={String(snapshot?.selfHealReverts ?? 0)}
          footnote={`${snapshot?.pollIntervalMs ?? 1000}ms`}
          color={(snapshot?.selfHealReverts ?? 0) > 0 ? "oklch(0.62 0.22 25)" : "oklch(0.62 0.19 255)"}
          data={[
            { label: t(UI_TEXT.workerTabLogs), val: filteredLogs.length },
            { label: t(UI_TEXT.statCompletedLabel), val: counts.completed },
            { label: t(UI_TEXT.statQueuedLabel), val: counts.queued },
            { label: t(UI_TEXT.statRevertsLabel), val: snapshot?.selfHealReverts ?? 0 },
          ]}
          badge={{
            label: (snapshot?.selfHealReverts ?? 0) > 0 ? t(UI_TEXT.statusActive) : t(UI_TEXT.statusClear),
            tone: (snapshot?.selfHealReverts ?? 0) > 0 ? "critical" : "healthy",
          }}
        />
      </TourTarget>

      {/* 48-Tick Segmented Radial Gauges */}
      <SegmentedTickGaugeGrid
        title={t(UI_TEXT.radialGaugeGridTitle)}
        items={[
          {
            id: "hb-health",
            label: t(UI_TEXT.workerHealthLabel),
            percent: isHealthy
              ? Math.max(25, 100 - ((snapshot?.heartbeatAgeMs ?? 0) / Math.max(1, snapshot?.stallThresholdMs ?? 15000)) * 60)
              : 15,
            primaryValue: `${heartbeatAgeSec}s`,
            deltaLabel: isHealthy ? t(UI_TEXT.workerHealthyBadge) : t(UI_TEXT.workerStalledBadge),
            tone: isHealthy ? "healthy" : "critical",
            latestValue: `${heartbeatAgeSec}s`,
            limitValue: `${((snapshot?.stallThresholdMs ?? 15000) / 1000).toFixed(0)}s`,
            alertLabel: isHealthy ? t(UI_TEXT.statusClear) : t(UI_TEXT.statusActive),
          },
          {
            id: "outbox-success",
            label: t(UI_TEXT.workerExecutionsLabel),
            percent:
              counts.completed + counts.failed > 0
                ? (counts.completed / (counts.completed + counts.failed)) * 100
                : 100,
            primaryValue: `${counts.completed}/${counts.completed + counts.failed}`,
            deltaLabel: `${counts.failed} ${t(UI_TEXT.statFailedLabel)}`,
            tone: counts.failed > 0 ? "warning" : "healthy",
            latestValue: String(counts.completed),
            limitValue: "0 err",
            alertLabel: String(counts.failed),
          },
          {
            id: "queue-capacity",
            label: t(UI_TEXT.workerQueueDepth),
            percent: Math.max(0, 100 - Math.min(100, (counts.queued + counts.processing) * 10)),
            primaryValue: String(counts.queued + counts.processing),
            deltaLabel: `${counts.queued} ${t(UI_TEXT.statQueuedLabel)}`,
            tone: counts.queued > 3 ? "warning" : "healthy",
            latestValue: String(counts.queued),
            limitValue: `${((snapshot?.maxQueueAgeMs ?? 30000) / 1000).toFixed(0)}s`,
            alertLabel: String(counts.processing),
          },
          {
            id: "self-heal",
            label: t(UI_TEXT.statRevertsLabel),
            percent: Math.max(10, 100 - (snapshot?.selfHealReverts ?? 0) * 25),
            primaryValue: String(snapshot?.selfHealReverts ?? 0),
            deltaLabel: (snapshot?.selfHealReverts ?? 0) > 0 ? t(UI_TEXT.statusActive) : t(UI_TEXT.statusClear),
            tone: (snapshot?.selfHealReverts ?? 0) > 0 ? "critical" : "healthy",
            latestValue: String(snapshot?.selfHealReverts ?? 0),
            limitValue: "0",
            alertLabel: String(filteredLogs.length),
          },
        ]}
      />

      {/* Tabbed Worker Logs & Outbox Queue */}
      <Tabs defaultValue="logs" className="flex flex-col gap-4">
        <TabsList className="w-fit">
          <TabsTrigger value="logs" className="gap-2">
            <span>{t(UI_TEXT.workerTabLogs)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {filteredLogs.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="outbox" className="gap-2">
            <span>{t(UI_TEXT.workerTabOutbox)}</span>
            <Badge variant="secondary" className="tabular-nums">
              {filteredOutbox.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="logs" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="text-base">{t(UI_TEXT.workerTabLogs)}</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="w-56"
                    placeholder={t(UI_TEXT.searchPlaceholder)}
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                  />
                  <Select value={logLevel} onValueChange={(v) => v && setLogLevel(v)}>
                    <SelectTrigger size="sm" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">{t(UI_TEXT.logsLevelAll)}</SelectItem>
                        <SelectItem value="INFO">INFO</SelectItem>
                        <SelectItem value="WARN">WARN</SelectItem>
                        <SelectItem value="ERROR">ERROR</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <Select value={eventType} onValueChange={(v) => v && setEventType(v)}>
                    <SelectTrigger size="sm" className="w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">{t(UI_TEXT.workerEventAll)}</SelectItem>
                        <SelectItem value="heartbeat">heartbeat</SelectItem>
                        <SelectItem value="outbox_claimed">outbox_claimed</SelectItem>
                        <SelectItem value="action_executed">action_executed</SelectItem>
                        <SelectItem value="action_refused">action_refused</SelectItem>
                        <SelectItem value="self_heal_revert">self_heal_revert</SelectItem>
                        <SelectItem value="incident_escalated">incident_escalated</SelectItem>
                        <SelectItem value="outbox_failed">outbox_failed</SelectItem>
                        <SelectItem value="outbox_retried">outbox_retried</SelectItem>
                        <SelectItem value="outbox_deferred_store_unavailable">outbox_deferred_store_unavailable</SelectItem>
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
                    <EmptyTitle>{t(UI_TEXT.workerLogsEmptyTitle)}</EmptyTitle>
                    <EmptyDescription>{t(UI_TEXT.workerLogsEmptyDesc)}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Table containerClassName="max-h-[460px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t(UI_TEXT.tableTime)}</TableHead>
                        <TableHead>{t(UI_TEXT.logsColLevel)}</TableHead>
                        <TableHead>{t(UI_TEXT.logsFieldEventType)}</TableHead>
                        <TableHead>{t(UI_TEXT.workerColIncident)}</TableHead>
                        <TableHead>{t(UI_TEXT.logsColMessage)}</TableHead>
                        <TableHead>{t(UI_TEXT.inspectAction)}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredLogs.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-mono text-xs whitespace-nowrap tabular-nums">
                            {item.timestamp}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                item.level === "ERROR"
                                  ? "destructive"
                                  : item.level === "WARN"
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {item.level}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs whitespace-nowrap">
                            {item.eventType}
                          </TableCell>
                          <TableCell className="font-mono text-xs whitespace-nowrap">
                            {item.incidentId ?? "—"}
                          </TableCell>
                          <TableCell className="max-w-md whitespace-normal break-words text-sm">
                            {item.message}
                          </TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setInspected(toUnifiedWorkerLog(item))}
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
        </TabsContent>

        <TabsContent value="outbox" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="text-base">{t(UI_TEXT.workerTabOutbox)}</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="w-56"
                    placeholder={t(UI_TEXT.searchPlaceholder)}
                    value={outboxQuery}
                    onChange={(e) => setOutboxQuery(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant={agentTasksOnly ? "default" : "outline"}
                    onClick={() => setAgentTasksOnly((prev) => !prev)}
                  >
                    {t(UI_TEXT.workerFilterAgentTasks)}
                  </Button>
                  <Select value={outboxStatus} onValueChange={(v) => v && setOutboxStatus(v)}>
                    <SelectTrigger size="sm" className="w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">{t(UI_TEXT.logsLevelAll)}</SelectItem>
                        <SelectItem value="queued">queued</SelectItem>
                        <SelectItem value="processing">processing</SelectItem>
                        <SelectItem value="completed">completed</SelectItem>
                        <SelectItem value="failed">failed</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {filteredOutbox.length === 0 ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>{t(UI_TEXT.workerOutboxEmptyTitle)}</EmptyTitle>
                    <EmptyDescription>{t(UI_TEXT.workerOutboxEmptyDesc)}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t(UI_TEXT.workerColOutboxId)}</TableHead>
                      <TableHead>{t(UI_TEXT.workerColIncident)}</TableHead>
                      <TableHead>{t(UI_TEXT.workerColStatus)}</TableHead>
                      <TableHead>{t(UI_TEXT.workerColAttempts)}</TableHead>
                      <TableHead>{t(UI_TEXT.workerColUpdated)}</TableHead>
                      <TableHead>{t(UI_TEXT.inspectAction)}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOutbox.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          {entry.id}
                        </TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span>{entry.incidentId} / {entry.actionId}</span>
                            {entry.incidentId && (
                              <Badge variant="secondary" className="text-[10px]">
                                {t(UI_TEXT.workerAgentTaskBadge)}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={entry.status === "failed" ? "destructive" : "secondary"}
                            className={entry.status === "completed" ? STAT_TONE.healthy : undefined}
                          >
                            {entry.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {entry.attempts}
                        </TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap tabular-nums">
                          {entry.updatedAt}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {entry.status === "failed" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={degradedMode}
                                onClick={() => void handleRetryOutbox(entry.id)}
                              >
                                {t(UI_TEXT.workerRetryBtn)}
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setInspected({
                                  id: entry.id,
                                  category: "worker",
                                  timestamp: entry.updatedAt,
                                  level: entry.status === "failed" ? "ERROR" : "INFO",
                                  source: "outbox",
                                  eventType: `outbox_${entry.status}`,
                                  message: `Idempotency key: ${entry.idempotencyKey}`,
                                  incidentId: entry.incidentId,
                                  details: entry.payload,
                                })
                              }
                            >
                              {t(UI_TEXT.inspectAction)}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LogDetailSheet entry={inspected} onOpenChange={(open) => !open && setInspected(null)} />
    </div>
  )
}
