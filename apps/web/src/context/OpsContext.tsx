import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react"
import { INITIAL_ALERTS, INITIAL_SCENARIOS, INITIAL_SERVICES } from "@/data/scenarios"
import { INITIAL_USERS } from "@/data/users"
import { useLanguage } from "@/i18n/context"
import { UI_TEXT } from "@/i18n/translations"
import { ApiError, USE_FIXTURES } from "@/lib/api"
import {
  checkBackendReady,
  fetchBackendState,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  postBackendAction,
  setActiveBackendRole,
  toBackendRole,
  type ServerDegradedReason,
} from "@/lib/backend-sync"
import {
  canRoleAccessNav,
  hasPermission,
  LOGIN_PATH,
  NAV_TO_PATH,
  pathToNav,
  syncUrlPath,
} from "@/lib/routes"
import { toast } from "@/components/ui/toast"
import type {
  AutonomyLevel,
  ExclusionConfig,
  HistoryEvent,
  NavSection,
  NotificationItem,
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
  notifications: NotificationItem[]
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
  backendConnected: boolean
  strictLiveMode: boolean
  killSwitchActive: boolean
  serverDegraded: boolean
  degradedReasons: ServerDegradedReason[]
  agentBusy: boolean
  liveSamples: LiveSample[]
  activeScenario: ScenarioIncident
  computedSli: ComputedSli
  unreadNotificationCount: number
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  clearNotifications: () => void
  setActiveNav: (nav: NavSection) => void
  loginWithCredentials: (email: string, password: string) => boolean
  loginAsDemoUser: (userId: string) => void
  logout: () => void
  updateProfile: (patch: {
    nameBn: string
    nameEn: string
    email: string
    team: string
    phone: string
  }) => void
  setAutonomy: (level: AutonomyLevel) => void
  triggerKillSwitch: () => void
  clearKillSwitch: () => Promise<void>
  setDegradedMode: (enabled: boolean) => void
  setActiveScenarioId: (id: string) => void
  replayScenario: (code: string) => Promise<void>
  emulateCustomIncident: (input: {
    serviceId: string
    errorRatePct: number
    latencyP99Ms: number
    changeObject?: string
    changeField?: string
    summary?: string
  }) => Promise<boolean>
  runAgentOnActive: () => Promise<void>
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
  selfRollback: () => void
  setAdapters: (patch: {
    reasoningAdapter?: ReasoningAdapter
    telemetryAdapter?: TelemetryAdapter
  }) => void
  correctAttribution: (
    newObjectName: string,
    newField: string,
    note: string,
    extra?: { objectKind?: string; previousValue?: string; currentValue?: string }
  ) => void
  declineAttribution: (reason: string) => void
  answerClarification: (optionIndex: number) => void
  refreshFromBackend: () => Promise<void>
  resetDemo: () => void
}

const STORAGE_KEY = "chabagan-ops-state-v2"
const USER_STORAGE_KEY = "chabagan-ops-user-id"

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
  // Session is owned only by USER_STORAGE_KEY so a logged-out visit always
  // lands on the homepage (not LoginPage / not a stale in-state user id).
  const savedUserId = localStorage.getItem(USER_STORAGE_KEY)
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as OpsState
      if (parsed && Array.isArray(parsed.scenarios) && parsed.scenarios.length > 0) {
        const existingUsers = (Array.isArray(parsed.users) ? parsed.users : []).filter(
          (u) => (u.role as string) !== "super_admin" && u.id !== "usr-super-admin-01"
        )
        const missingSeeded = INITIAL_USERS.filter(
          (seed) => !existingUsers.some((u) => u.id === seed.id || u.email === seed.email)
        )
        const mergedUsers = [...missingSeeded, ...existingUsers]
        const candidateUserId = savedUserId ?? parsed.currentUserId ?? null
        const validUserId = mergedUsers.some((u) => u.id === candidateUserId)
          ? candidateUserId
          : null
        return {
          ...parsed,
          users: mergedUsers,
          currentUserId: validUserId,
          scenarios: USE_FIXTURES && Array.isArray(parsed.scenarios) ? parsed.scenarios : [],
          services: USE_FIXTURES && Array.isArray(parsed.services) ? parsed.services : [],
          alerts: USE_FIXTURES && Array.isArray(parsed.alerts) ? parsed.alerts : [],
          activeScenarioId: USE_FIXTURES ? parsed.activeScenarioId : "NONE",
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        }
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return {
    activeNav: "overview",
    currentUserId: savedUserId,
    users: INITIAL_USERS,
    autonomy: "L2",
    reasoningAdapter: "llm",
    telemetryAdapter: USE_FIXTURES ? "fixture" : "live",
    degradedMode: false,
    activeScenarioId: USE_FIXTURES ? INITIAL_SCENARIOS[0].id : "NONE",
    exclusions: DEFAULT_EXCLUSIONS,
    scenarios: USE_FIXTURES ? INITIAL_SCENARIOS : [],
    services: USE_FIXTURES ? INITIAL_SERVICES : [],
    alerts: USE_FIXTURES ? INITIAL_ALERTS : [],
    notifications: [],
  }
}

