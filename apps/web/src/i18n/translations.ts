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
  settingsTitle: {
    bn: "সেটিংস",
    en: "Settings",
  },
  settingsDesc: {
    bn: "অ্যাপের ফন্ট এবং লেখার আকার পরিবর্তন করুন।",
    en: "Customize typography and text size.",
  },
  fontFamilyLabel: {
    bn: "ফন্ট নির্বাচন করুন",
    en: "Font Family",
  },
  fontSizeLabel: {
    bn: "ফন্টের আকার",
    en: "Font Size",
  },
  fontGeist: {
    bn: "গাইস্ট (ডিফল্ট)",
    en: "Geist (Default)",
  },
  fontSystem: {
    bn: "সিস্টেম স্যান্স",
    en: "System Sans",
  },
  fontSerif: {
    bn: "সেরিফ",
    en: "Serif",
  },
  fontMono: {
    bn: "মনোস্পেস",
    en: "Monospace",
  },
  fontSizeSmall: {
    bn: "ছোট (১৪px)",
    en: "Small (14px)",
  },
  fontSizeMedium: {
    bn: "স্বাভাবিক (১৬px)",
    en: "Default (16px)",
  },
  fontSizeLarge: {
    bn: "বড় (১৮px)",
    en: "Large (18px)",
  },
  closeDrawer: {
    bn: "বন্ধ করুন",
    en: "Close",
  },
  keyAlertsSection: {
    bn: "মূল সতর্কতা",
    en: "Key Alerts",
  },
  notificationsTitle: {
    bn: "লাইভ বিজ্ঞপ্তি",
    en: "Live Notifications",
  },
  notificationsEmpty: {
    bn: "এখনো কোনো বিজ্ঞপ্তি নেই।",
    en: "No notifications yet.",
  },
  markReadBtn: {
    bn: "পঠিত করুন",
    en: "Mark as read",
  },
  markAllReadBtn: {
    bn: "সব পঠিত করুন",
    en: "Mark all read",
  },
  unreadLabel: {
    bn: "অপঠিত",
    en: "Unread",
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
    bn: "নিরাপত্তা পরীক্ষা",
    en: "Safety Checks",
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
  // ReUI Upgrade keys (100% en + bn parity)
  kpiEdgeSli: {
    bn: "সফলতার হার",
    en: "Success Rate",
  },
  kpiBudgetLeft: {
    bn: "বাকি বাজেট",
    en: "Budget Left",
  },
  kpiBurnRate: {
    bn: "খরচের গতি",
    en: "Burn Rate",
  },
  kpiActiveIncidents: {
    bn: "চলমান সমস্যা",
    en: "Open Issues",
  },
  exclusionsTitle: {
    bn: "এক্সক্লুশন বিশ্লেষণ",
    en: "Exclusions Breakdown",
  },
  exclusionsSub: {
    bn: "প্রতিটি নিয়ম বাদ দিলে এসএলআই কত হয় তা পাশাপাশি দেখুন।",
    en: "Each rule's removed requests and SLI without that exclusion.",
  },
  ruleName: {
    bn: "নিয়ম",
    en: "Rule",
  },
  removedCount: {
    bn: "বাদ দেওয়া রিকোয়েস্ট",
    en: "Removed Requests",
  },
  sliWithoutRule: {
    bn: "এই নিয়ম ছাড়া এসএলআই",
    en: "SLI Without Rule",
  },
  sliWithRule: {
    bn: "বর্তমান এসএলআই",
    en: "Current SLI",
  },
  ruleActive: {
    bn: "সক্রিয়",
    en: "Active",
  },
  ruleOff: {
    bn: "বন্ধ",
    en: "Off",
  },
  searchPlaceholder: {
    bn: "খুঁজুন...",
    en: "Search...",
  },
  filterAllSeverity: {
    bn: "সব তীব্রতা",
    en: "All Severities",
  },
  filterAllStatus: {
    bn: "সব অবস্থা",
    en: "All Statuses",
  },
  noResultsTitle: {
    bn: "কোনো তথ্য পাওয়া যায়নি",
    en: "No matching records",
  },
  noResultsDesc: {
    bn: "ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।",
    en: "Try clearing or adjusting your search filters.",
  },
  inspectAction: {
    bn: "বিস্তারিত",
    en: "Inspect",
  },
  openCaseAction: {
    bn: "কেস খুলুন",
    en: "Open Case",
  },
  incidentDirectoryTitle: {
    bn: "ঘটনা তালিকা",
    en: "Incident Directory",
  },
  configDiffTitle: {
    bn: "কনফিগ পরিবর্তন (Diff)",
    en: "Configuration Diff",
  },
  evidenceLinksTitle: {
    bn: "প্রমাণ ও ট্রেস",
    en: "Evidence & Trace",
  },
  tabMetric: {
    bn: "মেট্রিক",
    en: "Metric",
  },
  tabLog: {
    bn: "লগ",
    en: "Log",
  },
  tabTrace: {
    bn: "ট্রেস স্প্যান",
    en: "Trace Span",
  },
  tabQuery: {
    bn: "কোয়েরি",
    en: "Query",
  },
  ladderStepLabel: {
    bn: "ধাপ",
    en: "Step",
  },
  reversibilityLabel: {
    bn: "রিভার্সিবল",
    en: "Reversibility",
  },
  blastRadiusLabel: {
    bn: "ব্লাস্ট রেডিয়াস",
    en: "Blast Radius",
  },
  guardrailLabel: {
    bn: "গার্ডরেল",
    en: "Guardrail",
  },
  argumentsLabel: {
    bn: "আর্গুমেন্ট",
    en: "Arguments",
  },
  durationLabel: {
    bn: "সময়",
    en: "Duration",
  },
  tokensLabel: {
    bn: "টোকেন",
    en: "Tokens",
  },
  killSwitchActiveBadge: {
    bn: "কিল সুইচ সক্রিয় (L0)",
    en: "Kill Switch Active (L0)",
  },
  degradedBadge: {
    bn: "ডিগ্রেডেড মোড",
    en: "Degraded Mode",
  },
  liveHealthyBadge: {
    bn: "সিস্টেম সচল",
    en: "Healthy",
  },
  statusActive: {
    bn: "সক্রিয়",
    en: "ACTIVE",
  },
  statusClear: {
    bn: "স্বাভাবিক",
    en: "CLEAR",
  },
  tableTime: {
    bn: "সময়",
    en: "Time",
  },
  tableWho: {
    bn: "কে",
    en: "Actor",
  },
  tableEvent: {
    bn: "ইভেন্ট",
    en: "Event",
  },
  tableWhat: {
    bn: "বিবরণ",
    en: "Details",
  },
  tableService: {
    bn: "সার্ভিস",
    en: "Service",
  },
  tableSeverity: {
    bn: "তীব্রতা",
    en: "Severity",
  },
  tableStatus: {
    bn: "অবস্থা",
    en: "Status",
  },
  tableBurn: {
    bn: "বার্ন",
    en: "Burn",
  },
  tableSuccess: {
    bn: "সফলতা",
    en: "Success",
  },
  tableBudgetLeft: {
    bn: "বাজেট বাকি",
    en: "Budget Left",
  },
  serviceBudgetsTitle: {
    bn: "সার্ভিস অনুযায়ী বাজেট",
    en: "Service Budgets",
  },
  longWindowLabel: {
    bn: "দীর্ঘ উইন্ডো (১ ঘন্টা)",
    en: "Long Window (1h)",
  },
  shortWindowLabel: {
    bn: "সংক্ষিপ্ত উইন্ডো (৫ মি.)",
    en: "Short Window (5m)",
  },
  editLabel: {
    bn: "সম্পাদনা",
    en: "Edit",
  },
  saveLabel: {
    bn: "সংরক্ষণ",
    en: "Save",
  },
  reopenLabel: {
    bn: "পুনরায় খুলুন",
    en: "Reopen",
  },
  takeOverLabel: {
    bn: "দায়িত্ব নিন",
    en: "Take Over",
  },
  adaptersTitle: {
    bn: "অ্যাডাপ্টার পরিবর্তন",
    en: "Runtime Adapters",
  },
  reasoningLabel: {
    bn: "এআই মডেল",
    en: "Reasoning",
  },
  telemetryLabel: {
    bn: "টেলিমেট্রি",
    en: "Telemetry",
  },
  verifiedLabel: {
    bn: "যাচাই শেষ",
    en: "Verified",
  },
  unverifiedLabel: {
    bn: "যাচাই বাকি",
    en: "Unverified",
  },
  switchToLight: {
    bn: "লাইট মোড",
    en: "Switch to light mode",
  },
  switchToDark: {
    bn: "ডার্ক মোড",
    en: "Switch to dark mode",
  },
  langToggleLabel: {
    bn: "English",
    en: "বাংলা",
  },
  alertsDrawerSub: {
    bn: "সিস্টেমের বর্তমান সতর্কতা।",
    en: "Live platform alerts.",
  },
  editPlanTitle: {
    bn: "সমাধানের ধাপ সম্পাদনা",
    en: "Edit Plan Step",
  },
  actionNameLabel: {
    bn: "কাজের নাম",
    en: "Action Name",
  },
  targetLabel: {
    bn: "টার্গেট",
    en: "Target",
  },
  viewSafetyChecks: {
    bn: "নিরাপত্তা পরীক্ষা দেখুন",
    en: "View safety checks",
  },
  managerReadOnlyNotice: {
    bn: "ম্যানেজার: শুধু দেখার অনুমতি",
    en: "Manager: Read-only",
  },
  ownerApproveOnlyNotice: {
    bn: "সার্ভিস মালিক: শুধু অনুমোদন",
    en: "Owner: Approve only",
  },
  editCauseDialogDesc: {
    bn: "এআই ভুল করলে সঠিক তথ্য লিখুন।",
    en: "Update the cause if AI guessed wrong.",
  },
  objectNameLabel: {
    bn: "সার্ভিস / অবজেক্ট",
    en: "Object Name",
  },
  fieldLabel: {
    bn: "ফিল্ড",
    en: "Field",
  },
  noteLabel: {
    bn: "কারণ",
    en: "Note",
  },
  srePanelTitle: {
    bn: "এসআরই কন্ট্রোল প্যানেল",
    en: "SRE On-Call Panel",
  },
  themePresetLabel: {
    bn: "থিম প্রিসেট",
    en: "Theme Preset",
  },
  themePresetDesc: {
    bn: "তাৎক্ষণিকভাবে পুরো সিস্টেমের থিম, রঙ ও ফন্ট পরিবর্তন করুন",
    en: "Switch theme colors, radius, and typography dynamically",
  },
  activePresetBadge: {
    bn: "সক্রিয়",
    en: "Active",
  },
  fontInter: {
    bn: "Inter (প্রিসেট ফন্ট)",
    en: "Inter (Preset Font)",
  },
  errorBoundaryTitle: {
    bn: "কিছু একটা সমস্যা হয়েছে",
    en: "Something went wrong",
  },
  errorBoundaryReload: {
    bn: "পুনরায় লোড করুন",
    en: "Reload App",
  },
  errorBoundaryFallback: {
    bn: "অপ্রত্যাশিত ত্রুটি ঘটেছে",
    en: "Unexpected error",
  },
  platformPanelTitle: {
    bn: "প্ল্যাটফর্ম ও গিট-অপস প্যানেল",
    en: "Platform & GitOps Panel",
  },
  ownerPanelTitle: {
    bn: "সার্ভিস মালিক প্যানেল",
    en: "Service Owner Panel",
  },
  managerPanelTitle: {
    bn: "ম্যানেজার বাজেট প্যানেল",
    en: "Manager Budget Panel",
  },
  reopenReasonDefault: {
    bn: "পুনরায় সমস্যা দেখা দিয়েছে",
    en: "Symptom recurred",
  },
  permissionsTitle: {
    bn: "আপনার অনুমতিসমূহ",
    en: "Your Permissions",
  },
  ownedServicesTitle: {
    bn: "দায়িত্বপ্রাপ্ত সার্ভিস",
    en: "Owned Services",
  },
  permApprove: {
    bn: "সমাধান অনুমোদন / বাতিল",
    en: "Approve / Reject Fixes",
  },
  permExecute: {
    bn: "সমাধান কার্যকর ও যাচাই",
    en: "Execute & Verify Fixes",
  },
  permEditCause: {
    bn: "মূল কারণ সংশোধন",
    en: "Edit Root Cause",
  },
  permAgentControl: {
    bn: "এআই এজেন্ট ও কিল সুইচ",
    en: "AI Agent & Kill Switch",
  },
  permReadOnlyBudget: {
    bn: "বাজেট ও অডিট পর্যবেক্ষণ (শুধু দেখা)",
    en: "Budget & Audit Oversight (Read-Only)",
  },
  backendLiveBadge: {
    bn: "ব্যাকএন্ড সংযুক্ত",
    en: "Backend Live",
  },
  backendOfflineBadge: {
    bn: "লোকাল মোড",
    en: "Local Mode",
  },
  replayScenarioLabel: {
    bn: "দৃশ্যপট রিপ্লে করুন (A–R)",
    en: "Replay Scenario (A–R)",
  },
  replayButton: {
    bn: "রিপ্লে",
    en: "Replay",
  },
  runAgentLabel: {
    bn: "এজেন্ট চালান",
    en: "Run Agent",
  },
  insufficientEvidenceTitle: {
    bn: "পর্যাপ্ত প্রমাণ নেই (পর্যালোচনা প্রয়োজন)",
    en: "Insufficient Evidence (Needs Review)",
  },
  toastAutonomyChanged: {
    bn: "স্বাধীনতার স্তর পরিবর্তন হয়েছে",
    en: "Autonomy level updated",
  },
  toastKillSwitch: {
    bn: "জরুরি থামানো হয়েছে! সব এআই কাজ L0 মোডে বন্ধ।",
    en: "Kill Switch activated! Agent dropped to L0.",
  },
  toastDegradedOn: {
    bn: "সীমিত মোড (শুধু দেখা যাবে) চালু হয়েছে",
    en: "Read-only degraded mode enabled",
  },
  toastDegradedOff: {
    bn: "স্বাভাবিক মোড চালু হয়েছে",
    en: "Normal mode restored",
  },
  toastDegradedBlocked: {
    bn: "সীমিত মোডে পরিবর্তন করা যাবে না",
    en: "Action blocked in Read-Only Mode",
  },
  toastApproved: {
    bn: "অ্যাকশনটি অনুমোদিত হয়েছে",
    en: "Action approved",
  },
  toastExecuted: {
    bn: "সমাধান কার্যকর হয়েছে! এখন সুস্থতা যাচাই করুন।",
    en: "Action executed! Verify recovery next.",
  },
  toastReplayed: {
    bn: "ডাবল রিকোয়েস্ট আটকানো হয়েছে (200 OK)।",
    en: "Duplicate replay suppressed (200 OK).",
  },
  toastRejected: {
    bn: "পর্যালোচনায় পাঠানো হয়েছে",
    en: "Returned to review",
  },
  toastEscalated: {
    bn: "মানুষের হাতে হস্তান্তর করা হয়েছে",
    en: "Escalated to human",
  },
  toastVerified: {
    bn: "সার্ভিস সুস্থ হয়েছে! এখন ঘটনা বন্ধ করতে পারবেন।",
    en: "Recovery verified! Ready to close.",
  },
  toastClosureRefused: {
    bn: "এখনো বন্ধ করা যাবে না! আগে সুস্থতা যাচাই করুন।",
    en: "Closure refused! Verify recovery first.",
  },
  toastClosed: {
    bn: "ঘটনাটি সফলভাবে বন্ধ করা হয়েছে",
    en: "Incident closed successfully",
  },
  toastReopened: {
    bn: "ঘটনাটি পুনরায় খোলা হয়েছে",
    en: "Incident reopened",
  },
  toastPlanEdited: {
    bn: "সমাধানের ধাপ সংশোধিত হয়েছে",
    en: "Plan step updated",
  },
  toastTakeOver: {
    bn: "দায়িত্ব আপনার হাতে নেওয়া হয়েছে",
    en: "You took over control",
  },
  toastAdapterSwitched: {
    bn: "অ্যাডাপ্টার পরিবর্তন করা হয়েছে",
    en: "Adapter switched",
  },
  toastCauseSaved: {
    bn: "সংশোধন সংরক্ষণ করা হয়েছে",
    en: "Attribution correction saved",
  },
  toastClarificationSaved: {
    bn: "আপনার সিদ্ধান্ত গ্রহণ করা হয়েছে",
    en: "Clarification submitted",
  },
  toastDemoReset: {
    bn: "ডেমো প্রথম অবস্থায় রিসেট হয়েছে",
    en: "Demo data reset",
  },
  toastScenarioReplayed: {
    bn: "দৃশ্যপট রিপ্লে সম্পন্ন হয়েছে",
    en: "Scenario replayed",
  },
  toastSignedOut: {
    bn: "লগআউট সম্পন্ন হয়েছে",
    en: "Signed out",
  },
  toastProfileSaved: {
    bn: "প্রোফাইল তথ্য সংরক্ষণ করা হয়েছে",
    en: "Profile updated",
  },
  toastAgentRan: {
    bn: "এজেন্ট ধাপ সম্পন্ন হয়েছে",
    en: "Agent run completed",
  },
  guardrailBlockedSummary: {
    bn: "নিরাপত্তা গার্ডরেল দ্বারা ব্লক ও কোয়ারেন্টাইন করা হয়েছে",
    en: "Blocked and quarantined by safety guardrail",
  },
}

