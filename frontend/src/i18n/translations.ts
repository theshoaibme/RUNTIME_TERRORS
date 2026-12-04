import type { AutonomyLevel, IncidentStatus, LocalizedText, RoleId } from "@/types/ops"

export const UI_TEXT = {
  appTitle: {
    bn: "CHA-BAGAN OPS AI",
    en: "CHA-BAGAN OPS AI",
  },
  appSubtitle: {
    bn: "কলাপাতা পে মনিটর",
    en: "Kolapata Pay Monitor",
  },
  navGroupMain: {
    bn: "মেনু",
    en: "Menu",
  },
  navOverview: {
    bn: "এক নজরে",
    en: "Overview",
  },
  navSli: {
    bn: "আসল ত্রুটি",
    en: "True Errors",
  },
  navAttribution: {
    bn: "মূল কারণ",
    en: "Root Cause",
  },
  navRecovery: {
    bn: "সমাধান",
    en: "Recovery",
  },
  navAgent: {
    bn: "এআই নিয়ন্ত্রণ",
    en: "AI Control",
  },
  navAlerts: {
    bn: "সতর্কতা ও ইতিহাস",
    en: "Alerts & History",
  },
  navProfile: {
    bn: "প্রোফাইল",
    en: "Profile",
  },
  loginTitle: {
    bn: "অ্যাকাউন্টে প্রবেশ করুন",
    en: "Sign In",
  },
  loginSub: {
    bn: "আপনার নির্ধারিত ভূমিকা অনুযায়ী ড্যাশবোর্ড দেখতে লগইন করুন।",
    en: "Sign in to access your role-assigned dashboard.",
  },
  logoutBtn: {
    bn: "লগআউট",
    en: "Sign Out",
  },
  profileTitle: {
    bn: "আমার প্রোফাইল",
    en: "My Profile",
  },
  profileSub: {
    bn: "আপনার ব্যক্তিগত তথ্য দেখুন এবং পরিবর্তন করুন।",
    en: "View and edit your personal profile details.",
  },
  roleLabel: {
    bn: "ভূমিকা",
    en: "Role",
  },
  scenarioLabel: {
    bn: "ঘটনা বদলে পরীক্ষা করুন",
    en: "Switch Scenario",
  },
  degradedMode: {
    bn: "সীমিত মোড",
    en: "Read-Only Mode",
  },
  degradedBannerTitle: {
    bn: "সিস্টেম এখন শুধু দেখা যাবে মোডে আছে",
    en: "Read-Only Mode Active",
  },
  degradedBannerDesc: {
    bn: "নতুন কোনো পরিবর্তন করা যাবে না।",
    en: "Changes are paused, but all data is safe to view.",
  },
  killSwitch: {
    bn: "জরুরি থামান",
    en: "Kill Switch",
  },
  killSwitchTitle: {
    bn: "এআই এখনই থামাবেন?",
    en: "Stop AI immediately?",
  },
  killSwitchDesc: {
    bn: "এআই সব কাজ বন্ধ করে L0 মোডে নেমে যাবে।",
    en: "AI will stop all actions and drop to L0.",
  },
  confirmStop: {
    bn: "হ্যাঁ, থামান",
    en: "Yes, Stop",
  },
  cancel: {
    bn: "বাতিল",
    en: "Cancel",
  },
  resetDemo: {
    bn: "রিসেট করুন",
    en: "Reset",
  },
  // Overview 3 core questions
  q1Title: {
    bn: "১. গ্রাহকরা কি সমস্যায় আছেন?",
    en: "1. Are users affected?",
  },
  q1Yes: {
    bn: "হ্যাঁ, পেমেন্ট ব্যর্থ হচ্ছে",
    en: "Yes, real failures",
  },
  q1No: {
    bn: "না, গ্রাহকরা নিরাপদ",
    en: "No, users are safe",
  },
  q2Title: {
    bn: "২. কী বদলেছে?",
    en: "2. What broke?",
  },
  q3Title: {
    bn: "৩. এখন কী হবে?",
    en: "3. Next step?",
  },
  q3Auto: {
    bn: "নিরাপদ সমাধান প্রস্তুত",
    en: "Safe fix ready",
  },
  q3Human: {
    bn: "মানুষের অনুমতি দরকার",
    en: "Needs human approval",
  },
  // SLI page
  sliHeader: {
    bn: "ড্যাশবোর্ড বনাম আসল ত্রুটি",
    en: "Dashboard vs. Real User Errors",
  },
  sliSub: {
    bn: "ভুয়া ও পরীক্ষামূলক ভুল বাদ দিয়ে আসল চিত্র দেখুন।",
    en: "Filter out test noise to see real customer impact.",
  },
  configTitle: {
    bn: "নিয়ম পরিবর্তন করুন",
    en: "Adjust Rules",
  },
  sloTargetLabel: {
    bn: "সফলতার লক্ষ্য",
    en: "Success Target",
  },
  excludeCanary: {
    bn: "পরীক্ষামূলক ট্রাফিক বাদ দিন",
    en: "Ignore test (Canary) traffic",
  },
  excludeRateLimit: {
    bn: "গেট ব্লক বাদ দিন",
    en: "Ignore rate-limit blocks",
  },
  excludeRetries: {
    bn: "ডাবল চেষ্টা বাদ দিন",
    en: "Ignore duplicate retries",
  },
  dashboardErrorRate: {
    bn: "ড্যাশবোর্ডে দেখাচ্ছে",
    en: "Dashboard Shows",
  },
  userVisibleErrorRate: {
    bn: "গ্রাহক আসলেই পাচ্ছে",
    en: "Users Actually See",
  },
  burnRateLabel: {
    bn: "ক্ষতির গতি",
    en: "Burn Speed",
  },
  budgetRemainingLabel: {
    bn: "বাজেট বাকি",
    en: "Budget Left",
  },
  // Attribution page
  attrTitle: {
    bn: "ঠিক কী কারণে সমস্যা হলো",
    en: "Exact Root Cause",
  },
  attrSub: {
    bn: "যে ফাইলের মান বদলানোর কারণে সমস্যা শুরু হয়েছে।",
    en: "The exact setting change that caused this issue.",
  },
  correctCauseBtn: {
    bn: "কারণ সংশোধন করুন",
    en: "Edit Cause",
  },
  ruledOutTitle: {
    bn: "এগুলো কারণ নয়",
    en: "Not the Cause",
  },
  // Recovery page
  recoveryTitle: {
    bn: "সমাধানের ধাপ",
    en: "Recovery Steps",
  },
  recoverySub: {
    bn: "সহজ ও নিরাপদ সমাধান সবার আগে।",
    en: "Safest steps first. Humans stay in control.",
  },
  safetyGatesTitle: {
    bn: "নিরাপত্তা পরীক্ষা (৮টি ধাপ)",
    en: "Safety Checks (8 Steps)",
  },
  approveBtn: {
    bn: "অনুমোদন দিন",
    en: "Approve",
  },
  executeBtn: {
    bn: "সমাধান চালান",
    en: "Run Fix",
  },
  replayBtn: {
    bn: "ডাবল ক্লিক পরীক্ষা",
    en: "Test Replay",
  },
  rejectBtn: {
    bn: "বাতিল",
    en: "Reject",
  },
  escalateBtn: {
    bn: "মানুষকে দিন",
    en: "Hand to Human",
  },
  verifyBtn: {
    bn: "সুস্থতা যাচাই",
    en: "Verify Fix",
  },
  closeIncidentBtn: {
    bn: "ঘটনা বন্ধ করুন",
    en: "Close Case",
  },
  // Agent page
  agentTitle: {
    bn: "এআই এজেন্ট নিয়ন্ত্রণ",
    en: "AI Agent Control",
  },
  agentSub: {
    bn: "এআই কতটুকু কাজ একা করবে তা ঠিক করুন।",
    en: "Choose how much freedom the AI has.",
  },
  autonomyTitle: {
    bn: "স্বাধীনতার স্তর",
    en: "Control Level",
  },
  trajectoryTitle: {
    bn: "এআই কী কী করেছে",
    en: "AI Step Log",
  },
  // Alerts & History
  alertsTitle: {
    bn: "৩টি মূল সতর্কতা",
    en: "3 Key Alerts",
  },
  historyTitle: {
    bn: "কাজের ইতিহাস (UTC+6)",
    en: "Action History (UTC+6)",
  },
}

