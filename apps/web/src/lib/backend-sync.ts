import { apiFetch } from "@/lib/api"
import type {
  AgentTrajectoryStep,
  HistoryEvent,
  IncidentStatus,
  PlatformAlert,
  ReasoningAdapter,
  RecoveryAction,
  ScenarioIncident,
  ServiceBudget,
  SeverityLevel,
  TelemetryAdapter,
} from "@/types/ops"

interface BackendService {
  id: string
  name: string
  ownerTeam: string
  onEdgePath: boolean
  objective: number
}

interface BackendAction {
  id: string
  ladderStep?: number
  action?: string
  target?: string
  idempotencyClass?: "idempotent" | "non-idempotent" | "irreversible"
  reversibility?: string
  blastRadiusScope?: string
  requiresApproval?: boolean
  status?: string
}

interface BackendIncident {
  id: string
  scenarioId: string
  serviceId: string
  summary: string
  severity: string
  status: IncidentStatus
  sliReport?: {
    userVisibleSli?: number
    userVisibleErrorRate?: number
    internalErrorRate?: number
    retryAmplificationFactor?: number
    singleWindowBurnRate5m?: number
    errorBudgetConsumedPercent?: number
    errorBudgetRemainingPercent?: number
    userVisibleTotal?: number
    internalTotal?: number
    internalErrorCount?: number
  }
  attribution?: {
    cause?: {
      objectKind: string
      objectName: string
      field: string
      previousValue: string
      currentValue: string
      commitSha: string
      author?: string
      committedAt?: string
      mechanism?: string
    } | null
    ruledOut?: string[]
    evidenceLinks?: Array<{ type: string; query: string; summary: string }>
  } | null
  blastRadius?: {
    affectedRoutes?: string[]
  }
  plan?: {
    id: string
    actions: BackendAction[]
  } | null
  verification?: {
    symptomResolved?: boolean
  } | null
}

interface BackendHistoryEvent {
  id: string
  timestamp: string
  actor: string
  role: string
  eventType: string
  note: string
}

interface BackendTrajectoryStep {
  stepNumber: number
  tool: string
  arguments: Record<string, unknown>
  resultSummary: string
  guardrailDecisions: Array<{
    layer: "Input" | "Tool" | "Output" | "Policy" | "Budget"
    allowed: boolean
    reasonKey: string
  }>
  durationMs: number
  tokensUsed: number
}

interface BackendAlert {
  id: string
  name?: string
  condition?: string
  window?: string
  recoveryCondition?: string
  firing: boolean
  lastTransitionAt?: string
}

