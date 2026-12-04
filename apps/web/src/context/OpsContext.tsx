import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { INITIAL_ALERTS, INITIAL_SCENARIOS, INITIAL_SERVICES } from "@/data/scenarios"
import { INITIAL_USERS } from "@/data/users"
import { useLanguage } from "@/i18n/context"
import { ApiError, USE_FIXTURES } from "@/lib/api"
import { checkBackendReady, fetchBackendState, postBackendAction } from "@/lib/backend-sync"
import { toast } from "@/components/ui/toast"
import type {
  AutonomyLevel,
  ExclusionConfig,
  HistoryEvent,
  NavSection,
  PlatformAlert,
  ReasoningAdapter,
  RoleId,
  ScenarioIncident,
  ServiceBudget,
  TelemetryAdapter,
  UserAccount,
} from "@/types/ops"

interface ComputedSli {
  rawErrorRatePct: number
  userVisibleErrorRatePct: number
  effectiveRequests: number
  effectiveFailures: number
  removedCanary: number
  removedRateLimited: number
  removedRetries: number
  sliWithoutCanaryPct: number
  sliWithoutRateLimitPct: number
  sliWithoutRetriesPct: number
  burnRate: number
  sliSuccessPct: number
  isBurningAboveTarget: boolean
}

interface OpsState {
  activeNav: NavSection
  currentUserId: string | null
  users: UserAccount[]
  autonomy: AutonomyLevel
  reasoningAdapter: ReasoningAdapter
  telemetryAdapter: TelemetryAdapter
  degradedMode: boolean
  activeScenarioId: string
  exclusions: ExclusionConfig
  scenarios: ScenarioIncident[]
  services: ServiceBudget[]
  alerts: PlatformAlert[]
}

interface LiveSample {
  sli: number
  budget: number
  burnRate: number
  activeCount: number
}

interface OpsContextValue extends OpsState {
  currentUser: UserAccount | null
  role: RoleId
  isLoading: boolean
  backendConnected: boolean
  liveSamples: LiveSample[]
  activeScenario: ScenarioIncident
  computedSli: ComputedSli
  setActiveNav: (nav: NavSection) => void
  loginWithCredentials: (email: string, password: string) => boolean
  loginAsDemoUser: (userId: string) => void
  logout: () => void
  updateProfile: (patch: { nameBn: string; nameEn: string; email: string; team: string; phone: string }) => void
  setAutonomy: (level: AutonomyLevel) => void
  triggerKillSwitch: () => void
  setDegradedMode: (enabled: boolean) => void
  setActiveScenarioId: (id: string) => void
  updateExclusions: (patch: Partial<ExclusionConfig>) => void
  approveAction: (actionId: string) => void
  executeAction: (actionId: string) => void
  replayAction: (actionId: string) => void
  rejectToReview: () => void
  escalateIncident: () => void
  verifyRecovery: () => void
  closeIncident: () => void
  reopenIncident: (reason: string) => void
  editPlanAction: (actionId: string, newTitle: string, newTarget: string) => void
  takeOverAgent: () => void
  setAdapters: (patch: { reasoningAdapter?: ReasoningAdapter; telemetryAdapter?: TelemetryAdapter }) => void
  correctAttribution: (newObjectName: string, newField: string, note: string) => void
  answerClarification: (optionIndex: number) => void
  resetDemo: () => void
}

const STORAGE_KEY = "chabagan-ops-state-v2"

const DEFAULT_EXCLUSIONS: ExclusionConfig = {
  excludeCanary: true,
  excludeRateLimited: true,
  excludeRetries: true,
  sloObjective: 99.9,
}

const OpsContext = createContext<OpsContextValue | null>(null)