export const ROLE_LABELS: Record<RoleId, { label: LocalizedText; desc: LocalizedText }> = {
  sre: {
    label: { bn: "এসআরই অন-কল", en: "SRE On-Call" },
    desc: {
      bn: "সমস্যা দেখেন এবং দ্রুত সমাধান চালান।",
      en: "Monitors issues and runs recovery.",
    },
  },
  platform: {
    label: { bn: "প্ল্যাটফর্ম ইঞ্জিনিয়ার", en: "Platform Engineer" },
    desc: {
      bn: "কোন সেটিং বদলেছে তা যাচাই করেন।",
      en: "Checks exact config changes.",
    },
  },
  owner: {
    label: { bn: "সার্ভিস মালিক", en: "Service Owner" },
    desc: {
      bn: "নিজের সার্ভিসের কারণ যাচাই ও সংশোধন করেন।",
      en: "Reviews and corrects service causes.",
    },
  },
  manager: {
    label: { bn: "ম্যানেজার", en: "Manager" },
    desc: {
      bn: "মাসিক বাজেট কতটুকু বাকি আছে দেখেন।",
      en: "Tracks remaining monthly budget.",
    },
  },
}

export const AUTONOMY_LABELS: Record<
  AutonomyLevel,
  { short: LocalizedText; plain: LocalizedText }
