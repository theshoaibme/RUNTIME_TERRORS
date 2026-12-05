import { t as i18nT } from "@cha-bagan/i18n"
import { apiFetch } from "@/lib/api"
import type {
  AgentTrajectoryStep,
  HistoryEvent,
  IncidentStatus,
  NotificationItem,
  PlatformAlert,
  ReasoningAdapter,
  RecoveryAction,
  RoleId,
  SafetyGateResult,
  ScenarioIncident,
  ServiceBudget,
  SeverityLevel,
  TelemetryAdapter,
  UnifiedLogItem,
  WorkerStatusSnapshot,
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
  failureModeMessage?: { key: string; params?: Record<string, string | number> }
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
  nameKey?: string
  condition?: string
  conditionKey?: string
  window?: string
  observationWindow?: string
  recoveryCondition?: string
  recoveryKey?: string
  evidence?: string
  evidenceKey?: string
  evidenceParams?: Record<string, string | number>
  firing: boolean
  lastTransitionAt?: string
}

interface BackendNotification {
  id: string
  incidentId: string
  severity: SeverityLevel
  title: string
  message: string
  params?: Record<string, string | number>
  timestamp: string
  read: boolean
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

function translateI18nOrFallback(
  locale: "bn" | "en",
  key: string,
  params: Record<string, string | number> | undefined,
  fallback: string
): string {
  const translated = i18nT(locale, key, params)
  if (translated === key) return fallback
  return translated.replace(/\{[a-zA-Z0-9_]+\}/g, "—")
}

function localizeRole(role: string): { bn: string; en: string } {
  const normalized = role.trim().toLowerCase()
  if (normalized === "sre" || normalized.includes("sre")) {
    return { bn: "এসআরই অন-কল", en: role }
  }
  if (normalized === "platform" || normalized.includes("platform")) {
    return { bn: "প্ল্যাটফর্ম ইঞ্জিনিয়ার", en: role }
  }
  if (normalized === "owner" || normalized.includes("owner")) {
    return { bn: "সার্ভিস মালিক", en: role }
  }
  if (normalized === "manager" || normalized.includes("manager")) {
    return { bn: "ম্যানেজার", en: role }
  }
  if (normalized === "agent") {
    return { bn: "এআই এজেন্ট", en: "AI Agent" }
  }
  if (normalized === "system") {
    return { bn: "সিস্টেম", en: "System" }
  }
  return { bn: role, en: role }
}

function localizeActionName(action?: string, fallbackId?: string): { bn: string; en: string } {
  const raw = action ?? fallbackId ?? "remediation_action"
  const norm = raw.toLowerCase()
  if (norm.includes("rollback") || norm.includes("revert")) {
    return { bn: "কনফিগ পূর্বাবস্থায় ফেরান", en: raw }
  }
  if (norm.includes("pool") || norm.includes("maxconnections")) {
    return { bn: "কানেকশন পুল সীমা সমন্বয়", en: raw }
  }
  if (norm.includes("scale")) {
    return { bn: "রেপ্লিকা স্কেল সমন্বয়", en: raw }
  }
  if (norm.includes("circuit") || norm.includes("shed")) {
    return { bn: "সার্কিট ব্রেকার / শেডিং সক্রিয়", en: raw }
  }
  if (norm.includes("restart")) {
    return { bn: "পড রিস্টার্ট", en: raw }
  }
  if (norm.includes("human") || norm.includes("escalate")) {
    return { bn: "মানুষের হাতে হস্তান্তর", en: raw }
  }
  return { bn: raw, en: raw }
}

function localizeReversibility(rev?: string): { bn: string; en: string } {
  const norm = (rev ?? "reversible").toLowerCase()
  if (norm.includes("irreversible")) {
    return { bn: "অপরিবর্তনীয়", en: "Irreversible" }
  }
  return { bn: "পূর্বাবস্থায় ফেরানো যায়", en: "Reversible" }
}

function localizeBlastRadius(scope?: string): { bn: string; en: string } {
  const norm = (scope ?? "service").toLowerCase()
  if (norm.includes("cluster") || norm.includes("global")) {
    return { bn: "পুরো ক্লাস্টার", en: "Cluster-wide" }
  }
  if (norm.includes("route")) {
    return { bn: "নির্দিষ্ট রুট", en: "Route scope" }
  }
  return { bn: "একটি সার্ভিস", en: "Single service" }
}

function localizeHistoryNote(eventType: string, note: string): { bn: string; en: string } {
  const ev = eventType.toLowerCase()
  if (ev.includes("replay")) {
    return { bn: "সিনারিও পুনরায় চালানো হয়েছে", en: note }
  }
  if (ev.includes("attribution")) {
    return { bn: "মূল কারণ নির্ণয় সম্পন্ন হয়েছে", en: note }
  }
  if (ev.includes("approv")) {
    return { bn: "সমাধান পরিকল্পনা অনুমোদিত হয়েছে", en: note }
  }
  if (ev.includes("reject")) {
    return { bn: "সমাধান পরিকল্পনা বাতিল করা হয়েছে", en: note }
  }
  if (ev.includes("execut") || ev.includes("action")) {
    return { bn: "সমাধান পদক্ষেপ কার্যকর করা হয়েছে", en: note }
  }
  if (ev.includes("verif")) {
    return { bn: "সমাধানের ফলাফল যাচাই করা হয়েছে", en: note }
  }
  if (ev.includes("resolv") || ev.includes("clos")) {
    return { bn: "ঘটনাটি সমাধান করে বন্ধ করা হয়েছে", en: note }
  }
  if (ev.includes("reopen")) {
    return { bn: "ঘটনাটি পুনরায় খোলা হয়েছে", en: note }
  }
  if (ev.includes("kill")) {
    return { bn: "জরুরি কিল সুইচ চালু করা হয়েছে", en: note }
  }
  if (ev.includes("autonomy")) {
    return { bn: "স্বায়ত্তশাসন স্তর পরিবর্তন করা হয়েছে", en: note }
  }
  if (ev.includes("agent")) {
    return { bn: "এআই এজেন্ট ধাপ সম্পন্ন হয়েছে", en: note }
  }
  return { bn: note, en: note }
}

function localizeTrajectorySummary(allowed: boolean, resultSummary: string): { bn: string; en: string } {
  if (!allowed) {
    return {
      bn: "নিরাপত্তা গার্ডরেল দ্বারা ব্লক ও কোয়ারেন্টাইন করা হয়েছে",
      en: "Blocked and quarantined by safety guardrail",
    }
  }
  if (resultSummary.toLowerCase().includes("quarantined")) {
    return {
      bn: "প্রম্পট ইনজেকশন শনাক্ত করে অবিশ্বস্ত ডেটা হিসেবে কোয়ারেন্টাইন করা হয়েছে",
      en: resultSummary,
    }
  }
  if (resultSummary.toLowerCase().includes("allowed and executed")) {
    return {
      bn: "গার্ডরেইলের মধ্যে ধাপটি অনুমোদিত ও সম্পন্ন হয়েছে",
      en: resultSummary,
    }
  }
  return { bn: resultSummary, en: resultSummary }
}

function localizeAlert(a: BackendAlert): PlatformAlert {
  if (a.nameKey && a.conditionKey && a.recoveryKey) {
    const evKey = a.evidenceKey ?? ""
    return {
      id: a.id,
      title: {
        bn: translateI18nOrFallback("bn", a.nameKey, undefined, a.name ?? a.id),
        en: translateI18nOrFallback("en", a.nameKey, undefined, a.name ?? a.id),
      },
      plainMeaning: {
        bn: evKey
          ? translateI18nOrFallback("bn", evKey, a.evidenceParams, a.evidence ?? a.condition ?? a.id)
          : (a.evidence ?? a.condition ?? a.id),
        en: evKey
          ? translateI18nOrFallback("en", evKey, a.evidenceParams, a.evidence ?? a.condition ?? a.id)
          : (a.evidence ?? a.condition ?? a.id),
      },
      condition: {
        bn: translateI18nOrFallback("bn", a.conditionKey, undefined, a.condition ?? "-"),
        en: translateI18nOrFallback("en", a.conditionKey, undefined, a.condition ?? "-"),
      },
      window: a.observationWindow ?? a.window ?? "5m",
      recoveryCondition: {
        bn: translateI18nOrFallback("bn", a.recoveryKey, undefined, a.recoveryCondition ?? "-"),
        en: translateI18nOrFallback("en", a.recoveryKey, undefined, a.recoveryCondition ?? "-"),
      },
      firing: a.firing,
      lastChangedAt: formatUtc6(a.lastTransitionAt),
    }
  }
  const norm = `${a.id} ${a.name ?? ""}`.toLowerCase()
  if (norm.includes("no_data") || norm.includes("nodata")) {
    return {
      id: a.id,
      title: { bn: "টেলিমেট্রি ডেটা অনুপস্থিত", en: a.name ?? "No Telemetry Data" },
      plainMeaning: { bn: "নির্ধারিত সময়ে কোনো মেট্রিক ডেটা পাওয়া যায়নি।", en: a.condition ?? "No metric samples received" },
      condition: { bn: "মেট্রিক স্যাম্পল = ০", en: a.condition ?? "-" },
      window: a.window ?? "5m",
      recoveryCondition: { bn: "নিয়মিত মেট্রিক প্রবাহ পুনরায় শুরু হলে", en: a.recoveryCondition ?? "-" },
      firing: a.firing,
      lastChangedAt: formatUtc6(a.lastTransitionAt),
    }
  }
  if (norm.includes("scrape") || norm.includes("gap")) {
    return {
      id: a.id,
      title: { bn: "স্ক্র্যাপ গ্যাপ সতর্কতা", en: a.name ?? "Scrape Gap Detected" },
      plainMeaning: { bn: "মেট্রিক সংগ্রহে ৬০ সেকেন্ডের বেশি বিরতি পাওয়া গেছে।", en: a.condition ?? "Scrape interval exceeded 60s" },
      condition: { bn: "বিরতি > ৬০ সেকেন্ড", en: a.condition ?? "-" },
      window: a.window ?? "5m",
      recoveryCondition: { bn: "স্ক্র্যাপ বিরতি স্বাভাবিক হলে", en: a.recoveryCondition ?? "-" },
      firing: a.firing,
      lastChangedAt: formatUtc6(a.lastTransitionAt),
    }
  }
  if (norm.includes("worker") || norm.includes("stall")) {
    return {
      id: a.id,
      title: { bn: "আউটবক্স ওয়ার্কার স্থবির", en: a.name ?? "Worker Stall" },
      plainMeaning: { bn: "ব্যাকগ্রাউন্ড ওয়ার্কারের হার্টবিট সময়মতো পাওয়া যায়নি।", en: a.condition ?? "Worker heartbeat stale" },
      condition: { bn: "হার্টবিট বিলম্বিত", en: a.condition ?? "-" },
      window: a.window ?? "5m",
      recoveryCondition: { bn: "ওয়ার্কার হার্টবিট সক্রিয় হলে", en: a.recoveryCondition ?? "-" },
      firing: a.firing,
      lastChangedAt: formatUtc6(a.lastTransitionAt),
    }
  }
  return {
    id: a.id,
    title: { bn: a.name ?? a.id, en: a.name ?? a.id },
    plainMeaning: { bn: a.condition ?? a.id, en: a.condition ?? a.id },
    condition: { bn: a.condition ?? "-", en: a.condition ?? "-" },
    window: a.window ?? "5m",
    recoveryCondition: { bn: a.recoveryCondition ?? "-", en: a.recoveryCondition ?? "-" },
    firing: a.firing,
    lastChangedAt: formatUtc6(a.lastTransitionAt),
  }
}

function localizeNotification(n: BackendNotification): NotificationItem {
  const titleMap: Record<string, { bn: string; en: string }> = {
    "notif.approve": { bn: "সমাধান পরিকল্পনা অনুমোদিত", en: "Remediation Plan Approved" },
    "notif.approved": { bn: "সমাধান পরিকল্পনা অনুমোদিত", en: "Remediation Plan Approved" },
    "notif.reject": { bn: "সমাধান পরিকল্পনা বাতিল", en: "Remediation Plan Rejected" },
    "notif.rejected": { bn: "সমাধান পরিকল্পনা বাতিল", en: "Remediation Plan Rejected" },
    "notif.escalate": { bn: "ঘটনা এস্কেলেট করা হয়েছে", en: "Incident Escalated" },
    "notif.escalated": { bn: "ঘটনা এস্কেলেট করা হয়েছে", en: "Incident Escalated" },
    "notif.actionExecuted": { bn: "সমাধান পদক্ষেপ কার্যকর হয়েছে", en: "Remediation Action Executed" },
    "notif.incidentResolved": { bn: "ঘটনা সমাধান ও বন্ধ হয়েছে", en: "Incident Resolved & Closed" },
    "notif.guardrailBlocked": { bn: "গার্ডরেইল অ্যাকশন ব্লক করেছে", en: "Blocked by Safety Guardrail" },
    "notif.killSwitch": { bn: "জরুরি কিল সুইচ চালু হয়েছে", en: "Global Kill Switch Activated" },
  }

  const mergedParams: Record<string, string | number> = {
    scenarioId: n.incidentId.replace(/^INC-/, "") || n.incidentId,
    ...(n.params ?? {}),
  }

  const mappedTitle = titleMap[n.title]
    ? titleMap[n.title]
    : n.title.includes(".")
      ? {
          bn: translateI18nOrFallback("bn", n.title, mergedParams, n.title),
          en: translateI18nOrFallback("en", n.title, mergedParams, n.title),
        }
      : {
          bn: `নতুন ঘটনা: ${n.incidentId}`,
          en: n.title,
        }

  const mappedMessage = n.message.includes(".")
    ? {
        bn: translateI18nOrFallback("bn", n.message, mergedParams, n.message),
        en: translateI18nOrFallback("en", n.message, mergedParams, n.message),
      }
    : {
        bn: `${n.incidentId} • ${mappedTitle.bn}`,
        en: n.message,
      }

  return {
    id: n.id,
    incidentId: n.incidentId,
    severity: n.severity || "SEV-2",
    title: mappedTitle,
    message: mappedMessage,
    timestamp: formatUtc6(n.timestamp),
    read: Boolean(n.read),
  }
}

export async function markNotificationReadApi(id: string): Promise<void> {
  await apiFetch(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" })
}

export async function markAllNotificationsReadApi(): Promise<void> {
  await apiFetch("/notifications/read-all", { method: "POST" })
}

export interface ServerDegradedReason {
  id: string
  key: string
  params?: Record<string, string | number>
  since: string
  message: string
}

export async function fetchBackendState(activeIncidentId?: string): Promise<{
  services: ServiceBudget[]
  incidents: ScenarioIncident[]
  alerts: PlatformAlert[]
  notifications: NotificationItem[]
  reasoningAdapter: ReasoningAdapter
  telemetryAdapter: TelemetryAdapter
  strictLiveMode: boolean
  killSwitchActive: boolean
  serverReadOnly: boolean
  degradedReasons: ServerDegradedReason[]
}> {
  const [svcRes, incRes, alertRes, notifRes, adpRes, cfgRes] = await Promise.all([
    apiFetch<{ services: BackendService[] }>("/services"),
    apiFetch<{ incidents: BackendIncident[] }>("/incidents"),
    apiFetch<{
      alerts: BackendAlert[]
      platform?: { readOnly?: boolean; degradedReasons?: ServerDegradedReason[] }
    }>("/alerts"),
    apiFetch<{ notifications: BackendNotification[] }>("/notifications").catch(() => ({
      notifications: [] as BackendNotification[],
    })),
    apiFetch<{ adapters: { reasoning?: string; metrics?: string; telemetry?: string } }>(
      "/adapter-switch"
    ),
    apiFetch<{ strictLiveMode?: boolean; killSwitchActive?: boolean }>("/config/platform").catch(() => ({
      strictLiveMode: false,
      killSwitchActive: false,
    })),
  ])

  const rawIncidents = incRes.incidents ?? []
  const detailed = await Promise.all(
    rawIncidents.map(async (inc, idx) => {
      if (idx >= 5 && inc.id !== activeIncidentId) {
        return { incident: inc, history: [], trajectory: [] }
      }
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
    const evidence = attr?.evidenceLinks ?? []
    const metricEv = evidence.find((e) => e.type === "metric")
    const logEv = evidence.find((e) => e.type === "log")
    const spanEv = evidence.find((e) => e.type === "span")

    const mappedPlan: RecoveryAction[] = (incident.plan?.actions ?? []).map((a, idx) => ({
      id: a.id,
      actionKey: a.action,
      ladderStep: a.ladderLevel ?? idx + 1,
      actionName: localizeActionName(a.action, a.id),
      target: a.target ?? incident.serviceId,
      idempotencyClass: a.idempotencyClass ?? "idempotent",
      reversibility: localizeReversibility(a.reversibility),
      blastRadius: localizeBlastRadius(a.blastRadiusScope),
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
        summary: localizeTrajectorySummary(allowed, st.resultSummary),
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
      role: localizeRole(h.role),
      eventType: h.eventType,
      note: localizeHistoryNote(h.eventType, h.note),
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
      plainSummary: {
        bn: translateI18nOrFallback(
          "bn",
          `scenario.${incident.scenarioId}.description`,
          undefined,
          incident.summary
        ),
        en: incident.summary,
      },
      service: incident.serviceId,
      affectedRoutes: incident.blastRadius?.affectedRoutes ?? [],
      status: incident.status,
      severity: (incident.severity as SeverityLevel) || "SEV-2",
      severityReason: {
        bn: translateI18nOrFallback(
          "bn",
          `scenario.${incident.scenarioId}.description`,
          undefined,
          incident.summary
        ),
        en: incident.summary,
      },
      isActuallyBurning: (sli.singleWindowBurnRate5m ?? 0) >= 14.4,
      isAutoFixSafe: mappedPlan.some((p) => !p.requiresApproval),
      budgetRemainingPct: Number((sli.errorBudgetRemainingPercent ?? 100).toFixed(2)),
      budgetConsumedPct: Number((sli.errorBudgetConsumedPercent ?? 0).toFixed(2)),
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
          bn: attr?.failureModeMessage?.key
            ? translateI18nOrFallback(
                "bn",
                attr.failureModeMessage.key,
                attr.failureModeMessage.params,
                translateI18nOrFallback(
                  "bn",
                  `scenario.${incident.scenarioId}.description`,
                  undefined,
                  attr?.mechanism ?? incident.summary
                )
              )
            : translateI18nOrFallback(
                "bn",
                `scenario.${incident.scenarioId}.description`,
                undefined,
                attr?.mechanism ?? incident.summary
              ),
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
      autonomyLevel: incident.autonomyLevel,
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

  const alerts: PlatformAlert[] = (alertRes.alerts ?? []).map(localizeAlert)

  const notifications: NotificationItem[] = (notifRes.notifications ?? []).map(localizeNotification)

  const reasoningAdapter: ReasoningAdapter =
    adpRes.adapters?.reasoning === "rules"
      ? "rules"
      : adpRes.adapters?.reasoning === "fault"
        ? "fault"
        : "llm"
  const rawTelemetry = adpRes.adapters?.metrics ?? adpRes.adapters?.telemetry
  const telemetryAdapter: TelemetryAdapter =
    rawTelemetry === "live" || rawTelemetry === "live-otel" ? "live" : "fixture"

  return {
    services,
    incidents,
    alerts,
    notifications,
    reasoningAdapter,
    telemetryAdapter,
    strictLiveMode: Boolean(cfgRes?.strictLiveMode),
    killSwitchActive: Boolean(cfgRes?.killSwitchActive),
    serverReadOnly: Boolean(alertRes.platform?.readOnly),
    degradedReasons: alertRes.platform?.degradedReasons ?? [],
  }
}

let activeFrontendRole: RoleId = "sre"

export function setActiveBackendRole(role: RoleId) {
  activeFrontendRole = role
}

export function toBackendRole(role: RoleId): string {
  switch (role) {
    case "platform":
      return "platform-engineer"
    case "owner":
      return "service-owner"
    case "manager":
      return "engineering-manager"
    case "sre":
    default:
      return "sre-on-call"
  }
}

export async function postBackendAction(
  path: string,
  method = "POST",
  body?: unknown,
  roleOverride?: RoleId,
  timeoutMs?: number
) {
  return apiFetch<unknown>(path, {
    method,
    timeoutMs,
    headers: {
      "X-Actor-Role": toBackendRole(roleOverride ?? activeFrontendRole),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

export async function fetchWorkerStatus(): Promise<WorkerStatusSnapshot> {
  return apiFetch<WorkerStatusSnapshot>("/workers/status")
}

export async function triggerWorkerTick(): Promise<{ processed: boolean; outboxId?: string }> {
  return apiFetch<{ processed: boolean; outboxId?: string }>("/workers/tick", {
    method: "POST",
    headers: {
      "X-Actor-Role": toBackendRole(activeFrontendRole),
    },
  })
}

export async function retryOutboxEntry(id: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/workers/outbox/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    headers: {
      "X-Actor-Role": toBackendRole(activeFrontendRole),
    },
  })
}

export async function fetchUnifiedLogs(params: {
  type?: string
  level?: string
  service?: string
  scenario?: string
  q?: string
  limit?: number
  lang?: string
}): Promise<{ logs: UnifiedLogItem[]; total: number }> {
  const qs = new URLSearchParams()
  if (params.type && params.type !== "all") qs.set("type", params.type)
  if (params.level && params.level !== "ALL") qs.set("level", params.level)
  if (params.service && params.service !== "ALL") qs.set("service", params.service)
  if (params.scenario && params.scenario !== "ALL") qs.set("scenario", params.scenario)
  if (params.q) qs.set("q", params.q)
  if (params.limit) qs.set("limit", String(params.limit))
  if (params.lang) qs.set("lang", params.lang)
  const suffix = qs.toString() ? `?${qs.toString()}` : ""
  return apiFetch<{ logs: UnifiedLogItem[]; total: number }>(`/logs${suffix}`)
}

export interface ChangeRevisionItem {
  id: string
  source: string
  object_kind: string
  object_name: string
  field: string
  previous_value: string
  current_value: string
  commit_sha: string
  author: string
  committed_at: string
  message: string
  is_emergency: boolean
}

export async function fetchRevisions(scenarioCode: string): Promise<ChangeRevisionItem[]> {
  const res = await apiFetch<{ revisions: ChangeRevisionItem[] }>(
    `/revisions?scenario=${encodeURIComponent(scenarioCode)}`
  )
  return res.revisions ?? []
}
