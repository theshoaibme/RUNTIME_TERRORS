import { useState } from "react"
import {
  ActivityIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  WifiIcon,
  WifiOffIcon,
} from "lucide-react"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { useOps } from "@/context/OpsContext"
import { apiFetch } from "@/lib/api"
import { STAT_TONE } from "@/lib/status-styles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"

interface ReadyProbe {
  latencyMs: number
  dbOk: boolean
  instanceId: string
  rustEngine: boolean
  adapters: Record<string, string>
}

export function SystemHealthDialog() {
  const { t } = useLanguage()
  const {
    backendConnected,
    degradedMode,
    autonomy,
    strictLiveMode,
    killSwitchActive,
    reasoningAdapter,
    telemetryAdapter,
  } = useOps()

  const [open, setOpen] = useState(false)
  const [probing, setProbing] = useState(false)
  const [probe, setProbe] = useState<ReadyProbe | null>(null)

  const runProbe = async () => {
    setProbing(true)
    const t0 = performance.now()
    try {
      const [readyRes, healthRes] = await Promise.all([
        apiFetch<{
          status: string
          db?: boolean
          instanceId?: string
          adapters?: Record<string, string>
        }>("/readyz"),
        apiFetch<{ rustEngine?: boolean }>("/healthz").catch(() => ({ rustEngine: false })),
      ])
      const latencyMs = Math.max(0.1, Number((performance.now() - t0).toFixed(1)))
      setProbe({
        latencyMs,
        dbOk: Boolean(readyRes?.db),
        instanceId: readyRes?.instanceId ?? "core-api",
        rustEngine: Boolean(healthRes?.rustEngine),
        adapters: readyRes?.adapters ?? {},
      })
    } catch {
      setProbe({
        latencyMs: 0,
        dbOk: false,
        instanceId: "offline",
        rustEngine: false,
        adapters: {},
      })
    } finally {
      setProbing(false)
    }
  }

  const healthOk = !degradedMode && !killSwitchActive && autonomy !== "L0"
  const latency = probe?.latencyMs ?? 0
  const maxGaugeMs = 150
  const gaugePct = backendConnected ? Math.min(1, Math.max(0.03, 1 - latency / maxGaugeMs)) : 0
  const arcRadius = 54
  const arcLength = Math.PI * arcRadius
  const dashOffset = arcLength * (1 - gaugePct)
  const speedColor =
    !backendConnected
      ? "oklch(0.62 0.22 25)"
      : latency < 25
        ? "oklch(0.646 0.222 142.495)"
        : latency < 80
          ? "oklch(0.75 0.16 70)"
          : "oklch(0.62 0.22 25)"
  const speedLabel =
    !backendConnected
      ? t(UI_TEXT.backendOfflineBadge)
      : latency < 25
        ? t(UI_TEXT.speedFastLabel)
        : latency < 80
          ? t(UI_TEXT.speedModerateLabel)
          : t(UI_TEXT.speedSlowLabel)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) void runProbe()
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 px-2.5"
            aria-label={t(UI_TEXT.systemHealthTitle)}
          />
        }
      >
        {backendConnected ? (
          <WifiIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <WifiOffIcon className="size-4 text-muted-foreground" />
        )}
        <Separator orientation="vertical" className="h-3.5" />
        {healthOk ? (
          <ShieldCheckIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <ShieldAlertIcon className="size-4 text-destructive" />
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <ActivityIcon className="size-4 text-primary" />
              {t(UI_TEXT.systemHealthTitle)}
            </DialogTitle>
            <Badge
              variant={backendConnected && healthOk ? "secondary" : "destructive"}
              className={backendConnected && healthOk ? STAT_TONE.healthy : undefined}
            >
              {speedLabel}
            </Badge>
          </div>
        </DialogHeader>

        {/* Speedometer Gauge */}
        <div className="flex flex-col items-center gap-1 py-2">
          <svg viewBox="0 0 140 80" className="h-28 w-48" aria-hidden="true">
            <path
              d="M 16 70 A 54 54 0 0 1 124 70"
              fill="none"
              stroke="var(--muted)"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M 16 70 A 54 54 0 0 1 124 70"
              fill="none"
              stroke={speedColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={arcLength}
              strokeDashoffset={dashOffset}
              className="transition-all duration-300 ease-out"
            />
            <text
              x="70"
              y="58"
              textAnchor="middle"
              className="fill-foreground font-mono text-lg font-semibold"
            >
              {backendConnected ? `${latency} ms` : "—"}
            </text>
            <text
              x="70"
              y="74"
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {t(UI_TEXT.networkLatencyLabel)}
            </text>
          </svg>
        </div>

        <div className="flex flex-col">
          <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-muted-foreground">{t(UI_TEXT.instanceIdLabel)}</span>
            <span className="font-mono font-medium">{probe?.instanceId ?? "—"}</span>
          </div>
          <Separator />
          <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-muted-foreground">{t(UI_TEXT.rustEngineLabel)}</span>
            <Badge
              variant={probe?.rustEngine ? "secondary" : "outline"}
              className={probe?.rustEngine ? STAT_TONE.healthy : undefined}
            >
              {probe?.rustEngine ? "rust-ffi" : "ts-fallback"}
            </Badge>
          </div>
          <Separator />
          <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-muted-foreground">{t(UI_TEXT.autonomyTitle)}</span>
            <Badge variant={killSwitchActive ? "destructive" : "outline"}>
              {killSwitchActive ? t(UI_TEXT.agentKillSwitchActiveBadge) : autonomy}
            </Badge>
          </div>
          <Separator />
          <div className="flex items-center justify-between py-2 text-sm">
            <span className="text-muted-foreground">{t(UI_TEXT.adaptersTitle)}</span>
            <span className="font-mono text-xs">
              {reasoningAdapter} / {telemetryAdapter} {strictLiveMode ? "(live)" : ""}
            </span>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={probing}
            onClick={() => void runProbe()}
          >
            <RefreshCwIcon data-icon="inline-start" className={probing ? "animate-spin" : undefined} />
            {t(UI_TEXT.pingTestBtn)}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