> = {
  L0: {
    short: { bn: "L0: শুধু দেখবে", en: "L0: Watch Only" },
    plain: {
      bn: "এআই কোনো পরিবর্তন করবে না।",
      en: "AI only watches and takes no action.",
    },
  },
  L1: {
    short: { bn: "L1: পরামর্শ দেবে", en: "L1: Suggest" },
    plain: {
      bn: "এআই শুধু সমাধানের পরামর্শ দেবে।",
      en: "AI suggests a fix; human runs it.",
    },
  },
  L2: {
    short: { bn: "L2: অনুমতি নেবে", en: "L2: Ask First" },
    plain: {
      bn: "মানুষের অনুমোদন পেলে কাজ করবে।",
      en: "Waits for your approval before acting.",
    },
  },
  L3: {
    short: { bn: "L3: নিরাপদ হলে করবে", en: "L3: Auto-Safe" },
    plain: {
      bn: "শুধু নিরাপদ কাজ নিজে করবে।",
      en: "Runs safe fixes automatically.",
    },
  },
}

export const STATUS_LABELS: Record<IncidentStatus, LocalizedText> = {
  DETECTED: { bn: "শনাক্ত", en: "Detected" },
  ATTRIBUTING: { bn: "খোঁজা হচ্ছে", en: "Checking" },
  ATTRIBUTED: { bn: "কারণ মিলেছে", en: "Cause Found" },
  NEEDS_REVIEW: { bn: "মতামত দিন", en: "Needs Review" },
  PLANNING: { bn: "পরিকল্পনা", en: "Planning" },
  AWAITING_APPROVAL: { bn: "অনুমোদন দিন", en: "Needs Approval" },
  EXECUTING: { bn: "চলছে", en: "Running" },
  VERIFYING: { bn: "যাচাই চলছে", en: "Verifying" },
  RESOLVED: { bn: "সমাধান শেষ", en: "Resolved" },
  ESCALATED: { bn: "মানুষের হাতে", en: "Escalated" },
}