function nowUtc6(): string {
  const now = new Date()
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000
  const bst = new Date(utcMs + 6 * 3600000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${bst.getFullYear()}-${pad(bst.getMonth() + 1)}-${pad(bst.getDate())} ${pad(bst.getHours())}:${pad(bst.getMinutes())}:${pad(bst.getSeconds())} UTC+6`
}

function loadInitialState(): OpsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as OpsState
      if (parsed && Array.isArray(parsed.scenarios) && parsed.scenarios.length > 0) {
        return parsed
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return {
    activeNav: "overview",
    currentUserId: null,
    users: INITIAL_USERS,
    autonomy: "L2",
    reasoningAdapter: "llm",
    telemetryAdapter: "fixture",
    degradedMode: false,
    activeScenarioId: INITIAL_SCENARIOS[0].id,
    exclusions: DEFAULT_EXCLUSIONS,
    scenarios: INITIAL_SCENARIOS,
    services: INITIAL_SERVICES,
    alerts: INITIAL_ALERTS,
  }
}

export function OpsProvider({ children }: { children: React.ReactNode }) {
  const { lang } = useLanguage()
  const [state, setState] = useState<OpsState>(loadInitialState)
  const [isLoading, setIsLoading] = useState(false)
  const [backendConnected, setBackendConnected] = useState(false)
  const [liveSamples, setLiveSamples] = useState<LiveSample[]>([])

  const syncFromBackend = async () => {
    try {
      let data = await fetchBackendState()
      if (data.incidents.length === 0) {
        await postBackendAction("/scenarios/A/replay", "POST", {})
        data = await fetchBackendState()
      }
      setState((p) => {
        const nextScenarios = data.incidents.length > 0 ? data.incidents : p.scenarios
        const nextId =
          data.incidents.length > 0 && !data.incidents.some((i) => i.id === p.activeScenarioId)
            ? data.incidents[0].id
            : p.activeScenarioId
        const active = nextScenarios.find((s) => s.id === nextId) ?? nextScenarios[0]
        const activeCount = nextScenarios.filter((s) => s.status !== "RESOLVED").length
        const errPct =
          (active.requestBreakdown.userVisibleFailedRequests /
            Math.max(1, active.requestBreakdown.totalRawRequests)) *
          100
        const sli = Number(Math.max(0, 100 - errPct).toFixed(2))
        const burnRate = Number(
          (errPct / Math.max(0.01, 100 - p.exclusions.sloObjective)).toFixed(1)
        )
        setLiveSamples((prev) => [
          ...prev.slice(-7),
          { sli, budget: active.budgetRemainingPct, burnRate, activeCount },
        ])
        return {
          ...p,
          services: data.services.length > 0 ? data.services : p.services,
          scenarios: nextScenarios,
          activeScenarioId: nextId,
          alerts: data.alerts.length > 0 ? data.alerts : p.alerts,
          reasoningAdapter: data.reasoningAdapter,
          telemetryAdapter: data.telemetryAdapter,
        }
      })
    } catch {
      // keep existing state if sync fails
    }
  }

  useEffect(() => {
    if (USE_FIXTURES) return
    let active = true
    const poll = async () => {
      const ready = await checkBackendReady()
      if (!active) return
      setBackendConnected(ready)
      if (ready) {
        await syncFromBackend()
      }
    }
    void poll()
    const timer = setInterval(() => {
      void poll()
    }, 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  const runBackendSync = (fn: () => Promise<unknown>) => {
    if (!backendConnected) return
    void fn()
      .then(() => syncFromBackend())
      .catch((err) => {
        if (err instanceof ApiError) {
          toast.add({ title: `${err.status}: ${err.message}`, type: "error" })
        }
        void syncFromBackend()
      })
  }

  const triggerBriefLoad = () => {
    setIsLoading(true)
    setTimeout(() => setIsLoading(false), 160)
  }

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  )

  const role: RoleId = currentUser?.role ?? "sre"

  const activeScenario = useMemo(
    () => state.scenarios.find((s) => s.id === state.activeScenarioId) ?? state.scenarios[0],
    [state.scenarios, state.activeScenarioId]
  )

  const computedSli = useMemo<ComputedSli>(() => {
    const b = activeScenario.requestBreakdown
    const rawErrorRatePct = (b.rawFailedRequests / Math.max(1, b.totalRawRequests)) * 100

    const removedCanary = state.exclusions.excludeCanary ? b.canaryRequests : 0
    const removedCanaryFail = state.exclusions.excludeCanary ? b.canaryFailedRequests : 0

    const removedRateLimited = state.exclusions.excludeRateLimited ? b.rateLimitedRequests : 0
    const removedRetries = state.exclusions.excludeRetries ? b.duplicateRetryRequests : 0

    const effectiveRequests = Math.max(
      1,
      b.totalRawRequests - removedCanary - removedRateLimited - removedRetries
    )
    const effectiveFailures = Math.max(
      0,
      b.rawFailedRequests - removedCanaryFail - removedRateLimited - removedRetries
    )

    const userVisibleErrorRatePct = activeScenario.verifiedRecovered
      ? 0.04
      : (effectiveFailures / effectiveRequests) * 100

    const sliSuccessPct = Math.max(0, 100 - userVisibleErrorRatePct)
    const errorBudgetAllowedPct = Math.max(0.01, 100 - state.exclusions.sloObjective)
    const burnRate = Number((userVisibleErrorRatePct / errorBudgetAllowedPct).toFixed(1))

    const calcSliWithout = (addReq: number, addFail: number) => {
      const reqs = Math.max(1, effectiveRequests + addReq)
      const fails = Math.max(0, effectiveFailures + addFail)
      return Number(Math.max(0, 100 - (fails / reqs) * 100).toFixed(2))
    }

    return {
      rawErrorRatePct: Number(rawErrorRatePct.toFixed(2)),
      userVisibleErrorRatePct: Number(userVisibleErrorRatePct.toFixed(2)),
      effectiveRequests,
      effectiveFailures,
      removedCanary,
      removedRateLimited,
      removedRetries,
      sliWithoutCanaryPct: calcSliWithout(
        state.exclusions.excludeCanary ? b.canaryRequests : 0,
        state.exclusions.excludeCanary ? b.canaryFailedRequests : 0
      ),
      sliWithoutRateLimitPct: calcSliWithout(
        state.exclusions.excludeRateLimited ? b.rateLimitedRequests : 0,
        state.exclusions.excludeRateLimited ? b.rateLimitedRequests : 0
      ),
      sliWithoutRetriesPct: calcSliWithout(
        state.exclusions.excludeRetries ? b.duplicateRetryRequests : 0,
        state.exclusions.excludeRetries ? b.duplicateRetryRequests : 0
      ),
      burnRate,
      sliSuccessPct: Number(sliSuccessPct.toFixed(2)),
      isBurningAboveTarget: burnRate >= 14.4,
    }
  }, [activeScenario, state.exclusions])

  const appendHistory = (
    scenario: ScenarioIncident,
    eventType: string,
    actor: string,
    roleBn: string,
    roleEn: string,
    noteBn: string,
    noteEn: string
  ): HistoryEvent[] => [
    {
      id: `EVT-${Date.now().toString().slice(-5)}`,
      timestamp: nowUtc6(),
      actor,
      role: { bn: roleBn, en: roleEn },
      eventType,
      note: { bn: noteBn, en: noteEn },
    },
    ...scenario.history,
  ]

  const updateActiveScenario = (updater: (s: ScenarioIncident) => ScenarioIncident) => {
    setState((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) => (s.id === prev.activeScenarioId ? updater(s) : s)),
    }))
  }

  const notify = (bn: string, en: string, type: "success" | "error" | "info" = "info") => {
    toast.add({
      title: lang === "bn" ? bn : en,
      type,
    })
  }

  const setActiveNav = (activeNav: NavSection) => {
    triggerBriefLoad()
    setState((p) => ({ ...p, activeNav }))
  }

  const loginWithCredentials = (email: string, password: string): boolean => {
    const found = state.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password
    )
    if (!found) return false
    setState((p) => ({ ...p, currentUserId: found.id, activeNav: "overview" }))
    notify(`স্বাগতম, ${found.name.bn}!`, `Welcome back, ${found.name.en}!`, "success")
    return true
  }

  const loginAsDemoUser = (userId: string) => {
    const found = state.users.find((u) => u.id === userId)
    if (!found) return
    setState((p) => ({ ...p, currentUserId: found.id, activeNav: "overview" }))
    notify(`স্বাগতম, ${found.name.bn}!`, `Signed in as ${found.name.en}`, "success")
  }

  const logout = () => {
    setState((p) => ({ ...p, currentUserId: null, activeNav: "overview" }))
    notify("লগআউট সম্পন্ন হয়েছে", "Signed out", "info")
  }

  const updateProfile = (patch: {
    nameBn: string
    nameEn: string
    email: string
    team: string
    phone: string
  }) => {
    if (!currentUser) return
    setState((p) => ({
      ...p,
      users: p.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              name: {
                bn: patch.nameBn.trim() || u.name.bn,
                en: patch.nameEn.trim() || u.name.en,
              },
              email: patch.email.trim() || u.email,
              team: patch.team.trim() || u.team,
              phone: patch.phone.trim() || u.phone,
            }
          : u
      ),
    }))
    notify("প্রোফাইল তথ্য সংরক্ষণ করা হয়েছে", "Profile updated", "success")
  }
  const setAutonomy = (autonomy: AutonomyLevel) => {
    setState((p) => ({ ...p, autonomy }))
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/agent/autonomy`, "POST", {
        level: autonomy,
        actor: currentUser?.email ?? role,
      })
    )
    notify(
      `স্বাধীনতার স্তর ${autonomy} এ পরিবর্তন করা হয়েছে`,
      `Autonomy level changed to ${autonomy}`,
      "info"
    )
  }

  const triggerKillSwitch = () => {
    setState((p) => ({
      ...p,
      autonomy: "L0",
      scenarios: p.scenarios.map((s) =>
        s.id === p.activeScenarioId
          ? {
              ...s,
              status: "ESCALATED",
              history: appendHistory(
                s,
                "incident_escalated",
                role,
                "অপারেটর (Kill Switch)",
                "Operator (Kill Switch)",
                "জরুরি থামানোর বোতাম চাপা হয়েছে — এজেন্ট L0 মোডে নামানো হয়েছে।",
                "Emergency Kill Switch pressed — agent dropped to L0."
              ),
            }
          : s
      ),
    }))
    notify(
      "জরুরি থামানো হয়েছে! সব এআই কাজ L0 মোডে বন্ধ।",
      "Kill Switch activated! Agent dropped to L0.",
      "error"
    )
    runBackendSync(() =>
      postBackendAction("/agent/kill-switch", "POST", {
        active: true,
        actor: currentUser?.email ?? role,
      })
    )
  }

  const setDegradedMode = (degradedMode: boolean) => {
    setState((p) => ({ ...p, degradedMode }))
    notify(
      degradedMode ? "সীমিত মোড (শুধু দেখা যাবে) চালু হয়েছে" : "স্বাভাবিক মোড চালু হয়েছে",
      degradedMode ? "Read-only degraded mode enabled" : "Normal mode restored",
      degradedMode ? "error" : "success"
    )
  }

  const setActiveScenarioId = (activeScenarioId: string) => {
    triggerBriefLoad()
    setState((p) => ({ ...p, activeScenarioId }))
  }

  const updateExclusions = (patch: Partial<ExclusionConfig>) => {
    setState((p) => {
      const nextExclusions = { ...p.exclusions, ...patch }
      runBackendSync(() =>
        postBackendAction("/slo/config", "PATCH", {
          exclusions: [
            { id: "canary", name: "canary", enabled: nextExclusions.excludeCanary },
            { id: "rate_limit", name: "rate_limit", enabled: nextExclusions.excludeRateLimited },
            { id: "retries", name: "retries", enabled: nextExclusions.excludeRetries },
          ],
        })
      )
      return { ...p, exclusions: nextExclusions }
    })
  }

  const approveAction = (actionId: string) => {
    if (state.degradedMode) {
      notify("সীমিত মোডে অনুমোদন দেওয়া যাবে না", "Cannot approve in Degraded Mode", "error")
      return
    }
    updateActiveScenario((s) => ({
      ...s,
      status: "AWAITING_APPROVAL",
      plan: s.plan.map((a) => (a.id === actionId ? { ...a, status: "approved" } : a)),
      history: appendHistory(
        s,
        "approval_requested",
        role,
        "মানব অনুমোদনকারী",
        "Human Approver",
        `${actionId} অ্যাকশনটি অনুমোদিত হয়েছে।`,
        `Action ${actionId} approved by human operator.`
      ),
    }))
    notify("অ্যাকশনটি অনুমোদিত হয়েছে", "Action approved", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/approvals`, "POST", {
        actionId,
        decision: "approve",
        actor: currentUser?.email ?? role,
      })
    )
  }

  const executeAction = (actionId: string) => {
    if (state.degradedMode) {
      notify("সীমিত মোডে কোনো অ্যাকশন চালানো যাবে না", "Cannot execute in Degraded Mode", "error")
      return
    }
    const action = activeScenario.plan.find((a) => a.id === actionId)
    if (!action) return
    if (action.requiresApproval && action.status !== "approved" && state.autonomy !== "L3") {
      notify(
        "আগে মানুষের অনুমোদন দিন (নিরাপত্তা গেট)",
        "Human approval required first (Safety Gate)",
        "error"
      )
      return
    }
    updateActiveScenario((s) => ({
      ...s,
      status: "VERIFYING",
      plan: s.plan.map((a) => (a.id === actionId ? { ...a, status: "executed" } : a)),
      history: appendHistory(
        s,
        "action_executed",
        role,
        "অপারেটর",
        "Operator",
        `${actionId} কার্যকর হয়েছে — এখন সুস্থতা যাচাই চলছে।`,
        `Executed ${actionId} — moved to VERIFYING.`
      ),
    }))
    notify(
      "সমাধান কার্যকর হয়েছে! এখন সুস্থতা যাচাই করুন।",
      "Action executed! Verify recovery next.",
      "success"
    )
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/actions`, "POST", {
        actionId,
        actor: currentUser?.email ?? role,
        idempotencyKey: `${activeScenario.id}-${actionId}`,
      })
    )
  }

  const replayAction = (actionId: string) => {
    updateActiveScenario((s) => ({
      ...s,
      history: appendHistory(
        s,
        "action_replayed",
        role,
        "সিস্টেম (Idempotency)",
        "System (Idempotency)",
        `${actionId} পুনরায় পাঠানো হয়েছিল — ডাবল কাজ আটকে দেওয়া হয়েছে (200 OK)।`,
        `Duplicate submission of ${actionId} suppressed — no side effect repeated (200 OK).`
      ),
    }))
    notify(
      "ডাবল রিকোয়েস্ট আটকানো হয়েছে! কোনো কাজ দুবার হয়নি।",
      "Duplicate replay suppressed! Side effect applied only once.",
      "info"
    )
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/actions`, "POST", {
        actionId,
        actor: currentUser?.email ?? role,
        idempotencyKey: `${activeScenario.id}-${actionId}`,
      })
    )
  }

  const rejectToReview = () => {
    updateActiveScenario((s) => ({
      ...s,
      status: "NEEDS_REVIEW",
      history: appendHistory(
        s,
        "action_refused",
        role,
        "অপারেটর",
        "Operator",
        "প্রস্তাবিত সমাধান বাতিল করে পর্যালোচনায় পাঠানো হয়েছে।",
        "Plan rejected and returned to NEEDS_REVIEW."
      ),
    }))
    notify("পর্যালোচনায় পাঠানো হয়েছে", "Returned to review", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/approvals`, "POST", {
        decision: "reject",
        actor: currentUser?.email ?? role,
      })
    )
  }

  const escalateIncident = () => {
    updateActiveScenario((s) => ({
      ...s,
      status: "ESCALATED",
      history: appendHistory(
        s,
        "incident_escalated",
        role,
        "অপারেটর",
        "Operator",
        "স্বয়ংক্রিয় কাজ থামিয়ে মানুষের হাতে হস্তান্তর করা হয়েছে।",
        "Escalated to human ownership."
      ),
    }))
    notify("মানুষের হাতে হস্তান্তর করা হয়েছে", "Escalated to human", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/approvals`, "POST", {
        decision: "escalate",
        actor: currentUser?.email ?? role,
      })
    )
  }

  const verifyRecovery = () => {
    updateActiveScenario((s) => ({
      ...s,
      status: "VERIFYING",
      verifiedRecovered: true,
      isActuallyBurning: false,
      history: appendHistory(
        s,
        "recovery_verified",
        role,
        "যাচাইকারী",
        "Verifier",
        "গ্রাহক-দৃশ্যমান ত্রুটি ০.০৪% এ নেমেছে — সুস্থতা নিশ্চিত।",
        "User-visible error rate dropped to 0.04% — recovery verified."
      ),
    }))
    notify("সার্ভিস সুস্থ হয়েছে! এখন ঘটনা বন্ধ করতে পারবেন।", "Recovery verified! Ready to close.", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/verification`, "POST", {
        causeRemoved: true,
        symptomResolved: true,
        actor: currentUser?.email ?? role,
      })
    )
  }

  const closeIncident = () => {
    if (!activeScenario.verifiedRecovered) {
      updateActiveScenario((s) => ({
        ...s,
        history: appendHistory(
          s,
          "action_refused",
          role,
          "সিস্টেম গেট",
          "System Gate",
          "বন্ধ করার চেষ্টা বাতিল: আগে সার্ভিস সুস্থ হয়েছে কিনা যাচাই করুন।",
          "Closure refused (409): recovery must be verified before closing."
        ),
      }))
      notify(
        "এখনো বন্ধ করা যাবে না! আগে সুস্থতা যাচাই করুন।",
        "Closure refused! Verify recovery before closing.",
        "error"
      )
      return
    }
    updateActiveScenario((s) => ({
      ...s,
      status: "RESOLVED",
      history: appendHistory(
        s,
        "incident_resolved",
        role,
        "অপারেটর",
        "Operator",
        "ঘটনাটি আনুষ্ঠানিকভাবে সমাধান ও বন্ধ করা হয়েছে।",
        "Incident resolved and closed with verified recovery."
      ),
    }))
    notify("ঘটনাটি সফলভাবে বন্ধ করা হয়েছে", "Incident closed successfully", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/closure`, "POST", {
        actor: currentUser?.email ?? role,
        recoverySummary: "Verified in UI",
      })
    )
  }

  const reopenIncident = (reason: string) => {
    updateActiveScenario((s) => ({
      ...s,
      status: "ATTRIBUTING",
      verifiedRecovered: false,
      history: appendHistory(
        s,
        "incident_reopened",
        role,
        "অপারেটর",
        "Operator",
        `ঘটনা পুনরায় খোলা হয়েছে: ${reason}`,
        `Incident reopened: ${reason}`
      ),
    }))
    notify("ঘটনাটি পুনরায় খোলা হয়েছে", "Incident reopened", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/reopen`, "POST", {
        actor: currentUser?.email ?? role,
        reason,
      })
    )
  }

  const editPlanAction = (actionId: string, newTitle: string, newTarget: string) => {
    updateActiveScenario((s) => ({
      ...s,
      plan: s.plan.map((a) =>
        a.id === actionId
          ? {
              ...a,
              actionName: { bn: newTitle, en: newTitle },
              target: newTarget,
            }
          : a
      ),
      history: appendHistory(
        s,
        "plan_edited",
        role,
        "অপারেটর",
        "Operator",
        `${actionId} পরিকল্পনা সংশোধন করা হয়েছে: ${newTitle}`,
        `Edited plan step ${actionId}: ${newTitle}`
      ),
    }))
    notify("সমাধানের ধাপ সংশোধিত হয়েছে", "Plan step updated", "success")
  }

  const takeOverAgent = () => {
    updateActiveScenario((s) => ({
      ...s,
      status: "ESCALATED",
      history: appendHistory(
        s,
        "agent_takeover",
        role,
        "অপারেটর",
        "Operator",
        "এআই এজেন্টের কাছ থেকে দায়িত্ব নিজের হাতে নেওয়া হয়েছে।",
        "Human operator took over control from AI agent."
      ),
    }))
    notify("দায়িত্ব আপনার হাতে নেওয়া হয়েছে", "You took over control", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/agent/autonomy`, "POST", {
        level: "L0",
        actor: currentUser?.email ?? role,
      })
    )
  }

  const setAdapters = (patch: {
    reasoningAdapter?: ReasoningAdapter
    telemetryAdapter?: TelemetryAdapter
  }) => {
    setState((p) => ({
      ...p,
      reasoningAdapter: patch.reasoningAdapter ?? p.reasoningAdapter,
      telemetryAdapter: patch.telemetryAdapter ?? p.telemetryAdapter,
    }))
    notify("অ্যাডাপ্টার পরিবর্তন করা হয়েছে", "Adapter switched", "info")
    runBackendSync(() =>
      postBackendAction("/adapter-switch", "POST", {
        reasoning: patch.reasoningAdapter,
        metrics: patch.telemetryAdapter,
        logs: patch.telemetryAdapter,
        traces: patch.telemetryAdapter,
      })
    )
  }

  const correctAttribution = (newObjectName: string, newField: string, note: string) => {
    updateActiveScenario((s) => ({
      ...s,
      attribution: {
        ...s.attribution,
        objectName: newObjectName,
        field: newField,
        plainReason: {
          bn: `মানব সংশোধন: ${note}`,
          en: `Human correction: ${note}`,
        },
      },
      history: appendHistory(
        s,
        "cause_attributed",
        role,
        "সার্ভিস মালিক",
        "Service Owner",
        `এআই-এর কারণ সংশোধন করা হয়েছে: ${newObjectName} (${newField})`,
        `Corrected AI attribution to ${newObjectName} (${newField}).`
      ),
    }))
    notify("সংশোধন সংরক্ষণ করা হয়েছে", "Attribution correction saved", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/attribution`, "POST", {
        objectKind: activeScenario.attribution.objectKind,
        objectName: newObjectName,
        field: newField,
        previousValue: activeScenario.attribution.previousValue,
        currentValue: activeScenario.attribution.currentValue,
        changeEvent: activeScenario.attribution.commitSha,
        actor: currentUser?.email ?? role,
        note,
      })
    )
  }

  const answerClarification = (optionIndex: number) => {
    const option = activeScenario.clarificationOptions?.[optionIndex]
    if (!option) return
    updateActiveScenario((s) => ({
      ...s,
      status: "AWAITING_APPROVAL",
      history: appendHistory(
        s,
        "cause_attributed",
        role,
        "অপারেটর",
        "Operator",
        `প্রশ্নের উত্তর দেওয়া হয়েছে: "${option.bn}"`,
        `Answered clarification: "${option.en}"`
      ),
    }))
    notify("আপনার সিদ্ধান্ত গ্রহণ করা হয়েছে", "Clarification submitted", "success")
  }

  const resetDemo = () => {
    localStorage.removeItem(STORAGE_KEY)
    setState((p) => ({
      activeNav: "overview",
      currentUserId: p.currentUserId,
      users: INITIAL_USERS,
      autonomy: "L2",
      reasoningAdapter: "llm",
      telemetryAdapter: "fixture",
      degradedMode: false,
      activeScenarioId: INITIAL_SCENARIOS[0].id,
      exclusions: DEFAULT_EXCLUSIONS,
      scenarios: INITIAL_SCENARIOS,
      services: INITIAL_SERVICES,
      alerts: INITIAL_ALERTS,
    }))
    notify("ডেমো প্রথম অবস্থায় রিসেট হয়েছে", "Demo data reset", "info")
    runBackendSync(() => postBackendAction("/admin/reset", "POST"))
  }

  return (
    <OpsContext.Provider
      value={{
        ...state,
        currentUser,
        role,
        isLoading,
        backendConnected,
        liveSamples,
        activeScenario,
        computedSli,
        setActiveNav,
        loginWithCredentials,
        loginAsDemoUser,
        logout,
        updateProfile,
        setAutonomy,
        triggerKillSwitch,
        setDegradedMode,
        setActiveScenarioId,
        updateExclusions,
        approveAction,
        executeAction,
        replayAction,
        rejectToReview,
        escalateIncident,
        verifyRecovery,
        closeIncident,
        reopenIncident,
        editPlanAction,
        takeOverAgent,
        setAdapters,
        correctAttribution,
        answerClarification,
        resetDemo,
      }}
    >
      {children}
    </OpsContext.Provider>
  )
}

export function useOps() {
  const ctx = useContext(OpsContext)
  if (!ctx) throw new Error("useOps must be used inside OpsProvider")
  return ctx
}
