import { useEffect, useMemo, useRef, useState } from "react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import type { UnifiedLogItem } from "@/types/ops"
import { Button } from "@/components/ui/button"

interface LogsTerminalViewProps {
  logs: UnifiedLogItem[]
  liveEnabled: boolean
  paused: boolean
  onInspect: (entry: UnifiedLogItem) => void
}

function formatTerminalTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso || "--:--:--"
  const hhmmss = d.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Dhaka",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
  const ms = String(d.getMilliseconds()).padStart(3, "0")
  return `${hhmmss}.${ms}`
}

function getLevelColorClass(level: string): string {
  if (level === "ERROR" || level === "BLOCKED") return "text-red-400"
  if (level === "WARN") return "text-amber-400"
  return "text-sky-400"
}

function getCategoryColorClass(category: string): string {
  switch (category) {
    case "service":
      return "text-blue-400"
    case "worker":
      return "text-emerald-400"
    case "audit":
      return "text-indigo-400"
    case "agent":
      return "text-purple-400"
    default:
      return "text-amber-300"
  }
}

export function LogsTerminalView({
  logs,
  liveEnabled,
  paused,
  onInspect,
}: LogsTerminalViewProps) {
  const { t } = useLanguage()
  const [autoScroll, setAutoScroll] = useState(true)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const orderedLogs = useMemo(() => [...logs].reverse(), [logs])
  const latestId = orderedLogs[orderedLogs.length - 1]?.id

  useEffect(() => {
    if (!autoScroll || paused) return
    const el = scrollRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
    }
  }, [autoScroll, latestId, orderedLogs.length, paused])

  const isStreaming = liveEnabled && !paused

  return (
    <div className="overflow-hidden rounded-lg bg-zinc-950 text-zinc-100">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900/90 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 font-mono">
          <span
            className={`inline-block size-2 rounded-full ${
              isStreaming
                ? "animate-pulse bg-emerald-400"
                : paused
                  ? "bg-amber-400"
                  : "bg-zinc-500"
            }`}
          />
          <span className="font-medium text-zinc-200">
            {isStreaming ? t(UI_TEXT.logsTerminalLive) : t(UI_TEXT.logsTerminalPaused)}
          </span>
          <span className="tabular-nums text-zinc-500">({orderedLogs.length})</span>
        </div>

        <Button
          type="button"
          size="xs"
          variant={autoScroll ? "secondary" : "ghost"}
          className="h-6 font-mono text-[11px] text-zinc-200 hover:bg-zinc-800 hover:text-white"
          onClick={() => setAutoScroll((prev) => !prev)}
        >
          {t(UI_TEXT.logsTerminalAutoScroll)}
        </Button>
      </div>

      <div
        ref={scrollRef}
        className="max-h-[520px] overflow-auto px-3 py-2 font-mono text-xs leading-6"
      >
        {orderedLogs.map((item) => {
          const singleLineMessage = item.message.replace(/\s+/g, " ").trim()
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => onInspect(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  onInspect(item)
                }
              }}
              className="flex items-center gap-2 whitespace-nowrap rounded px-1.5 py-0.5 transition-colors hover:bg-zinc-900/80 focus:bg-zinc-900 focus:outline-none cursor-pointer"
            >
              <span className="shrink-0 tabular-nums text-zinc-500">
                {formatTerminalTime(item.timestamp)}
              </span>
              <span className={`w-16 shrink-0 font-semibold ${getLevelColorClass(item.level)}`}>
                {item.level}
              </span>
              <span className={`w-16 shrink-0 ${getCategoryColorClass(item.category)}`}>
                [{item.category}]
              </span>
              <span className="shrink-0 text-cyan-300">{item.source}</span>
              <span className="text-zinc-100">{singleLineMessage}</span>
              {item.incidentId && (
                <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-emerald-300">
                  {item.incidentId}
                </span>
              )}
              {item.responseFlags && (
                <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-amber-300">
                  {item.responseFlags}
                </span>
              )}
              {item.traceId && (
                <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                  {item.traceId.slice(0, 12)}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
