import { useEffect, useMemo, useState } from "react"
import {
  ActivityIcon,
  BotIcon,
  CheckCircle2Icon,
  FileCode2Icon,
  GitPullRequestIcon,
  ShieldAlertIcon,
  TerminalIcon,
  UserIcon,
} from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { STATUS_LABELS, UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { fetchWorkerStatus } from "@/lib/backend-sync"
import { STAT_TONE } from "@/lib/status-styles"
import type { OutboxItem } from "@/types/ops"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageGroup,
  MessageHeader,
} from "@/components/ui/message"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"

function renderHighlightedYamlLine(line: string) {
  const trimmed = line.trimStart()
  if (trimmed.startsWith("#")) {
    return <span className="text-emerald-600 dark:text-emerald-400">{line}</span>
  }
  const colonIdx = line.indexOf(":")
  if (colonIdx === -1) return <span>{line}</span>
  const keyPart = line.slice(0, colonIdx)
  const rest = line.slice(colonIdx + 1)
  if (!rest.trim()) {
    return (
      <>
        <span className="text-violet-600 dark:text-violet-400">{keyPart}</span>
        <span className="text-muted-foreground">:</span>
      </>
    )
  }
  return (
    <>
      <span className="text-sky-600 dark:text-sky-400">{keyPart}</span>
      <span className="text-muted-foreground">:</span>
      <span className="text-amber-600 dark:text-amber-300">{rest}</span>
    </>
  )
}

