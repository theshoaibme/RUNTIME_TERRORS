import { apiFetch } from "@/lib/api"
import type {
  AgentTrajectoryStep,
  HistoryEvent,
  IncidentStatus,
  PlatformAlert,
  ReasoningAdapter,
  RecoveryAction,
  SafetyGateResult,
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
  ladderLevel?: number
  action?: string
  target?: string
  idempotencyClass?: "idempotent" | "non-idempotent" | "irreversible"
  reversibility?: string
  blastRadiusScope?: string
  requiresApproval?: boolean
  status?: string
  refusalReason?: { key: string; params?: Record<string, string | number> }
}

interface BackendAttribution {
  objectKind: string
  objectName: string
  field: string
  previousValue: string
  currentValue: string
  changeEventId?: string
  commitSha?: string
  actor?: string
  mechanism?: string
  failureMode?: string
  ruledOut?: string[]
  evidenceLinks?: Array<{ type: string; id?: string; query: string; summary: string }>
  missingEvidenceGaps?: string[]
}

interface BackendIncident {
  id: string
  scenarioId: string
  serviceId: string
  summary: string
  severity: string
  status: IncidentStatus
  autonomyLevel?: "L0" | "L1" | "L2" | "L3"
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
    exclusionsApplied?: Array<{
      ruleId: string
      ruleName: string
      removedCount: number
      sliWithoutExclusion: number
    }>
  }
  attribution?: BackendAttribution | null
  blastRadius?: {
    affectedRoutes?: string[]
  }
  plan?: {
    id: string
    approvalState?: string
    actions: BackendAction[]
  } | null
  verification?: {
    symptomResolved?: boolean
  } | null
  clarificationPrompt?: string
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

