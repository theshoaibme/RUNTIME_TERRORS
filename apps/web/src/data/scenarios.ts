import type { PlatformAlert, ScenarioIncident, ServiceBudget } from "@/types/ops"

export const INITIAL_SERVICES: ServiceBudget[] = [
  {
    id: "svc-ledger",
    name: "ledger-service",
    team: "Ledger & Payments",
    onEdgePath: true,
    sloTarget: 99.9,
    currentSli: 99.95,
    budgetRemainingPct: 92,
    burnRate: 0.4,
  },
  {
    id: "svc-checkout",
    name: "checkout-api",
    team: "Checkout",
    onEdgePath: true,
    sloTarget: 99.9,
    currentSli: 99.98,
    budgetRemainingPct: 96,
    burnRate: 0.2,
  },
]

export const INITIAL_ALERTS: PlatformAlert[] = [
  {
    id: "alert-burn-fast",
    title: { bn: "দ্রুত এরর বাজেট বার্ন", en: "Fast Error Budget Burn" },
    plainMeaning: {
      bn: "ব্যবহারকারী-দৃশ্যমান ত্রুটি নির্ধারিত SLO সীমার চেয়ে দ্রুত বাজেট খরচ করছে।",
      en: "User-visible errors are consuming the error budget faster than the SLO threshold.",
    },
    condition: {
      bn: "৫-মিনিট এবং ১-ঘণ্টার বার্ন রেট > ১৪.৪x",
      en: "5m and 1h burn rate > 14.4x",
    },
    window: "5m / 1h",
    recoveryCondition: {
      bn: "বার্ন রেট < ১.০x এবং যাচাইকৃত পুনরুদ্ধার",
      en: "Burn rate < 1.0x and verified recovery",
    },
    firing: false,
    lastChangedAt: "2026-12-04 12:00:00 UTC+6",
  },
]

export const INITIAL_SCENARIOS: ScenarioIncident[] = [
  {
    id: "INC-INIT-001",
    code: "A",
    title: {
      bn: "ব্যাকএন্ড সংযোগের জন্য অপেক্ষা করা হচ্ছে",
      en: "Awaiting Live Backend Sync",
    },
    plainSummary: {
      bn: "লাইভ ইনসিডেন্ট ডেটা লোড করতে ব্যাকএন্ড API-এর সাথে সংযোগ করা হচ্ছে।",
      en: "Connecting to the backend API to load live incident telemetry and scenarios.",
    },
    service: "ledger-service",
    affectedRoutes: ["/v1/ledger/transfer"],
    status: "DETECTED",
    severity: "SEV-2",
    severityReason: {
      bn: "প্রাথমিক স্টেট — লাইভ ব্যাকএন্ড থেকে সিঙ্ক হচ্ছে",
      en: "Initial state — syncing from live backend",
    },
    isActuallyBurning: false,
    isAutoFixSafe: false,
    budgetRemainingPct: 100,
    budgetConsumedPct: 0,
    retryAmplification: 1,
    requestBreakdown: {
      totalRawRequests: 1000,
      rawFailedRequests: 0,
      canaryRequests: 0,
      canaryFailedRequests: 0,
      rateLimitedRequests: 0,
      duplicateRetryRequests: 0,
      userVisibleFailedRequests: 0,
    },
    attribution: {
      hasCause: false,
      objectKind: "DestinationRule",
      objectName: "ledger-service",
      field: "trafficPolicy.connectionPool",
      previousValue: "-",
      currentValue: "-",
      commitSha: "-",
      author: "system",
      committedAt: "2026-12-04 12:00:00 UTC+6",
      plainReason: {
        bn: "ব্যাকএন্ড অ্যাট্রিবিউশন ফলাফল লোড হচ্ছে।",
        en: "Waiting for backend attribution results.",
      },
      ruledOut: [],
      evidenceMetric: "pending",
      evidenceLog: "pending",
      evidenceTrace: "pending",
      evidenceQuery: "pending",
    },
    safetyGates: [],
    plan: [],
    trajectory: [],
    history: [],
    verifiedRecovered: false,
  },
]