export function AgentAiWorkspace() {
  const { t } = useLanguage()
  const {
    activeScenario,
    agentBusy,
    reasoningAdapter,
    degradedMode,
    backendConnected,
  } = useOps()

  const [workerOutbox, setWorkerOutbox] = useState<OutboxItem[]>([])

  useEffect(() => {
    if (!backendConnected || activeScenario.id === "NONE") return
    let cancelled = false
    fetchWorkerStatus()
      .then((snap) => {
        if (!cancelled) {
          setWorkerOutbox(
            (snap.outbox ?? []).filter((o) => o.incidentId === activeScenario.id)
          )
        }
      })
      .catch(() => {
        // ignore transient worker snapshot errors
      })
    return () => {
      cancelled = true
    }
  }, [activeScenario.id, activeScenario.status, backendConnected, agentBusy])

  const isDegradedAi = reasoningAdapter === "fault" || degradedMode
  const hasIncident = activeScenario.id !== "NONE"

  const { llmPatchLines, llmNarrative } = useMemo(() => {
    let diff = ""
    let narrative = ""
    for (const step of activeScenario.trajectory) {
      if (!step.arguments) continue
      try {
        const parsed = JSON.parse(step.arguments) as {
          proposed_diff?: unknown
          causal_narrative?: unknown
        }
        if (typeof parsed.proposed_diff === "string" && parsed.proposed_diff.trim()) {
          diff = parsed.proposed_diff.trim()
        }
        if (typeof parsed.causal_narrative === "string" && parsed.causal_narrative.trim()) {
          narrative = parsed.causal_narrative.trim()
        }
      } catch {
        // ignore non-JSON step arguments
      }
    }
    return {
      llmPatchLines: diff ? diff.split("\n") : [],
      llmNarrative: narrative,
    }
  }, [activeScenario.trajectory])

  const hasAgentRun = activeScenario.trajectory.length > 0

  const traceStatus = agentBusy ? "running" : isDegradedAi ? "error" : undefined
  const sliPct = activeScenario.backendSli?.sliSuccessPct
  const burnRate = activeScenario.backendSli?.burnRate

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{t(UI_TEXT.agentWorkspaceTitle)}</CardTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="text-xs">
              {reasoningAdapter}
            </Badge>
            {hasIncident && (
              <Badge variant="secondary" className="text-xs">
                {activeScenario.id} · {t(STATUS_LABELS[activeScenario.status])}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {isDegradedAi && (
          <Alert variant="destructive">
            <ShieldAlertIcon />
            <AlertTitle>{t(UI_TEXT.agentOutageFallbackTitle)}</AlertTitle>
            <AlertDescription>{t(UI_TEXT.agentOutageFallbackDesc)}</AlertDescription>
          </Alert>
        )}

        {!hasIncident ? (
          <div className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">
            {t(UI_TEXT.agentNoIncidentPrompt)}
          </div>
        ) : (
          <MessageGroup className="gap-4">
            {/* Operator / Incident Trigger Prompt */}
            <Message align="end">
              <MessageAvatar className="size-8 bg-primary/15 text-primary">
                <UserIcon className="size-4" />
              </MessageAvatar>
              <MessageContent>
                <Bubble align="end" variant="default">
                  <BubbleContent className="bg-primary text-primary-foreground">
                    <span className="text-xs opacity-80">
                      [{activeScenario.code}] {activeScenario.service} · {activeScenario.severity}
                    </span>
                    <p className="mt-1 font-medium">{t(activeScenario.title)}</p>
                    <p className="mt-0.5 text-xs opacity-90">
                      {sliPct !== undefined ? `SLI ${sliPct.toFixed(2)}%` : t(activeScenario.severityReason)}
                      {burnRate !== undefined ? ` · Burn ${burnRate}x` : ""}
                    </p>
                  </BubbleContent>
                </Bubble>
              </MessageContent>
            </Message>

            {/* Agent Reasoning & 4 Section 7 Tasks */}
            <Message align="start">
              <MessageAvatar className="size-8 bg-muted text-foreground">
                <BotIcon className="size-4" />
              </MessageAvatar>
              <MessageContent className="min-w-0 flex-1">
                <MessageHeader className="gap-2 px-0">
                  <span>{t(UI_TEXT.agentTitle)}</span>
                  <Badge variant="outline" className="text-[11px]">
                    {reasoningAdapter}
                  </Badge>
                </MessageHeader>

                <Bubble align="start" variant="ghost" className="w-full min-w-0">
                  {!hasAgentRun ? (
                    <div className="w-full rounded-xl bg-muted/35 p-3.5 text-sm text-muted-foreground">
                      {t(UI_TEXT.trajectoryEmptyHint)}
                    </div>
                  ) : (
                    <div className="flex w-full min-w-0 flex-col gap-3 rounded-xl bg-muted/35 p-3.5">
                      <Trace>
                      <TraceCollapsible defaultOpen>
                        <TraceCollapsibleTrigger>
                          <TraceLine status={traceStatus} className="flex-wrap gap-y-1">
                            <TraceIcon>
                              <TerminalIcon className="size-3.5" />
                            </TraceIcon>
                            <TraceTitle className="whitespace-normal break-words">{t(UI_TEXT.agentTaskLogMatch)}</TraceTitle>
                            <TraceDescription className="break-all">
                              {activeScenario.attribution.evidenceMetric || "OK"}
                            </TraceDescription>
                          </TraceLine>
                        </TraceCollapsibleTrigger>
                        <TraceCollapsibleContent className="break-words">
                          {activeScenario.attribution.evidenceLog || t(activeScenario.plainSummary)}
                        </TraceCollapsibleContent>
                      </TraceCollapsible>

                      <TraceCollapsible defaultOpen>
                        <TraceCollapsibleTrigger>
                          <TraceLine status={traceStatus} className="flex-wrap gap-y-1">
                            <TraceIcon>
                              <GitPullRequestIcon className="size-3.5" />
                            </TraceIcon>
                            <TraceTitle className="whitespace-normal break-words">{t(UI_TEXT.agentTaskDiffIntent)}</TraceTitle>
                            <TraceDescription>
                              {activeScenario.attribution.commitSha || "git"}
                            </TraceDescription>
                          </TraceLine>
                        </TraceCollapsibleTrigger>
                        <TraceCollapsibleContent className="break-words">
                          {activeScenario.attribution.objectKind}/{activeScenario.attribution.objectName}.
                          {activeScenario.attribution.field} ({activeScenario.attribution.previousValue}{" "}
                          → {activeScenario.attribution.currentValue})
                          {activeScenario.attribution.author ? ` · ${activeScenario.attribution.author}` : ""}
                        </TraceCollapsibleContent>
                      </TraceCollapsible>

                      <TraceCollapsible defaultOpen>
                        <TraceCollapsibleTrigger>
                          <TraceLine status={traceStatus} className="flex-wrap gap-y-1">
                            <TraceIcon>
                              <CheckCircle2Icon className="size-3.5" />
                            </TraceIcon>
                            <TraceTitle className="whitespace-normal break-words">{t(UI_TEXT.agentTaskTraceOwner)}</TraceTitle>
                            <TraceDescription>{activeScenario.service}</TraceDescription>
                          </TraceLine>
                        </TraceCollapsibleTrigger>
                        <TraceCollapsibleContent className="break-words">
                          {activeScenario.attribution.evidenceTrace ||
                            activeScenario.affectedRoutes.join(" → ") ||
                            activeScenario.service}
                        </TraceCollapsibleContent>
                      </TraceCollapsible>

                      <TraceCollapsible defaultOpen>
                        <TraceCollapsibleTrigger>
                          <TraceLine status={traceStatus} className="flex-wrap gap-y-1">
                            <TraceIcon>
                              <ActivityIcon className="size-3.5" />
                            </TraceIcon>
                            <TraceTitle className="whitespace-normal break-words">{t(UI_TEXT.agentTaskNarrative)}</TraceTitle>
                            <TraceDescription>{t(STATUS_LABELS[activeScenario.status])}</TraceDescription>
                          </TraceLine>
                        </TraceCollapsibleTrigger>
                        <TraceCollapsibleContent className="break-words">
                          {llmNarrative || t(activeScenario.attribution.plainReason)}
                        </TraceCollapsibleContent>
                      </TraceCollapsible>
                    </Trace>

                    {/* Real LLM Proposed Code / Config Fix Patch */}
                    {llmPatchLines.length > 0 && (
                      <CodeBlock size="sm" className="w-full min-w-0 overflow-hidden">
                        <CodeBlockHeader>
                          <CodeBlockTitle>
                            <FileCode2Icon className="size-3.5" />
                            {t(UI_TEXT.agentProposedDiffTitle)}
                          </CodeBlockTitle>
                          <CodeBlockActions>
                            <CodeBlockCopyButton value={llmPatchLines.join("\n")} />
                          </CodeBlockActions>
                        </CodeBlockHeader>
                        <CodeBlockContent className="overflow-x-auto">
                          {llmPatchLines.map((line, i) => (
                            <CodeBlockLine key={i}>{renderHighlightedYamlLine(line)}</CodeBlockLine>
                          ))}
                        </CodeBlockContent>
                      </CodeBlock>
                    )}

                    {/* Worker Task Execution Status (Outbox Hits) */}
                    {workerOutbox.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 rounded-lg bg-background/60 px-3 py-2 text-xs">
                        <span className="font-medium text-muted-foreground">
                          {t(UI_TEXT.agentWorkerDispatchTitle)}:
                        </span>
                        {workerOutbox.slice(0, 3).map((item) => (
                          <Badge
                            key={item.id}
                            variant={item.status === "failed" ? "destructive" : "secondary"}
                            className={
                              item.status === "completed"
                                ? `${STAT_TONE.healthy} font-mono text-[11px]`
                                : "font-mono text-[11px]"
                            }
                          >
                            {item.id} · {item.status} ({item.attempts})
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  )}
                </Bubble>
              </MessageContent>
            </Message>
          </MessageGroup>
        )}
      </CardContent>
    </Card>
  )
}