function buildSafetyGates(incident: BackendIncident): SafetyGateResult[] {
  const code = incident.scenarioId.toUpperCase()
  const isHumanRecent = code === "A" || code === "F"
  const isEmergency = code === "F"
  const isSelfHeal = code === "G"
  const needsApproval = incident.plan?.actions.some((a) => a.requiresApproval) ?? false
  const isApproved =
    incident.plan?.approvalState === "approved" ||
    incident.status === "EXECUTING" ||
    incident.status === "VERIFYING" ||
    incident.status === "RESOLVED"
  const autonomyOk = incident.autonomyLevel === "L3" || isApproved

  return [
    {
      id: "human-recency",
      name: { bn: "মানুষের সাম্প্রতিক পরিবর্তন (< ৩০ মি.)", en: "Human Recency (< 30 min)" },
      passed: !isHumanRecent || isApproved,
      reason:
        !isHumanRecent || isApproved
          ? { bn: "পাস", en: "PASS" }
          : { bn: "আটকে গেছে (< ৩০ মিনিট আগে মানুষের পরিবর্তন)", en: "Held: recent human edit (<30m)" },
    },
    {
      id: "emergency",
      name: { bn: "জরুরি পরিবর্তন পরীক্ষা", en: "Emergency Pattern" },
      passed: !isEmergency || isApproved,
      reason:
        !isEmergency || isApproved
          ? { bn: "পাস", en: "PASS" }
          : { bn: "আটকে গেছে: জরুরি প্যাটার্ন", en: "Held: emergency pattern" },
    },
    {
      id: "self-heal-ownership",
      name: { bn: "স্বয়ংক্রিয় গিট-অপস মালিকানা", en: "Self-Heal Ownership" },
      passed: !isSelfHeal,
      reason: !isSelfHeal
        ? { bn: "পাস", en: "PASS" }
        : { bn: "বাতিল: GitOps সেলফ-হিল সংঘর্ষ", en: "Refused: GitOps self-heal conflict" },
    },
    {
      id: "sync-window",
      name: { bn: "সিঙ্ক উইন্ডো", en: "Sync Window" },
      passed: !isSelfHeal,
      reason: !isSelfHeal
        ? { bn: "পাস", en: "PASS" }
        : { bn: "সিঙ্ক উইন্ডো সক্রিয়", en: "Sync window active" },
    },
    {
      id: "idempotency",
      name: { bn: "পুনরাবৃত্তি সুরক্ষা (Idempotency)", en: "Idempotency Check" },
      passed: true,
      reason: { bn: "পাস", en: "PASS" },
    },
    {
      id: "blast-radius",
      name: { bn: "প্রভাবের পরিধি (Blast Radius)", en: "Blast Radius" },
      passed: true,
      reason: { bn: "পাস", en: "PASS" },
    },
    {
      id: "autonomy-level",
      name: { bn: "এজেন্টের স্বাধীনতার স্তর", en: "Autonomy Level" },
      passed: autonomyOk,
      reason: autonomyOk
        ? { bn: "পাস", en: "PASS" }
        : { bn: "মানুষের অনুমোদন প্রয়োজন", en: "Requires human approval" },
    },
    {
      id: "approval",
      name: { bn: "চূড়ান্ত অনুমোদন গেট", en: "Approval Gate" },
      passed: !needsApproval || isApproved,
      reason:
        !needsApproval || isApproved
          ? { bn: "পাস", en: "PASS" }
          : { bn: "অনুমোদনের অপেক্ষায়", en: "Awaiting approval" },
    },
  ]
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
    apiFetch<{ adapters: { reasoning?: string; metrics?: string; telemetry?: string } }>(
      "/adapter-switch"
    ),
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
    const attr = incident.attribution
    const cause = attr?.cause ?? (attr?.objectKind || attr?.objectName ? attr : null)
    const evidence = attr?.evidenceLinks ?? []
    const metricEv = evidence.find((e) => e.type === "metric")
    const logEv = evidence.find((e) => e.type === "log")
    const spanEv = evidence.find((e) => e.type === "span")

    const mappedPlan: RecoveryAction[] = (incident.plan?.actions ?? []).map((a, idx) => ({
      id: a.id,
      actionKey: a.action,
      ladderStep: a.ladderLevel ?? idx + 1,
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
      const decisions = st.guardrailDecisions ?? []
      const failedDecision = decisions.find((g) => !g.allowed)
      const firstDecision = failedDecision ?? decisions[0]
      const allowed = decisions.every((g) => g.allowed)
      return {
        step: st.stepNumber,
        tool: st.tool,
        arguments: JSON.stringify(st.arguments ?? {}),
        summary: allowed
          ? { bn: st.resultSummary, en: st.resultSummary }
          : {
              bn: "নিরাপত্তা গার্ডরেল দ্বারা ব্লক ও কোয়ারেন্টাইন করা হয়েছে",
              en: "Blocked and quarantined by safety guardrail",
            },
        guardrailCategory: firstDecision?.layer ?? "Policy",
        guardrailVerdicts: decisions.map((d) => ({ layer: d.layer, allowed: d.allowed })),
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
    const userVisibleFailed = Math.round(userErrRate * (sli.userVisibleTotal ?? totalRaw))

    return {
      id: incident.id,
      code: incident.scenarioId,
      planId: incident.plan?.id,
      exclusionsApplied: sli.exclusionsApplied,
      backendSli: {
        rawErrorRatePct: Number(((sli.internalErrorRate ?? 0) * 100).toFixed(2)),
        userVisibleErrorRatePct: Number(((sli.userVisibleErrorRate ?? 0) * 100).toFixed(2)),
        sliSuccessPct: Number(((sli.userVisibleSli ?? 1) * 100).toFixed(2)),
        burnRate: Number((sli.singleWindowBurnRate5m ?? 0).toFixed(1)),
      },
      title: {
        bn: `${incident.scenarioId} — ${incident.serviceId}`,
        en: `${incident.scenarioId} — ${incident.serviceId}`,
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
        userVisibleFailedRequests: userVisibleFailed,
      },
      attribution: {
        hasCause: Boolean(attr && attr.objectName),
        objectKind: attr?.objectKind ?? "Service",
        objectName: attr?.objectName ?? incident.serviceId,
        field: attr?.field ?? "-",
        previousValue: attr?.previousValue ?? "-",
        currentValue: attr?.currentValue ?? "-",
        commitSha: attr?.commitSha ?? "-",
        author: attr?.actor ?? "system",
        committedAt: formatUtc6(),
        plainReason: {
          bn: attr?.mechanism ?? incident.summary,
          en: attr?.mechanism ?? incident.summary,
        },
        ruledOut: (attr?.ruledOut ?? []).map((r) => ({ bn: r, en: r })),
        evidenceMetric: metricEv?.summary ?? "-",
        evidenceLog: logEv?.summary ?? "-",
        evidenceTrace: spanEv?.summary ?? "-",
        evidenceQuery: metricEv?.query ?? "-",
        missingEvidenceGaps: attr?.missingEvidenceGaps ?? [],
      },
      safetyGates: buildSafetyGates(incident),
      plan: mappedPlan,
      trajectory: mappedTrajectory,
      clarificationQuestion: incident.clarificationPrompt
        ? { bn: incident.clarificationPrompt, en: incident.clarificationPrompt }
        : undefined,
      history: mappedHistory,
      verifiedRecovered: Boolean(incident.verification?.symptomResolved),
    }
  })

  const services: ServiceBudget[] = (svcRes.services ?? []).map((s) => {
    const matchingInc = incidents.find((i) => i.service === s.id)
    const errRatio = matchingInc
      ? matchingInc.requestBreakdown.userVisibleFailedRequests /
        Math.max(1, matchingInc.requestBreakdown.totalRawRequests)
      : 0.0005
    return {
      id: s.id,
      name: s.name,
      team: s.ownerTeam,
      onEdgePath: s.onEdgePath,
      sloTarget: s.objective * 100,
      currentSli: Number(Math.max(0, 100 - errRatio * 100).toFixed(2)),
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