function formatUtc6(iso?: string): string {
  if (!iso) return "UTC+6"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const utcMs = d.getTime() + d.getTimezoneOffset() * 60000
  const bst = new Date(utcMs + 6 * 3600000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${bst.getFullYear()}-${pad(bst.getMonth() + 1)}-${pad(bst.getDate())} ${pad(bst.getHours())}:${pad(bst.getMinutes())}:${pad(bst.getSeconds())} UTC+6`
}

export async function checkBackendReady(): Promise<boolean> {
  try {
    await apiFetch<{ status: string }>("/readyz", { timeoutMs: 2500 })
    return true
  } catch {
    return false
  }
}

export async function fetchBackendState(): Promise<{
  services: ServiceBudget[]
  incidents: ScenarioIncident[]
  alerts: PlatformAlert[]
  reasoningAdapter: ReasoningAdapter
  telemetryAdapter: TelemetryAdapter
}> {
  const [svcRes, incRes, alertRes, adpRes] = await Promise.all([
    apiFetch<{ services: BackendService[] }>("/services"),
    apiFetch<{ incidents: BackendIncident[] }>("/incidents"),
    apiFetch<{ alerts: BackendAlert[] }>("/alerts"),
    apiFetch<{ adapters: { reasoning?: string; metrics?: string; telemetry?: string } }>("/adapter-switch"),
  ])

  const detailed = await Promise.all(
    (incRes.incidents ?? []).map(async (inc) => {
      try {
        return await apiFetch<{
          incident: BackendIncident
          history: BackendHistoryEvent[]
          trajectory: BackendTrajectoryStep[]
        }>(`/incidents/${inc.id}`)
      } catch {
        return { incident: inc, history: [], trajectory: [] }
      }
    })
  )

  const incidents: ScenarioIncident[] = detailed.map(({ incident, history, trajectory }) => {
    const sli = incident.sliReport ?? {}
    const cause = incident.attribution?.cause
    const evidence = incident.attribution?.evidenceLinks ?? []
    const metricEv = evidence.find((e) => e.type === "metric")
    const logEv = evidence.find((e) => e.type === "log")
    const spanEv = evidence.find((e) => e.type === "span")

    const mappedPlan: RecoveryAction[] = (incident.plan?.actions ?? []).map((a, idx) => ({
      id: a.id,
      ladderStep: a.ladderStep ?? idx + 1,
      actionName: { bn: a.action ?? a.id, en: a.action ?? a.id },
      target: a.target ?? incident.serviceId,
      idempotencyClass: a.idempotencyClass ?? "idempotent",
      reversibility: { bn: a.reversibility ?? "reversible", en: a.reversibility ?? "reversible" },
      blastRadius: { bn: a.blastRadiusScope ?? "service", en: a.blastRadiusScope ?? "service" },
      requiresApproval: Boolean(a.requiresApproval),
      status:
        a.status === "approved" ||
        a.status === "executed" ||
        a.status === "refused" ||
        a.status === "replayed"
          ? a.status
          : "pending",
    }))

    const mappedTrajectory: AgentTrajectoryStep[] = (trajectory ?? []).map((st) => {
      const firstDecision = st.guardrailDecisions?.[0]
      const allowed = st.guardrailDecisions?.every((g) => g.allowed) ?? true
      return {
        step: st.stepNumber,
        tool: st.tool,
        arguments: JSON.stringify(st.arguments ?? {}),
        summary: { bn: st.resultSummary, en: st.resultSummary },
        guardrailCategory: firstDecision?.layer ?? "Policy",
        guardrail: {
          bn: allowed ? "পাস" : "ব্লক",
          en: allowed ? "PASS" : "BLOCKED",
        },
        guardrailStatus: allowed ? "pass" : "blocked",
        durationMs: st.durationMs,
        tokens: st.tokensUsed,
      }
    })

    const mappedHistory: HistoryEvent[] = (history ?? []).map((h) => ({
      id: h.id,
      timestamp: formatUtc6(h.timestamp),
      actor: h.actor,
      role: { bn: h.role, en: h.role },
      eventType: h.eventType,
      note: { bn: h.note, en: h.note },
    }))

    const totalRaw = sli.internalTotal ?? 30000
    const rawFailed = sli.internalErrorCount ?? Math.round((sli.internalErrorRate ?? 0) * totalRaw)
    const userErrRate = sli.userVisibleErrorRate ?? 0

    return {
      id: incident.id,
      code: incident.scenarioId,
      title: {
        bn: `${incident.scenarioId}: ${incident.summary}`,
        en: `${incident.scenarioId}: ${incident.summary}`,
      },
      plainSummary: { bn: incident.summary, en: incident.summary },
      service: incident.serviceId,
      affectedRoutes: incident.blastRadius?.affectedRoutes ?? [],
      status: incident.status,
      severity: (incident.severity as SeverityLevel) || "SEV-2",
      severityReason: { bn: incident.summary, en: incident.summary },
      isActuallyBurning: (sli.singleWindowBurnRate5m ?? 0) >= 14.4,
      isAutoFixSafe: mappedPlan.some((p) => !p.requiresApproval),
      budgetRemainingPct: Number((sli.errorBudgetRemainingPercent ?? 100).toFixed(1)),
      budgetConsumedPct: Number((sli.errorBudgetConsumedPercent ?? 0).toFixed(1)),
      retryAmplification: Number((sli.retryAmplificationFactor ?? 1).toFixed(2)),
      requestBreakdown: {
        totalRawRequests: totalRaw,
        rawFailedRequests: rawFailed,
        canaryRequests: 0,
        canaryFailedRequests: 0,
        rateLimitedRequests: 0,
        duplicateRetryRequests: 0,
        userVisibleFailedRequests: Math.round(userErrRate * (sli.userVisibleTotal ?? totalRaw)),
      },
      attribution: {
        hasCause: Boolean(cause),
        objectKind: cause?.objectKind ?? "Service",
        objectName: cause?.objectName ?? incident.serviceId,
        field: cause?.field ?? "unknown",
        previousValue: cause?.previousValue ?? "-",
        currentValue: cause?.currentValue ?? "-",
        commitSha: cause?.commitSha ?? "-",
        author: cause?.author ?? "system",
        committedAt: formatUtc6(cause?.committedAt),
        plainReason: {
          bn: cause?.mechanism ?? incident.summary,
          en: cause?.mechanism ?? incident.summary,
        },
        ruledOut: (incident.attribution?.ruledOut ?? []).map((r) => ({ bn: r, en: r })),
        evidenceMetric: metricEv?.summary ?? "-",
        evidenceLog: logEv?.summary ?? "-",
        evidenceTrace: spanEv?.summary ?? "-",
        evidenceQuery: metricEv?.query ?? "-",
      },
      safetyGates: [],
      plan: mappedPlan,
      trajectory: mappedTrajectory,
      history: mappedHistory,
      verifiedRecovered: Boolean(incident.verification?.symptomResolved),
    }
  })

  const services: ServiceBudget[] = (svcRes.services ?? []).map((s) => {
    const matchingInc = incidents.find((i) => i.service === s.id)
    return {
      id: s.id,
      name: s.name,
      team: s.ownerTeam,
      onEdgePath: s.onEdgePath,
      sloTarget: s.objective * 100,
      currentSli: matchingInc ? Number((100 - matchingInc.requestBreakdown.userVisibleFailedRequests / Math.max(1, matchingInc.requestBreakdown.totalRawRequests) * 100).toFixed(2)) : 99.95,
      budgetRemainingPct: matchingInc?.budgetRemainingPct ?? 95.0,
      burnRate: matchingInc?.isActuallyBurning ? 14.4 : 0.5,
    }
  })

  const alerts: PlatformAlert[] = (alertRes.alerts ?? []).map((a) => ({
    id: a.id,
    title: { bn: a.name ?? a.id, en: a.name ?? a.id },
    plainMeaning: { bn: a.condition ?? a.id, en: a.condition ?? a.id },
    condition: { bn: a.condition ?? "-", en: a.condition ?? "-" },
    window: a.window ?? "5m",
    recoveryCondition: { bn: a.recoveryCondition ?? "-", en: a.recoveryCondition ?? "-" },
    firing: a.firing,
    lastChangedAt: formatUtc6(a.lastTransitionAt),
  }))

  const reasoningAdapter: ReasoningAdapter =
    adpRes.adapters?.reasoning === "rules"
      ? "rules"
      : adpRes.adapters?.reasoning === "fault"
        ? "fault"
        : "llm"
  const telemetryAdapter: TelemetryAdapter =
    (adpRes.adapters?.metrics ?? adpRes.adapters?.telemetry) === "live" ? "live" : "fixture"

  return { services, incidents, alerts, reasoningAdapter, telemetryAdapter }
}

export async function postBackendAction(path: string, method = "POST", body?: unknown) {
  return apiFetch<unknown>(path, {
    method,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}