const EMPTY_LIVE_SCENARIO: ScenarioIncident = {
  id: "NONE",
  code: "LIVE",
  title: { bn: "কোনো সক্রিয় ঘটনা নেই", en: "No active incidents" },
  service: "edge-gateway",
  severity: "SEV-3",
  severityReason: { bn: "কোনো সক্রিয় ত্রুটি নেই", en: "No active faults" },
  isActuallyBurning: false,
  isAutoFixSafe: true,
  status: "RESOLVED",
  budgetRemainingPct: 100,
  budgetConsumedPct: 0,
  retryAmplification: 1,
  plainSummary: {
    bn: "লাইভ মোড চালু আছে এবং কোনো সক্রিয় ঘটনা পাওয়া যায়নি।",
    en: "Strict live mode is active with zero active incidents.",
  },
  requestBreakdown: {
    totalRawRequests: 0,
    rawFailedRequests: 0,
    canaryRequests: 0,
    canaryFailedRequests: 0,
    rateLimitedRequests: 0,
    duplicateRetryRequests: 0,
    userVisibleFailedRequests: 0,
  },
  attribution: {
    hasCause: false,
    objectKind: "service",
    objectName: "none",
    field: "status",
    previousValue: "ok",
    currentValue: "ok",
    commitSha: "—",
    author: "system",
    committedAt: "—",
    plainReason: { bn: "কোনো ত্রুটি শনাক্ত হয়নি", en: "No faults detected" },
    ruledOut: [],
    evidenceMetric: "—",
    evidenceLog: "—",
    evidenceTrace: "—",
    evidenceQuery: "—",
  },
  affectedRoutes: [],
  safetyGates: [],
  plan: [],
  trajectory: [],
  history: [],
  verifiedRecovered: true,
}