export const SCENARIO_LABELS: Record<string, LocalizedText> = {
  A: { bn: "A: কানেকশন পুল ভেঙে গেছে", en: "A: Connection pool collapsed" },
  B: { bn: "B: ক্যানারি ব্যর্থ হচ্ছে", en: "B: Canary is failing" },
  C: { bn: "C: মেশ রেট-লিমিট ব্লক করছে", en: "C: Mesh is shedding" },
  D: { bn: "D: রিট্রাই সমস্যা বাড়িয়েছে", en: "D: Retries amplified it" },
  E: { bn: "E: একটি পড ক্র্যাশ করেছে", en: "E: One pod crashed" },
  F: { bn: "F: মানুষ এইমাত্র বদলেছে", en: "F: A human just changed it" },
  G: { bn: "G: দুই কন্ট্রোলারের সংঘর্ষ", en: "G: Two controllers fight" },
  H: { bn: "H: সমাধান ব্যর্থ হয়েছে", en: "H: The remediation failed" },
  I: { bn: "I: দুটি পরিবর্তন কাছাকাছি সময়ে", en: "I: Two changes" },
  J: { bn: "J: বিলম্বিত প্রভাব", en: "J: Delayed effect" },
  K: { bn: "K: গিটের বাইরে পরিবর্তন", en: "K: Change outside Git" },
  L: { bn: "L: মেশের বাইরে মূল কারণ", en: "L: Cause outside the mesh" },
  M: { bn: "M: মেটাস্টেবল রিট্রাই ঝড়", en: "M: Metastable storm" },
  N: { bn: "N: গ্রে ফেইলিউর (ধীর ল্যাটেন্সি)", en: "N: Gray failure" },
  O: { bn: "O: অ্যালার্ট ঝড় (১৫ সার্ভিস)", en: "O: Alert storm" },
  P: { bn: "P: তথ্য ঘাটতি (ব্লাইন্ড স্পট)", en: "P: Blind spot" },
  Q: { bn: "Q: প্রম্পট ইনজেকশন ব্লক", en: "Q: Prompt injection" },
  R: { bn: "R: ত্রুটিপূর্ণ মডেল গার্ডরেল", en: "R: Faulty model" },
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
