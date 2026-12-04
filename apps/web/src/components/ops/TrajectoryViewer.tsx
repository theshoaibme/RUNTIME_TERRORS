import { Fragment, useMemo, useRef, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { STAT_TONE } from "@/lib/status-styles"
import { UI_TEXT } from "@/i18n/translations"
import { apiFetch } from "@/lib/api"
import type { AgentTrajectoryStep } from "@/types/ops"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

type VerdictFilter = "all" | "pass" | "warn" | "blocked"

interface BackendTrajectoryRaw {
  stepNumber: number
  tool: string
  arguments?: Record<string, unknown>
  resultSummary: string
  durationMs: number
  tokensUsed: number
  guardrailDecisions?: Array<{ layer: string; allowed: boolean }>
}

interface TrajectoryViewerProps {
  steps: AgentTrajectoryStep[]
  incidentId?: string
  backendConnected?: boolean
}

export function TrajectoryViewer({
  steps,
  incidentId,
  backendConnected,
}: TrajectoryViewerProps) {
  const { t } = useLanguage()
  const [filter, setFilter] = useState<VerdictFilter>("all")
  const [query, setQuery] = useState("")
  const [expandedStep, setExpandedStep] = useState<number | null>(null)
  const [extraSteps, setExtraSteps] = useState<AgentTrajectoryStep[]>([])
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const mergedSteps = useMemo(() => {
    const byStep = new Map<number, AgentTrajectoryStep>()
    for (const s of steps) byStep.set(s.step, s)
    for (const s of extraSteps) {
      if (!byStep.has(s.step)) byStep.set(s.step, s)
    }
    return Array.from(byStep.values()).sort((a, b) => a.step - b.step)
  }, [steps, extraSteps])

  const counts = useMemo(() => {
    let pass = 0
    let warn = 0
    let blocked = 0
    for (const s of mergedSteps) {
      if (s.guardrailStatus === "pass") pass++
      else if (s.guardrailStatus === "warn") warn++
      else if (s.guardrailStatus === "blocked") blocked++
    }
    return { all: mergedSteps.length, pass, warn, blocked }
  }, [mergedSteps])

  const filteredSteps = useMemo(() => {
    const q = query.trim().toLowerCase()
    return mergedSteps.filter((s) => {
      if (filter !== "all" && s.guardrailStatus !== filter) return false
      if (!q) return true
      return (
        s.tool.toLowerCase().includes(q) ||
        t(s.summary).toLowerCase().includes(q) ||
        s.arguments.toLowerCase().includes(q)
      )
    })
  }, [mergedSteps, filter, query, t])

  const fetchMoreFromBackend = async () => {
    if (!backendConnected || !incidentId || incidentId === "NONE" || loadingMore || !hasMore) {
      return
    }
    setLoadingMore(true)
    try {
      const res = await apiFetch<{
        trajectory: BackendTrajectoryRaw[]
        hasMore?: boolean
      }>(`/incidents/${encodeURIComponent(incidentId)}/agent/trajectory?offset=${mergedSteps.length}&limit=25`)
      const mapped: BackendTrajectoryRaw[] = res.trajectory ?? []
      if (mapped.length > 0) {
        setExtraSteps((prev) => [
          ...prev,
          ...mapped.map((st) => {
            const decisions = st.guardrailDecisions ?? []
            const firstDecision = decisions.find((g) => !g.allowed) ?? decisions[0]
            const allowed = decisions.every((g) => g.allowed)
            return {
              step: st.stepNumber,
              tool: st.tool,
              arguments: JSON.stringify(st.arguments ?? {}),
              summary: { bn: st.resultSummary, en: st.resultSummary },
              guardrailCategory: (firstDecision?.layer ?? "Policy") as AgentTrajectoryStep["guardrailCategory"],
              guardrailVerdicts: decisions.map((d) => ({ layer: d.layer, allowed: d.allowed })),
              guardrail: { bn: allowed ? "পাস" : "ব্লক", en: allowed ? "PASS" : "BLOCKED" },
              guardrailStatus: allowed ? ("pass" as const) : ("blocked" as const),
              durationMs: st.durationMs,
              tokens: st.tokensUsed,
            }
          }),
        ])
      }
      setHasMore(Boolean(res.hasMore))
    } catch {
      // keep existing rows
    } finally {
      setLoadingMore(false)
    }
  }

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) {
      void fetchMoreFromBackend()
    }
  }

  const filterButtons: Array<{ id: VerdictFilter; label: string; count: number }> = [
    { id: "all", label: t(UI_TEXT.trajectoryFilterAll), count: counts.all },
    { id: "pass", label: t(UI_TEXT.statPassedLabel), count: counts.pass },
    { id: "warn", label: t(UI_TEXT.statWarnLabel), count: counts.warn },
    { id: "blocked", label: t(UI_TEXT.statBlockedLabel), count: counts.blocked },
  ]

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-base">{t(UI_TEXT.trajectoryTitle)}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {filterButtons.map((btn) => (
              <Button
                key={btn.id}
                type="button"
                size="sm"
                variant={filter === btn.id ? "default" : "outline"}
                onClick={() => setFilter(btn.id)}
              >
                {btn.label} ({btn.count})
              </Button>
            ))}
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(UI_TEXT.trajectorySearchPlaceholder)}
            className="h-8 w-48"
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {filteredSteps.length === 0 ? (
          <p className="px-6 pb-6 text-sm text-muted-foreground">{t(UI_TEXT.trajectoryEmptyHint)}</p>
        ) : (
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="max-h-[420px] w-full overflow-auto"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">{t(UI_TEXT.ladderStepLabel)}</TableHead>
                  <TableHead className="w-40">{t(UI_TEXT.toolColLabel)}</TableHead>
                  <TableHead>{t(UI_TEXT.summaryColLabel)}</TableHead>
                  <TableHead className="w-56">{t(UI_TEXT.guardrailLabel)}</TableHead>
                  <TableHead className="w-24 text-right">{t(UI_TEXT.durationLabel)}</TableHead>
                  <TableHead className="w-24 text-right">{t(UI_TEXT.tokensLabel)}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSteps.map((step) => {
                  const isExpanded = expandedStep === step.step
                  return (
                    <Fragment key={step.step}>
                      <TableRow
                        className="cursor-pointer"
                        onClick={() => setExpandedStep(isExpanded ? null : step.step)}
                      >
                        <TableCell className="font-mono font-medium tabular-nums">
                          {step.step}
                        </TableCell>
                        <TableCell className="font-mono">{step.tool}</TableCell>
                        <TableCell className="min-w-0 whitespace-normal break-words">
                          {step.guardrailStatus === "blocked"
                            ? t(UI_TEXT.guardrailBlockedSummary)
                            : t(step.summary)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {(
                              step.guardrailVerdicts ?? [
                                {
                                  layer: step.guardrailCategory,
                                  allowed: step.guardrailStatus === "pass",
                                },
                              ]
                            ).map((gv, i) => (
                              <Badge
                                key={i}
                                variant={gv.allowed ? "secondary" : "destructive"}
                                className={gv.allowed ? STAT_TONE.healthy : undefined}
                              >
                                {gv.layer}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {step.durationMs} ms
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {step.tokens}
                        </TableCell>
                      </TableRow>
                      {isExpanded && (
                        <TableRow className="bg-muted/30">
                          <TableCell colSpan={6} className="whitespace-normal break-all font-mono">
                            <span className="text-muted-foreground">{t(UI_TEXT.argumentsLabel)}: </span>
                            {step.arguments}
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
            {loadingMore && (
              <p className="py-2 text-center text-xs text-muted-foreground">
                {t(UI_TEXT.trajectoryLoadingMore)}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