export function OpsProvider({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage()
  const [state, setState] = useState<OpsState>(loadInitialState)
  const [backendConnected, setBackendConnected] = useState(false)
  const [strictLiveMode, setStrictLiveMode] = useState(false)
  const [killSwitchActive, setKillSwitchActive] = useState(false)
  const [serverDegraded, setServerDegraded] = useState(false)
  const [serverDegradedDismissed, setServerDegradedDismissed] = useState(false)
  const [degradedReasons, setDegradedReasons] = useState<ServerDegradedReason[]>([])
  const [agentBusy, setAgentBusy] = useState(false)
  const [liveSamples, setLiveSamples] = useState<LiveSample[]>([])
  const activeScenarioIdRef = useRef(state.activeScenarioId)
  useEffect(() => {
    activeScenarioIdRef.current = state.activeScenarioId
  }, [state.activeScenarioId])

  const syncFromBackend = async (preferScenarioCode?: string, targetIncidentId?: string) => {
    try {
      let data = await fetchBackendState(targetIncidentId ?? activeScenarioIdRef.current)
      setStrictLiveMode(data.strictLiveMode)
      setKillSwitchActive(data.killSwitchActive)
      setServerDegraded(data.serverReadOnly)
      setDegradedReasons(data.degradedReasons)
      if (data.incidents.length === 0 && !data.strictLiveMode) {
        await postBackendAction("/scenarios/A/replay", "POST", {})
        data = await fetchBackendState(targetIncidentId ?? activeScenarioIdRef.current)
        setKillSwitchActive(data.killSwitchActive)
      }
      setState((p) => {
        const nextScenarios = data.strictLiveMode
          ? data.incidents
          : data.incidents.length > 0
            ? data.incidents
            : p.scenarios
        const preferred = preferScenarioCode
          ? nextScenarios.find((i) => i.code.toUpperCase() === preferScenarioCode.toUpperCase())
          : undefined
        const nextId = preferred
          ? preferred.id
          : data.incidents.length > 0 && !data.incidents.some((i) => i.id === p.activeScenarioId)
            ? data.incidents[0].id
            : data.strictLiveMode && nextScenarios.length === 0
              ? "NONE"
              : p.activeScenarioId
        const active = nextScenarios.find((s) => s.id === nextId) ?? nextScenarios[0]
        const activeCount = nextScenarios.filter((s) => s.status !== "RESOLVED").length
        if (active) {
          const errPct =
            (active.requestBreakdown.userVisibleFailedRequests /
              Math.max(1, active.requestBreakdown.totalRawRequests)) *
            100
          const sli = Number(Math.max(0, 100 - errPct).toFixed(2))
          const burnRate = Number(
            (errPct / Math.max(0.01, 100 - p.exclusions.sloObjective)).toFixed(1)
          )
          setLiveSamples((prev) => [
            ...prev.slice(-11),
            { sli, budget: active.budgetRemainingPct, burnRate, activeCount },
          ])
        } else {
          setLiveSamples((prev) => [
            ...prev.slice(-11),
            { sli: 100, budget: 100, burnRate: 0, activeCount: 0 },
          ])
        }
        return {
          ...p,
          services: data.services.length > 0 ? data.services : p.services,
          scenarios: nextScenarios,
          activeScenarioId: nextId,
          alerts: data.strictLiveMode
            ? data.alerts
            : data.alerts.length > 0
              ? data.alerts
              : p.alerts,
          notifications: data.notifications,
          reasoningAdapter: data.reasoningAdapter,
          telemetryAdapter: data.telemetryAdapter,
          autonomy: data.killSwitchActive
            ? "L0"
            : active?.autonomyLevel ?? p.autonomy,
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

  const showBackendError = (err: unknown) => {
    if (err instanceof ApiError) {
      toast.add({ title: `${err.status}: ${err.message}`, type: "error" })
      return
    }
    toast.add({ title: t(UI_TEXT.toastNetworkError), type: "error" })
  }

  const runBackendSync = (fn: () => Promise<unknown>) => {
    if (!backendConnected) return
    void fn()
      .then(() => syncFromBackend())
      .catch((err) => {
        showBackendError(err)
        void syncFromBackend()
      })
  }

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  )

  const role: RoleId = currentUser?.role ?? "sre"

  useEffect(() => {
    setActiveBackendRole(role)
  }, [role])

  const activeScenario = useMemo(
    () =>
      state.scenarios.find((s) => s.id === state.activeScenarioId) ??
      state.scenarios[0] ??
      EMPTY_LIVE_SCENARIO,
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
      : activeScenario.backendSli
        ? activeScenario.backendSli.userVisibleErrorRatePct
        : (effectiveFailures / effectiveRequests) * 100

    const sliSuccessPct = activeScenario.verifiedRecovered
      ? 99.96
      : activeScenario.backendSli
        ? activeScenario.backendSli.sliSuccessPct
        : Math.max(0, 100 - userVisibleErrorRatePct)

    const errorBudgetAllowedPct = Math.max(0.01, 100 - state.exclusions.sloObjective)
    const burnRate = activeScenario.verifiedRecovered
      ? 0.4
      : activeScenario.backendSli
        ? activeScenario.backendSli.burnRate
        : Number((userVisibleErrorRatePct / errorBudgetAllowedPct).toFixed(1))

    const calcSliWithout = (addReq: number, addFail: number) => {
      const reqs = Math.max(1, effectiveRequests + addReq)
      const fails = Math.max(0, effectiveFailures + addFail)
      return Number(Math.max(0, 100 - (fails / reqs) * 100).toFixed(2))
    }

    return {
      rawErrorRatePct: activeScenario.backendSli
        ? activeScenario.backendSli.rawErrorRatePct
        : Number(rawErrorRatePct.toFixed(2)),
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

  const notifyKey = (
    key: keyof typeof UI_TEXT,
    type: "success" | "error" | "info" = "info"
  ) => {
    toast.add({ title: t(UI_TEXT[key]), type })
  }

  // Sync URL on mount, auth state change, or disallowed route for active role
  useEffect(() => {
    if (typeof window === "undefined") return
    const path = window.location.pathname
    if (path === "/docs" || path === "/api-docs") return
    if (!currentUser) {
      if (path !== "/" && path !== LOGIN_PATH) {
        syncUrlPath(LOGIN_PATH, true)
      }
      return
    }
    const { nav, known } = pathToNav(path)
    if (!known) {
      syncUrlPath(NAV_TO_PATH[state.activeNav] ?? NAV_TO_PATH.overview, true)
      return
    }
    if (!canRoleAccessNav(role, nav)) {
      syncUrlPath(NAV_TO_PATH.overview, true)
      notifyKey("toastRouteDenied", "error")
      let cancelled = false
      queueMicrotask(() => {
        if (!cancelled) {
          setState((p) => (p.activeNav === "overview" ? p : { ...p, activeNav: "overview" }))
        }
      })
      return () => {
        cancelled = true
      }
    }
    if (nav !== state.activeNav) {
      let cancelled = false
      queueMicrotask(() => {
        if (!cancelled) {
          setState((p) => ({ ...p, activeNav: nav }))
        }
      })
      syncUrlPath(NAV_TO_PATH[nav], true)
      return () => {
        cancelled = true
      }
    }
    syncUrlPath(NAV_TO_PATH[nav], true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, role])

  // Support browser Back / Forward buttons cleanly with zero page reload
  useEffect(() => {
    if (typeof window === "undefined") return
    const handlePopState = () => {
      const path = window.location.pathname
      if (path === "/docs" || path === "/api-docs") return
      if (!currentUser) {
        if (path !== "/" && path !== LOGIN_PATH) {
          syncUrlPath(LOGIN_PATH, true)
        }
        return
      }
      const { nav, known } = pathToNav(path)
      if (!known || !canRoleAccessNav(role, nav)) {
        syncUrlPath(NAV_TO_PATH.overview, true)
        setState((p) => ({ ...p, activeNav: "overview" }))
        if (known && !canRoleAccessNav(role, nav)) {
          notifyKey("toastRouteDenied", "error")
        }
        return
      }
      setState((p) => (p.activeNav === nav ? p : { ...p, activeNav: nav }))
    }
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, role])

  const blockIfReadOnly = (): boolean => {
    if (!state.degradedMode && !serverDegraded) return false
    notifyKey("toastDegradedBlocked", "error")
    return true
  }

  const setActiveNav = (activeNav: NavSection) => {
    if (!canRoleAccessNav(role, activeNav)) {
      syncUrlPath(NAV_TO_PATH.overview, true)
      setState((p) => ({ ...p, activeNav: "overview" }))
      notifyKey("toastRouteDenied", "error")
      return
    }
    syncUrlPath(NAV_TO_PATH[activeNav])
    setState((p) => ({ ...p, activeNav }))
  }

  const loginWithCredentials = (email: string, password: string): boolean => {
    const found = state.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password
    )
    if (!found) return false
    localStorage.setItem(USER_STORAGE_KEY, found.id)
    syncUrlPath(NAV_TO_PATH.overview)
    setState((p) => {
      const next = { ...p, currentUserId: found.id, activeNav: "overview" as const }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
    return true
  }

  const loginAsDemoUser = (userId: string) => {
    const found = state.users.find((u) => u.id === userId)
    if (!found) return
    localStorage.setItem(USER_STORAGE_KEY, found.id)
    syncUrlPath(NAV_TO_PATH.overview)
    setState((p) => {
      const next = { ...p, currentUserId: found.id, activeNav: "overview" as const }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  const logout = () => {
    localStorage.removeItem(USER_STORAGE_KEY)
    syncUrlPath(LOGIN_PATH)
    setState((p) => {
      const next = { ...p, currentUserId: null, activeNav: "overview" as const }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    })
    notifyKey("toastSignedOut", "info")
  }

  const updateProfile = (patch: {
    nameBn: string
    nameEn: string
    email: string
    team: string
    phone: string
  }) => {
    if (blockIfReadOnly() || !currentUser) return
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
    notifyKey("toastProfileSaved", "success")
  }

  const setAutonomy = (autonomy: AutonomyLevel) => {
    if (blockIfReadOnly()) return
    setState((p) => ({ ...p, autonomy }))
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/agent/autonomy`, "POST", {
        level: autonomy,
        actor: currentUser?.email ?? role,
      })
    )
    notifyKey("toastAutonomyChanged", "info")
  }

  const triggerKillSwitch = () => {
    if (blockIfReadOnly()) return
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
    notifyKey("toastKillSwitch", "error")
    setKillSwitchActive(true)
    runBackendSync(() =>
      postBackendAction("/agent/kill-switch", "POST", {
        active: true,
        actor: currentUser?.email ?? role,
      })
    )
  }

  const clearKillSwitch = async () => {
    if (blockIfReadOnly()) return
    if (agentBusy) return
    if (!backendConnected) {
      setKillSwitchActive(false)
      return
    }
    setAgentBusy(true)
    try {
      await postBackendAction("/agent/kill-switch", "POST", {
        active: false,
        actor: currentUser?.email ?? role,
      })
      setKillSwitchActive(false)
      await syncFromBackend()
      notifyKey("toastKillSwitchCleared", "success")
    } catch (err) {
      showBackendError(err)
    } finally {
      setAgentBusy(false)
    }
  }

  const setDegradedMode = (degradedMode: boolean) => {
    setState((p) => ({ ...p, degradedMode }))
    setServerDegradedDismissed(!degradedMode)
    if (!degradedMode && serverDegraded && backendConnected) {
      void postBackendAction("/adapter-switch", "POST", {
        telemetry: "fixture",
        metrics: "fixture",
      })
        .then(() => syncFromBackend())
        .catch(() => {})
    }
    notifyKey(degradedMode ? "toastDegradedOn" : "toastDegradedOff", degradedMode ? "error" : "success")
  }

  const setActiveScenarioId = (activeScenarioId: string) => {
    setState((p) => ({ ...p, activeScenarioId }))
    if (backendConnected) {
      void syncFromBackend(undefined, activeScenarioId)
    }
  }

  const replayScenario = async (code: string) => {
    if (blockIfReadOnly()) return
    if (backendConnected) {
      try {
        await postBackendAction(`/scenarios/${code}/replay`, "POST", {})
        await syncFromBackend(code)
        notifyKey("toastScenarioReplayed", "success")
      } catch (err) {
        showBackendError(err)
      }
      return
    }
    const localMatch = state.scenarios.find((s) => s.code.toUpperCase() === code.toUpperCase())
    if (localMatch) {
      setState((p) => ({ ...p, activeScenarioId: localMatch.id }))
    }
    notifyKey("toastScenarioReplayed", "info")
  }

  const emulateCustomIncident = async (input: {
    serviceId: string
    errorRatePct: number
    latencyP99Ms: number
    changeObject?: string
    changeField?: string
    summary?: string
  }): Promise<boolean> => {
    if (blockIfReadOnly()) return false
    if (!backendConnected) {
      showBackendError(new Error("Offline"))
      return false
    }
    setAgentBusy(true)
    try {
      const res = (await postBackendAction("/emulate", "POST", input)) as {
        incidents?: Array<{ scenarioId?: string }>
      }
      const createdCode = res?.incidents?.[0]?.scenarioId
      await syncFromBackend(createdCode)
      notifyKey("toastEmulated", "success")
      return true
    } catch (err) {
      showBackendError(err)
      return false
    } finally {
      setAgentBusy(false)
    }
  }

  const runAgentOnActive = async () => {
    if (blockIfReadOnly()) return
    if (agentBusy) return
    if (!backendConnected) {
      notifyKey("toastAgentRan", "info")
      return
    }
    setAgentBusy(true)
    try {
      await postBackendAction(`/incidents/${activeScenario.id}/agent/run`, "POST", {}, undefined, 35000)
      await syncFromBackend()
      notifyKey("toastAgentRan", "success")
    } catch (err) {
      showBackendError(err)
    } finally {
      setAgentBusy(false)
    }
  }

  const updateExclusions = (patch: Partial<ExclusionConfig>) => {
    setState((p) => {
      const nextExclusions = { ...p.exclusions, ...patch }
      if (hasPermission(role, "slo:configure")) {
        runBackendSync(() =>
          postBackendAction("/slo/config", "PATCH", {
            exclusions: [
              { id: "EXC-CANARY", name: "canary_route", enabled: nextExclusions.excludeCanary },
              {
                id: "EXC-RL",
                name: "mesh_local_ratelimit",
                enabled: nextExclusions.excludeRateLimited,
              },
              { id: "EXC-RETRY", name: "retry_deduplication", enabled: nextExclusions.excludeRetries },
            ],
            services: p.services.map((s) => ({
              id: s.id,
              objective: nextExclusions.sloObjective / 100,
            })),
          })
        )
      }
      return { ...p, exclusions: nextExclusions }
    })
  }

  const approveAction = (actionId: string) => {
    if (blockIfReadOnly()) return
    const planId = activeScenario.planId ?? `PLAN-${activeScenario.code}`
    updateActiveScenario((s) => ({
      ...s,
      status: "EXECUTING",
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
    notifyKey("toastApproved", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/approvals`, "POST", {
        plan_id: planId,
        action_id: actionId,
        decision: "approve",
        actor: currentUser?.email ?? role,
        role: toBackendRole(role),
      })
    )
  }

  const executeAction = (actionId: string) => {
    if (blockIfReadOnly()) return
    const action = activeScenario.plan.find((a) => a.id === actionId)
    if (!action) return
    const planId = activeScenario.planId ?? `PLAN-${activeScenario.code}`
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
    notifyKey("toastExecuted", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/actions`, "POST", {
        plan_id: planId,
        action_id: actionId,
        action: action.actionKey ?? "roll_back",
        target: action.target,
        actor: currentUser?.email ?? role,
        role: toBackendRole(role),
        idempotency_key: `${activeScenario.id}-${actionId}`,
      })
    )
  }

  const replayAction = (actionId: string) => {
    if (blockIfReadOnly()) return
    const action = activeScenario.plan.find((a) => a.id === actionId)
    if (!action) return
    const planId = activeScenario.planId ?? `PLAN-${activeScenario.code}`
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
    notifyKey("toastReplayed", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/actions`, "POST", {
        plan_id: planId,
        action_id: actionId,
        action: action.actionKey ?? "roll_back",
        target: action.target,
        actor: currentUser?.email ?? role,
        role: toBackendRole(role),
        idempotency_key: `${activeScenario.id}-${actionId}`,
      })
    )
  }

  const rejectToReview = () => {
    if (blockIfReadOnly()) return
    const planId = activeScenario.planId ?? `PLAN-${activeScenario.code}`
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
    notifyKey("toastRejected", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/approvals`, "POST", {
        plan_id: planId,
        decision: "reject",
        actor: currentUser?.email ?? role,
        role: toBackendRole(role),
      })
    )
  }

  const escalateIncident = () => {
    if (blockIfReadOnly()) return
    const planId = activeScenario.planId ?? `PLAN-${activeScenario.code}`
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
    notifyKey("toastEscalated", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/approvals`, "POST", {
        plan_id: planId,
        decision: "escalate",
        actor: currentUser?.email ?? role,
        role: toBackendRole(role),
      })
    )
  }

  const verifyRecovery = () => {
    if (blockIfReadOnly()) return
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
    notifyKey("toastVerified", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/verification`, "POST", {
        cause_removed: true,
        symptom_resolved: true,
        actor: currentUser?.email ?? role,
        note: "Verified recovery in operator UI",
      })
    )
  }

  const closeIncident = () => {
    if (blockIfReadOnly()) return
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
      notifyKey("toastClosureRefused", "error")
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
    notifyKey("toastClosed", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/closure`, "POST", {
        actor: currentUser?.email ?? role,
        recovery_summary: "Verified recovery in UI",
      })
    )
  }

  const reopenIncident = (reason: string) => {
    if (blockIfReadOnly()) return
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
    notifyKey("toastReopened", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/reopen`, "POST", {
        actor: currentUser?.email ?? role,
        reason,
      })
    )
  }

  const editPlanAction = (actionId: string, newTitle: string, newTarget: string) => {
    if (blockIfReadOnly()) return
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
    notifyKey("toastPlanEdited", "success")
    const planId = activeScenario.planId ?? `PLAN-${activeScenario.id}`
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/plans/${planId}`, "PATCH", {
        actions: [{ id: actionId, action: newTitle, target: newTarget }],
        actor: currentUser?.email ?? role,
      })
    )
  }

  const takeOverAgent = () => {
    if (blockIfReadOnly()) return
    setState((p) => ({
      ...p,
      autonomy: "L0",
    }))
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
    notifyKey("toastTakeOver", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/agent/takeover`, "POST", {
        actor: currentUser?.email ?? role,
      })
    )
  }

  const selfRollback = () => {
    if (blockIfReadOnly()) return
    notifyKey("toastSelfRollback", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/self-rollback`, "POST", {
        actor: currentUser?.email ?? role,
      })
    )
  }

  const setAdapters = (patch: {
    reasoningAdapter?: ReasoningAdapter
    telemetryAdapter?: TelemetryAdapter
  }) => {
    if (blockIfReadOnly()) return
    setState((p) => ({
      ...p,
      reasoningAdapter: patch.reasoningAdapter ?? p.reasoningAdapter,
      telemetryAdapter: patch.telemetryAdapter ?? p.telemetryAdapter,
    }))
    notifyKey("toastAdapterSwitched", "info")
    const backendTelemetry =
      patch.telemetryAdapter === "live" ? "live-otel" : patch.telemetryAdapter
    runBackendSync(() =>
      postBackendAction("/adapter-switch", "POST", {
        reasoning: patch.reasoningAdapter,
        metrics: backendTelemetry,
        logs: backendTelemetry,
        traces: backendTelemetry,
      })
    )
  }

  const correctAttribution = (
    newObjectName: string,
    newField: string,
    note: string,
    extra?: { objectKind?: string; previousValue?: string; currentValue?: string }
  ) => {
    if (blockIfReadOnly()) return
    const nextKind = extra?.objectKind?.trim() || activeScenario.attribution.objectKind
    const nextPrev = extra?.previousValue?.trim() || activeScenario.attribution.previousValue
    const nextCurr = extra?.currentValue?.trim() || activeScenario.attribution.currentValue
    updateActiveScenario((s) => ({
      ...s,
      attribution: {
        ...s.attribution,
        objectKind: nextKind,
        objectName: newObjectName,
        field: newField,
        previousValue: nextPrev,
        currentValue: nextCurr,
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
        `এআই-এর কারণ সংশোধন করা হয়েছে: ${nextKind}/${newObjectName} (${newField})`,
        `Corrected AI attribution to ${nextKind}/${newObjectName} (${newField}).`
      ),
    }))
    notifyKey("toastCauseSaved", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/attribution`, "POST", {
        object_kind: nextKind,
        object_name: newObjectName,
        field: newField,
        previous_value: nextPrev,
        current_value: nextCurr,
        change_event: activeScenario.attribution.commitSha,
        actor: currentUser?.email ?? role,
        role: toBackendRole(role),
        ruled_out: activeScenario.attribution.ruledOut.map((r) => t(r)),
      })
    )
  }

  const declineAttribution = (reason: string) => {
    if (blockIfReadOnly()) return
    const cleanReason = reason.trim()
    if (!cleanReason) return
    updateActiveScenario((s) => ({
      ...s,
      status: "NEEDS_REVIEW",
      attribution: {
        ...s.attribution,
        hasCause: false,
      },
      history: appendHistory(
        s,
        "cause_declined",
        role,
        "সার্ভিস মালিক",
        "Service Owner",
        `কারণ প্রত্যাখ্যান করা হয়েছে: ${cleanReason}`,
        `Declined attribution: ${cleanReason}`
      ),
    }))
    notifyKey("toastCauseDeclined", "info")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/attribution`, "POST", {
        object_kind: activeScenario.attribution.objectKind || "-",
        object_name: activeScenario.attribution.objectName || "-",
        field: activeScenario.attribution.field || "-",
        previous_value: activeScenario.attribution.previousValue || "-",
        current_value: activeScenario.attribution.currentValue || "-",
        change_event: activeScenario.attribution.commitSha || "NONE",
        actor: currentUser?.email ?? role,
        role: toBackendRole(role),
        ruled_out: [],
        decline: true,
        decline_reason: cleanReason,
      })
    )
  }

  const answerClarification = (optionIndex: number) => {
    if (blockIfReadOnly()) return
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
    notifyKey("toastClarificationSaved", "success")
    runBackendSync(() =>
      postBackendAction(`/incidents/${activeScenario.id}/clarification`, "POST", {
        answer: option.en,
        actor: currentUser?.email ?? role,
      })
    )
  }

  const resetDemo = async () => {
    if (blockIfReadOnly()) return
    localStorage.removeItem(STORAGE_KEY)
    setLiveSamples([])
    setKillSwitchActive(false)
    setState((p) => ({ ...p, autonomy: "L2" }))
    if (backendConnected) {
      try {
        await postBackendAction("/admin/reset", "POST", {})
        await syncFromBackend()
        notifyKey("toastDemoReset", "info")
      } catch (err) {
        showBackendError(err)
      }
      return
    }
    setState((p) => ({
      activeNav: "overview",
      currentUserId: p.currentUserId,
      users: INITIAL_USERS,
      autonomy: "L2",
      reasoningAdapter: strictLiveMode ? "rules" : "llm",
      telemetryAdapter: strictLiveMode || !USE_FIXTURES ? "live" : "fixture",
      degradedMode: false,
      activeScenarioId: !USE_FIXTURES || strictLiveMode ? "NONE" : INITIAL_SCENARIOS[0].id,
      exclusions: DEFAULT_EXCLUSIONS,
      scenarios: !USE_FIXTURES || strictLiveMode ? [] : INITIAL_SCENARIOS,
      services: !USE_FIXTURES || strictLiveMode ? p.services : INITIAL_SERVICES,
      alerts: !USE_FIXTURES || strictLiveMode ? [] : INITIAL_ALERTS,
      notifications: [],
    }))
    notifyKey("toastDemoReset", "info")
  }

  const unreadNotificationCount = useMemo(
    () => (state.notifications ?? []).filter((n) => !n.read).length,
    [state.notifications]
  )

  const markNotificationRead = (id: string) => {
    setState((p) => ({
      ...p,
      notifications: (p.notifications ?? []).map((n) => (n.id === id ? { ...n, read: true } : n)),
    }))
    void markNotificationReadApi(id).catch(() => {})
  }

  const markAllNotificationsRead = () => {
    setState((p) => ({
      ...p,
      notifications: (p.notifications ?? []).map((n) => ({ ...n, read: true })),
    }))
    void markAllNotificationsReadApi().catch(() => {})
  }

  const clearNotifications = () => {
    setState((p) => ({
      ...p,
      notifications: [],
    }))
    void markAllNotificationsReadApi().catch(() => {})
  }

  const effectiveServerDegraded = serverDegraded && !serverDegradedDismissed

  return (
    <OpsContext.Provider
      value={{
        ...state,
        degradedMode: state.degradedMode || effectiveServerDegraded,
        serverDegraded: effectiveServerDegraded,
        degradedReasons,
        unreadNotificationCount,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotifications,
        currentUser,
        role,
        backendConnected,
        strictLiveMode,
        killSwitchActive,
        agentBusy,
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
        clearKillSwitch,
        setDegradedMode,
        setActiveScenarioId,
        replayScenario,
        emulateCustomIncident,
        runAgentOnActive,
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
        selfRollback,
        setAdapters,
        correctAttribution,
        declineAttribution,
        answerClarification,
        refreshFromBackend: () => syncFromBackend(),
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
