import type { AutonomyLevel, IncidentStatus, LocalizedText, NavSection, RoleId } from "@/types/ops"

export const UI_TEXT = {
  appTitle: {
    bn: "CHA-BAGAN OPS AI",
    en: "CHA-BAGAN OPS AI",
  },
  appSubtitle: {
    bn: "কলাপাতা পে মনিটর",
    en: "Kolapata Pay Monitor",
  },
  landingNavArchitecture: {
    bn: "আর্কিটেকচার",
    en: "Architecture",
  },
  landingNavLogin: {
    bn: "লগইন",
    en: "Sign In",
  },
  landingHeroTitle: {
    bn: "এসএলও সত্যিই পুড়ছে কিনা সিদ্ধান্ত নিন",
    en: "Decide if the SLO is really burning",
  },
  landingHeroSubtitle: {
    bn: "চা-বাগান অপস এআই মেশ ইনসিডেন্টকে আসল কনফিগ পরিবর্তনের সাথে যুক্ত করে, নিরাপদ সমাধান প্রস্তাব করে, এবং মানুষ বা অন্য কন্ট্রোলার ইতিমধ্যে দায়িত্বে থাকলে কাজ করতে অস্বীকার করে।",
    en: "CHA-BAGAN OPS AI attributes mesh incidents to real config changes, proposes safe recovery, and refuses to act when a human or another controller already owns the outcome.",
  },
  landingHeroCta: {
    bn: "অপারেটর কনসোলে প্রবেশ",
    en: "Enter operator console",
  },
  landingArchTitle: {
    bn: "সিস্টেম আর্কিটেকচার",
    en: "System architecture",
  },
  landingArchSubtitle: {
    bn: "হেক্সাগোনাল ডোমেইন কোর, পরিবর্তনযোগ্য অ্যাডাপ্টার, এবং মানুষের নিয়ন্ত্রণে বাউন্ডেড এজেন্ট — কলাপাতা পে সার্ভিস-মেশ ইনসিডেন্টের জন্য।",
    en: "Hexagonal domain core, swappable adapters, and a bounded agent under human control — built for Kolapata Pay service-mesh incidents.",
  },
  landingOpenFullView: {
    bn: "পূর্ণ ভিউ",
    en: "Full view",
  },
  landingShowcaseTitle: {
    bn: "প্রোডাক্ট ট্যুর",
    en: "Product tour",
  },
  landingShowcasePrev: {
    bn: "আগের স্ক্রিন",
    en: "Previous screen",
  },
  landingShowcaseNext: {
    bn: "পরের স্ক্রিন",
    en: "Next screen",
  },
  landingSlideDashboardTitle: {
    bn: "ওভারভিউ ড্যাশবোর্ড",
    en: "Overview dashboard",
  },
  landingSlideDashboardDesc: {
    bn: "লাইভ এসএলও স্বাস্থ্য, বাজেট ও ইনসিডেন্ট স্ট্যাটাস এক নজরে।",
    en: "Live SLO health, error budget, and incident status at a glance.",
  },
  landingSlideSliTitle: {
    bn: "এসএলআই ও বাজেট",
    en: "SLI & budget",
  },
  landingSlideSliDesc: {
    bn: "ইউজার-ভিজিবল ত্রুটি ও এক্সক্লুশন রুল — ড্যাশবোর্ড নয়, গ্রাহকের সত্য।",
    en: "User-visible errors and exclusion rules — customer truth, not dashboard noise.",
  },
  landingSlideAttributionTitle: {
    bn: "রুট-কজ অ্যাট্রিবিউশন",
    en: "Root-cause attribution",
  },
  landingSlideAttributionDesc: {
    bn: "মেট্রিক, লগ ও ট্রেস প্রমাণ দিয়ে কনফিগ পরিবর্তন চিহ্নিত করুন।",
    en: "Pin the config change with metric, log, and trace evidence.",
  },
  landingSlideRecoveryTitle: {
    bn: "নিরাপদ রিকভারি",
    en: "Safe recovery",
  },
  landingSlideRecoveryDesc: {
    bn: "সেফটি গেট ও ধাপে ধাপে রোলব্যাক — মানুষের নিয়ন্ত্রণে।",
    en: "Safety gates and staged rollback under human control.",
  },
  landingSlideAgentTitle: {
    bn: "এজেন্ট কন্ট্রোল",
    en: "Agent control",
  },
  landingSlideAgentDesc: {
    bn: "অটোনমি লেভেল, গার্ডরেল ও ট্র্যাজেক্টরি — বাউন্ডেড টুলিং।",
    en: "Autonomy levels, guardrails, and trajectories — bounded tooling.",
  },
  landingSlideLogsTitle: {
    bn: "সিস্টেম লগ",
    en: "System logs",
  },
  landingSlideLogsDesc: {
    bn: "লাইভ স্ট্রিম, ক্যাটাগরি ট্যাব ও রেডিয়াল ট্রাফিক ভিউ।",
    en: "Live stream, category tabs, and radial traffic views.",
  },
  landingSlideObservabilityTitle: {
    bn: "অবজারভেবিলিটি",
    en: "Observability",
  },
  landingSlideObservabilityDesc: {
    bn: "ওয়ার্কার হেলথ, অ্যাকশন পাস/ফেল ও সিস্টেম গেজ।",
    en: "Worker health, action pass/fail, and system gauges.",
  },
  landingCloseView: {
    bn: "বন্ধ",
    en: "Close",
  },
  landingZoomIn: {
    bn: "জুম ইন",
    en: "Zoom in",
  },
  landingZoomOut: {
    bn: "জুম আউট",
    en: "Zoom out",
  },
  landingZoomReset: {
    bn: "রিসেট",
    en: "Reset",
  },
  landingPillar1Title: {
    bn: "আসল ত্রুটি দেখুন",
    en: "Observe the true error",
  },
  landingPillar1Desc: {
    bn: "এক্সক্লুশনসহ ইউজার-ভিজিবল এসএলআই — ড্যাশবোর্ড ত্রুটির হারই গ্রাহকের হার নয়।",
    en: "User-visible SLI with exclusions — dashboard error rate is not the customer-facing rate.",
  },
  landingPillar2Title: {
    bn: "পরিবর্তন খুঁজে বের করুন",
    en: "Attribute the change",
  },
  landingPillar2Desc: {
    bn: "টেলিমেট্রির সাথে গিটঅপস, ফ্ল্যাগ ও মেশ ডিফ মিলান — ভাঙা সার্ভিসই সবসময় মূল কারণ নয়।",
    en: "Correlate telemetry with GitOps, flags, and mesh diffs — a failing service is usually not the broken thing.",
  },
  landingPillar3Title: {
    bn: "নিরাপদে সমাধান করুন",
    en: "Remediate safely",
  },
  landingPillar3Desc: {
    bn: "গার্ডরেইলসহ রিকভারি ল্যাডার — অন্য কন্ট্রোলারের সাথে লড়াই করা ফিক্স না-করাই ভালো।",
    en: "Recovery ladder with guardrails — a fix that fights another controller is worse than no fix.",
  },
  landingDiagramOverview: {
    bn: "সিস্টেম ওভারভিউ",
    en: "System overview",
  },
  landingDiagramHexagonal: {
    bn: "হেক্সাগোনাল পোর্ট",
    en: "Hexagonal ports",
  },
  landingDiagramLifecycle: {
    bn: "ইনসিডেন্ট লাইফসাইকেল",
    en: "Incident lifecycle",
  },
  landingDiagramGuardrails: {
    bn: "এজেন্ট নিরাপত্তা গার্ডরেইল",
    en: "Agent safety guardrails",
  },
  landingLayerUiTitle: {
    bn: "প্রেজেন্টেশন",
    en: "Presentation",
  },
  landingLayerUiItem1: {
    bn: "অপারেটর UI",
    en: "Operator UI",
  },
  landingLayerUiItem2: {
    bn: "ভূমিকা ভিত্তিক ভিউ",
    en: "Role-based views",
  },
  landingLayerServingTitle: {
    bn: "মাল্টি-ইনস্ট্যান্স সার্ভিং (R17)",
    en: "Multi-instance serving (R17)",
  },
  landingLayerServingItem1: {
    bn: "লোড ব্যালান্সার",
    en: "Load balancer",
  },
  landingLayerServingItem2: {
    bn: "API #1 / API #2",
    en: "API #1 / API #2",
  },
  landingLayerServingItem3: {
    bn: "শেয়ার্ড স্টোর ও ব্যাকগ্রাউন্ড ওয়ার্কার",
    en: "Shared store & background worker",
  },
  landingLayerDomainTitle: {
    bn: "হেক্সাগোনাল ডোমেইন কোর",
    en: "Hexagonal domain core",
  },
  landingLayerDomainItem1: {
    bn: "এসএলও ও বার্ন রেট",
    en: "SLO & burn rate",
  },
  landingLayerDomainItem2: {
    bn: "অ্যাট্রিবিউশন ও গার্ডরেইল",
    en: "Attribution & guardrails",
  },
  landingLayerDomainItem3: {
    bn: "লাইফসাইকেল ও অডিট",
    en: "Lifecycle & audit",
  },
  landingLayerAdaptersTitle: {
    bn: "অ্যাডাপ্টার ও বাইরের সিস্টেম",
    en: "Adapters & external systems",
  },
  landingLayerAdaptersItem1: {
    bn: "OTel টেলিমেট্রি",
    en: "OTel telemetry",
  },
  landingLayerAdaptersItem2: {
    bn: "ChangeEvent সোর্স",
    en: "ChangeEvent sources",
  },
  landingLayerAdaptersItem3: {
    bn: "GitOps PR",
    en: "GitOps PR",
  },
  landingLayerAdaptersItem4: {
    bn: "LLM ও অ্যালার্ট",
    en: "LLM & alerts",
  },
  landingDomainCoreDesc: {
    bn: "ফ্রেমওয়ার্ক-মুক্ত ডোমেইন — কোনো HTTP, DB বা LLM ইমপোর্ট নেই।",
    en: "Framework-free domain — no HTTP, DB, or LLM imports.",
  },
  landingPortDriving: {
    bn: "ড্রাইভিং পোর্ট",
    en: "Driving port",
  },
  landingPortIncidentCommand: {
    bn: "IncidentCommand",
    en: "IncidentCommand",
  },
  landingPortMetrics: {
    bn: "MetricsQuery",
    en: "MetricsQuery",
  },
  landingPortLogs: {
    bn: "LogQuery",
    en: "LogQuery",
  },
  landingPortTraces: {
    bn: "TraceQuery",
    en: "TraceQuery",
  },
  landingPortChange: {
    bn: "ChangeEvent",
    en: "ChangeEvent",
  },
  landingPortRemediation: {
    bn: "Remediation",
    en: "Remediation",
  },
  landingPortReasoning: {
    bn: "Reasoning",
    en: "Reasoning",
  },
  landingPortNotification: {
    bn: "Notification",
    en: "Notification",
  },
  landingPortAudit: {
    bn: "AuditStore",
    en: "AuditStore",
  },
  landingPortClock: {
    bn: "Clock",
    en: "Clock",
  },
  landingPipelineTitle: {
    bn: "৮-ধাপের ওয়ার্কফ্লো",
    en: "8-stage workflow",
  },
  landingPipeCollect: {
    bn: "Collect",
    en: "Collect",
  },
  landingPipeObserve: {
    bn: "Observe",
    en: "Observe",
  },
  landingPipeCorrelate: {
    bn: "Correlate",
    en: "Correlate",
  },
  landingPipeAttribute: {
    bn: "Attribute",
    en: "Attribute",
  },
  landingPipeDecide: {
    bn: "Decide",
    en: "Decide",
  },
  landingPipeRemediate: {
    bn: "Remediate",
    en: "Remediate",
  },
  landingPipeVerify: {
    bn: "Verify",
    en: "Verify",
  },
  landingPipeLearn: {
    bn: "Learn",
    en: "Learn",
  },
  landingGuardInput: {
    bn: "Input",
    en: "Input",
  },
  landingGuardTool: {
    bn: "Tool",
    en: "Tool",
  },
  landingGuardOutput: {
    bn: "Output",
    en: "Output",
  },
  landingGuardPolicy: {
    bn: "Policy",
    en: "Policy",
  },
  landingGuardBudget: {
    bn: "Budget",
    en: "Budget",
  },
  landingAutonomyLabel: {
    bn: "স্বায়ত্তশাসন স্তর",
    en: "Autonomy levels",
  },
  landingAutonomyL0: {
    bn: "L0 পরামর্শ",
    en: "L0 advise",
  },
  landingAutonomyL1: {
    bn: "L1 অনুমোদন",
    en: "L1 approve",
  },
  landingAutonomyL2: {
    bn: "L2 সীমিত অটো",
    en: "L2 bounded auto",
  },
  landingAutonomyL3: {
    bn: "L3 তত্ত্বাবধান",
    en: "L3 supervised",
  },
  landingKillSwitchNote: {
    bn: "কিল সুইচ ও মানুষের চেকপয়েন্ট এজেন্টকে যেকোনো সময় থামাতে পারে।",
    en: "Kill switch and human checkpoints can stop the agent at any time.",
  },
  landingFooterTagline: {
    bn: "কলাপাতা পের জন্য সার্ভিস-মেশ এসএলও, অ্যাট্রিবিউশন ও বাউন্ডেড রিমিডিয়েশন।",
    en: "Service-mesh SLO, attribution & bounded remediation for Kolapata Pay.",
  },
  landingFooterCopyright: {
    bn: "© ২০২৬ Runtime Terrors — চা-বাগান অপস এআই",
    en: "© 2026 Runtime Terrors — CHA-BAGAN OPS AI",
  },
  landingFooterStatus: {
    bn: "ডেমো প্ল্যাটফর্ম প্রস্তুত",
    en: "Demo platform ready",
  },
  loginBack: {
    bn: "ল্যান্ডিংয়ে ফিরুন",
    en: "Back to landing",
  },
  navGroupMain: {
    bn: "মেনু",
    en: "Menu",
  },
  navOverview: {
    bn: "সারসংক্ষেপ",
    en: "Overview",
  },
  navSli: {
    bn: "এসএলআই",
    en: "SLI",
  },
  navAttribution: {
    bn: "কারণ",
    en: "Attribution",
  },
  navRecovery: {
    bn: "সমাধান",
    en: "Recovery",
  },
  navAgent: {
    bn: "এজেন্ট",
    en: "Agent",
  },
  navWorkers: {
    bn: "ওয়ার্কার্স",
    en: "Workers",
  },
  navLogs: {
    bn: "লগস",
    en: "Logs",
  },
  navAlerts: {
    bn: "সতর্কতা",
    en: "Alerts",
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
  degradedBannerServerDesc: {
    bn: "প্ল্যাটফর্ম নিজে থেকে এই মোড চালু করেছে। কারণ ঠিক হলে এটি নিজেই বন্ধ হবে।",
    en: "The platform turned this on automatically. It clears on its own once the cause recovers.",
  },
  degradedReasonSince: {
    bn: "শুরু",
    en: "since",
  },
  degradedModeServerLocked: {
    bn: "প্ল্যাটফর্ম সমস্যার কারণে চালু; ম্যানুয়ালি বন্ধ করা যাবে না",
    en: "On because of a platform fault; cannot be turned off manually",
  },
  obsTelemetryBudgetTitle: {
    bn: "টেলিমেট্রি কোয়েরি বাজেট",
    en: "Telemetry Query Budget",
  },
  obsTelemetryBudgetDesc: {
    bn: "মনিটর করা ব্যাকএন্ডে প্ল্যাটফর্ম নিজে কত কোয়েরি পাঠায়",
    en: "How many queries the platform itself sends to monitored backends",
  },
  obsActivePathLabel: {
    bn: "সক্রিয় পথ",
    en: "Active path",
  },
  obsQueriesLastCycleLabel: {
    bn: "শেষ বিশ্লেষণ চক্রে কোয়েরি",
    en: "Queries in last analysis cycle",
  },
  obsQueriesPerMinuteLabel: {
    bn: "গত ৬০ সেকেন্ডে কোয়েরি",
    en: "Queries in last 60 seconds",
  },
  obsCacheHitRatioLabel: {
    bn: "ক্যাশ হিট অনুপাত",
    en: "Cache hit ratio",
  },
  obsBudgetCapLabel: {
    bn: "প্রতি চক্রের সীমা",
    en: "Per-cycle cap",
  },
  obsNoActivePath: {
    bn: "কোনো লাইভ পথ নেই",
    en: "No live path",
  },
  obsTelemetryBudgetEmpty: {
    bn: "লাইভ টেলিমেট্রি বন্ধ; ফিক্সচার মোডে মনিটর করা সিস্টেমে কোনো কোয়েরি যায় না।",
    en: "Live telemetry is off; fixture mode sends no queries to the monitored system.",
  },
  obsTelemetryBudgetError: {
    bn: "টেলিমেট্রি বাজেট লোড করা যায়নি।",
    en: "Could not load the telemetry budget.",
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
  clearAllBtn: {
    bn: "সব মুছুন",
    en: "Clear all",
  },
  alertOkBadge: {
    bn: "স্বাভাবিক",
    en: "OK",
  },
  unreadLabel: {
    bn: "অপঠিত",
    en: "Unread",
  },
  errorBoundaryTitle: {
    bn: "কিছু একটা সমস্যা হয়েছে",
    en: "Something went wrong",
  },
  errorBoundaryReload: {
    bn: "পুনরায় লোড করুন",
    en: "Reload App",
  },
  showBreadcrumbLabel: {
    bn: "হেডার ব্রেডক্রাম্ব দেখান",
    en: "Show Header Breadcrumb",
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
    bn: "ড্যাশবোর্ড",
    en: "Dashboard",
  },
  userVisibleErrorRate: {
    bn: "ইউজার-ভিজিবল",
    en: "User-Visible",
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
  objectKindLabel: {
    bn: "অবজেক্টের ধরন",
    en: "Object Kind",
  },
  previousValueLabel: {
    bn: "পূর্বের মান",
    en: "Previous Value",
  },
  currentValueLabel: {
    bn: "বর্তমান মান",
    en: "Current Value",
  },
  declineCauseBtn: {
    bn: "কারণ প্রত্যাখ্যান",
    en: "Decline Attribution",
  },
  declineCauseDialogDesc: {
    bn: "প্রমাণ অপর্যাপ্ত হলে কারণ প্রত্যাখ্যান করুন এবং ইনসিডেন্টটি মানব রিভিউতে পাঠান।",
    en: "Decline this attribution when evidence is insufficient and move the incident to NEEDS_REVIEW.",
  },
  declineReasonLabel: {
    bn: "প্রত্যাখ্যানের কারণ",
    en: "Decline Reason",
  },
  toastCauseDeclined: {
    bn: "কারণ প্রত্যাখ্যান করা হয়েছে এবং রিভিউতে পাঠানো হয়েছে",
    en: "Attribution declined and moved to NEEDS_REVIEW",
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
  agentWorkspaceTitle: {
    bn: "এআই বিশ্লেষণ ও কোড ফিক্স (সেকশন ৭)",
    en: "AI Investigation & Code Fix (Section 7)",
  },
  agentTaskLogMatch: {
    bn: "১. প্রক্সি লগ ফেইলিওর ম্যাচ",
    en: "1. Proxy Log Failure-Mode Match",
  },
  agentTaskDiffIntent: {
    bn: "২. কনফিগ ডিফ ও কমিট ইন্টেন্ট",
    en: "2. Config Diff & Commit Intent",
  },
  agentTaskTraceOwner: {
    bn: "৩. ট্রেস মালিকানা যাচাই",
    en: "3. Trace Ownership Correlation",
  },
  agentTaskNarrative: {
    bn: "৪. কারণ ও অনিশ্চয়তা বিবরণ",
    en: "4. Causal Narrative & Uncertainty",
  },
  agentProposedDiffTitle: {
    bn: "প্রস্তাবিত কোড / কনফিগ ফিক্স প্যাচ",
    en: "Proposed Code / Config Fix Patch",
  },
  agentOutageFallbackTitle: {
    bn: "এআই সার্ভিস অনুপলব্ধ — ম্যানুয়াল রিভিউ মোড",
    en: "AI Service Degraded — Routed to Manual Review",
  },
  agentOutageFallbackDesc: {
    bn: "মূল পর্যবেক্ষণ ও প্রমাণ সংরক্ষিত হয়েছে। কোনো অনুমানকৃত শতাংশ দেখানো হয়নি; নিচে মানব অনুমোদন বা এডিট ব্যবহার করুন।",
    en: "Original observations and evidence IDs are preserved with zero invented probabilities. Complete human review below.",
  },
  agentNoIncidentPrompt: {
    bn: "বিশ্লেষণ শুরু করতে একটি সক্রিয় ঘটনা নির্বাচন করুন বা ইমুলেট করুন।",
    en: "Select or emulate an active incident to run AI investigation.",
  },
  humanReviewTitle: {
    bn: "মানব পর্যালোচনা ও অনুমোদন",
    en: "Human Review & Approval Gate",
  },
  humanReviewNeedsInput: {
    bn: "এআই অনিশ্চিত — অনুগ্রহ করে নিশ্চিত করুন",
    en: "Clarification Needed (NEEDS_REVIEW)",
  },
  humanReviewAwaitingApproval: {
    bn: "কাজ চালানোর আগে মানব অনুমোদন প্রয়োজন",
    en: "Awaiting Human Approval",
  },
  humanReviewAllClear: {
    bn: "এই ঘটনার জন্য কোনো মানব রিভিউ বাকি নেই।",
    en: "No pending human review checkpoints for this incident.",
  },
  trajectoryTraceView: {
    bn: "ট্রেস ভিউ",
    en: "Trace View",
  },
  trajectoryTableView: {
    bn: "টেবিল ভিউ",
    en: "Table View",
  },
  workerAgentTaskBadge: {
    bn: "এজেন্ট টাস্ক",
    en: "Agent Task",
  },
  workerFilterAgentTasks: {
    bn: "শুধু এজেন্ট টাস্ক",
    en: "Agent Tasks Only",
  },
  agentWorkerDispatchTitle: {
    bn: "ওয়ার্কার টাস্ক এক্সিকিউশন",
    en: "Worker Task Execution",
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
    bn: "সব সমস্যা",
    en: "All Incidents",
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
  statusFiring: {
    bn: "সক্রিয় অ্যালার্ট",
    en: "FIRING",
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
    bn: "সার্ভিস বাজেট",
    en: "Service Budgets",
  },
  offEdgeServicesTitle: {
    bn: "অফ-এজ সার্ভিস (ইন্টারনাল মেট্রিক্স)",
    en: "Off-Edge Services (Internal Metrics)",
  },
  tablePathScope: {
    bn: "পাথ স্কোপ",
    en: "Path Scope",
  },
  pathEdge: {
    bn: "এজ পাথ",
    en: "Edge Path",
  },
  pathOffEdge: {
    bn: "অফ-এজ",
    en: "Off-Edge",
  },
  tableInternalErrorRate: {
    bn: "ইন্টারনাল এরর রেট",
    en: "Internal Error Rate",
  },
  tableIncidentCount: {
    bn: "ইনসিডেন্ট",
    en: "Incidents",
  },
  longWindowLabel: {
    bn: "১ ঘন্টা",
    en: "1h Window",
  },
  shortWindowLabel: {
    bn: "৫ মিনিট",
    en: "5m Window",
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
  sloPlatformOnlyNotice: {
    bn: "SLO লক্ষ্যমাত্রা ও এক্সক্লুশন পরিবর্তনের জন্য Platform Engineer রোল প্রয়োজন।",
    en: "SLO target and exclusion settings require the Platform Engineer role.",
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
  themeColorLabel: {
    bn: "থিমের রঙ",
    en: "Theme Color",
  },
  themeModeLabel: {
    bn: "থিম মোড",
    en: "Theme Mode",
  },
  themeModeLight: {
    bn: "লাইট",
    en: "Light",
  },
  themeModeDark: {
    bn: "ডার্ক",
    en: "Dark",
  },
  themeModeSystem: {
    bn: "সিস্টেম",
    en: "System",
  },
  llmConfigTitle: {
    bn: "এআই মডেল কনফিগ",
    en: "AI Model Config",
  },
  llmEnabledLabel: {
    bn: "লাইভ এলএলএম চালু",
    en: "Enable Live LLM",
  },
  llmBaseUrlLabel: {
    bn: "প্রোভাইডার বেস ইউআরএল",
    en: "Provider Base URL",
  },
  llmModelLabel: {
    bn: "মডেল আইডি",
    en: "Model ID",
  },
  llmApiKeyLabel: {
    bn: "এপিআই কী",
    en: "API Key",
  },
  llmApiKeyPlaceholder: {
    bn: "নতুন এপিআই কী লিখুন...",
    en: "Enter API key...",
  },
  llmConfiguredBadge: {
    bn: "কী সেট আছে",
    en: "Key Set",
  },
  llmSaveBtn: {
    bn: "মডেল সংরক্ষণ ও প্রয়োগ করুন",
    en: "Save & Apply Model",
  },
  llmSavedToast: {
    bn: "এআই মডেল কনফিগারেশন আপডেট হয়েছে",
    en: "AI model configuration updated",
  },
  settingsTabTheme: {
    bn: "থিম",
    en: "Theme",
  },
  settingsTabTypography: {
    bn: "ফন্ট",
    en: "Typography",
  },
  settingsTabWorkspace: {
    bn: "পছন্দ",
    en: "Preferences",
  },
  settingsTabAi: {
    bn: "এআই মডেল",
    en: "AI Model",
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
    bn: "অপর্যাপ্ত প্রমাণ",
    en: "Insufficient Evidence",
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
  toastRouteDenied: {
    bn: "এই পেজে আপনার রোলের অনুমতি নেই — ড্যাশবোর্ডে নেওয়া হয়েছে।",
    en: "Your role does not have access to that route — redirected to Dashboard.",
  },
  aiConfigBtn: {
    bn: "AI কনফিগার ও টেস্ট",
    en: "Configure & Test AI",
  },
  historyFilterHuman: {
    bn: "মানুষ",
    en: "Human",
  },
  alertWindowLabel: {
    bn: "উইন্ডো",
    en: "Window",
  },
  alertSummaryLabel: {
    bn: "বিবরণ",
    en: "Summary",
  },
  pirGeneratedAtLabel: {
    bn: "তৈরির সময়",
    en: "Generated",
  },
  pirDownloadBtn: {
    bn: "ডাউনলোড (MD)",
    en: "Download MD",
  },
  tableIncident: {
    bn: "ইনসিডেন্ট",
    en: "Incident",
  },
  aiConfigDialogTitle: {
    bn: "এআই কনফিগারেশন",
    en: "AI Configuration",
  },
  aiConfigDialogDesc: {
    bn: "আপনার AgentRouter / OpenAI-compatible Base URL, Model ও API Token সেট করে লাইভ টেস্ট করুন।",
    en: "Configure your AgentRouter / OpenAI-compatible Base URL, Model, and API Token, then test live.",
  },
  aiTestBtn: {
    bn: "কানেকশন টেস্ট",
    en: "Test Connection",
  },
  aiTestingLabel: {
    bn: "টেস্ট চলছে...",
    en: "Testing...",
  },
  aiTestOk: {
    bn: "সংযোগ সফল",
    en: "Connected",
  },
  aiTestFail: {
    bn: "সংযোগ ব্যর্থ",
    en: "Connection Failed",
  },
  aiSecurityHint: {
    bn: "টোকেনটি শুধু ব্যাকএন্ড SQLite ডাটাবেজে AES-256-GCM এনক্রিপ্টেড অবস্থায় সেভ হয়—ব্রাউজারে সংরক্ষণ করা হয় না।",
    en: "Token is AES-256-GCM encrypted in the backend database only — never stored in browser storage.",
  },
  aiConfiguredBadge: {
    bn: "AI সক্রিয়",
    en: "AI Configured",
  },
  aiFallbackBadge: {
    bn: "রুলস ফলব্যাক",
    en: "Rules Fallback",
  },
  guardrailsTitle: {
    bn: "গার্ডরেল লেয়ার",
    en: "Guardrail Layers",
  },
  guardrailInputLabel: {
    bn: "Input: প্রম্পট ইনজেকশন ফিল্টার",
    en: "Input: Prompt Injection Filter",
  },
  guardrailToolLabel: {
    bn: "Tool: অনুমোদিত টুল ও স্কিমা",
    en: "Tool: Allowlist & Schema",
  },
  guardrailOutputLabel: {
    bn: "Output: JSON ও প্রমাণ যাচাই",
    en: "Output: JSON & Evidence Check",
  },
  guardrailPolicyLabel: {
    bn: "Policy: ৮-ধাপের সেফটি চেইন",
    en: "Policy: 8-Step Safety Chain",
  },
  guardrailBudgetLabel: {
    bn: "Budget: স্টেপ, টোকেন ও সময় সীমা",
    en: "Budget: Step, Token & Time Caps",
  },
  trajectoryEmptyHint: {
    bn: "এখনো কোনো AI ধাপ রেকর্ড হয়নি। বাউন্ডেড টুল ও গার্ডরেল দেখতে উপরে Run Agent চাপুন।",
    en: "No AI steps recorded yet. Click Run Agent above to execute bounded tools and guardrail checks.",
  },
  navObservability: {
    bn: "পর্যবেক্ষণ",
    en: "Observability",
  },
  navPir: {
    bn: "পিআইআর",
    en: "PIR",
  },
  obsPageTitle: {
    bn: "অবজারভেবিলিটি",
    en: "Observability",
  },
  obsWorkerHealth: {
    bn: "ওয়ার্কার ও আউটবক্স হেলথ",
    en: "Worker & Outbox Health",
  },
  obsQueueDepthLabel: {
    bn: "কিউ ডেপথ / বয়স",
    en: "Queue Depth / Age",
  },
  obsActionCountsLabel: {
    bn: "অ্যাকশন সফল / ব্যর্থ",
    en: "Actions Passed / Failed",
  },
  obsPlatformTrafficLabel: {
    bn: "প্ল্যাটফর্ম রিকোয়েস্ট ও p99",
    en: "Platform Req & p99 Latency",
  },
  obsOtlpLabel: {
    bn: "OTLP এক্সপোর্ট (S / M / L)",
    en: "OTLP Exported (S / M / L)",
  },
  obsAlertRulesTitle: {
    bn: "অ্যালার্ট নিয়ম",
    en: "Alert Rules",
  },
  obsConditionLabel: {
    bn: "শর্ত",
    en: "Condition",
  },
  obsWindowLabel: {
    bn: "উইন্ডো",
    en: "Window",
  },
  obsRecoveryLabel: {
    bn: "রিকভারি",
    en: "Recovery",
  },
  obsPerServiceTitle: {
    bn: "সার্ভিস মেট্রিক্স",
    en: "Service Metrics",
  },
  obsEvidenceLabel: {
    bn: "প্রমাণ",
    en: "Evidence",
  },
  obsRequestRateLabel: {
    bn: "রিকোয়েস্ট",
    en: "Requests",
  },
  obsUserErrorLabel: {
    bn: "ইউজার এরর",
    en: "User Error",
  },
  obsExcludedLabel: {
    bn: "বাদ দেওয়া",
    en: "Excluded",
  },
  obsBurnWindowsLabel: {
    bn: "বার্ন (১ঘ / ৫মি)",
    en: "Burn (1h / 5m)",
  },
  obsLatencyMetaFootnote: {
    bn: "p99 • /api/* (GET/POST) • concurrency 1 • ৩সে পোল",
    en: "p99 • /api/* (GET/POST) • concurrency 1 • 3s poll",
  },
  actionPendingLabel: { bn: "অপেক্ষমাণ", en: "Pending" },
  actionApprovedLabel: { bn: "অনুমোদিত", en: "Approved" },
  actionExecutedLabel: { bn: "কার্যকর হয়েছে", en: "Executed" },
  actionRejectedLabel: { bn: "বাতিল", en: "Rejected" },
  idempotentLabel: { bn: "আইডেমপোটেন্ট", en: "Idempotent" },
  nonIdempotentLabel: { bn: "নন-আইডেমপোটেন্ট", en: "Non-idempotent" },
  editPlanShortBtn: { bn: "প্ল্যান এডিট", en: "Edit Plan" },
  pirPageTitle: {
    bn: "পোস্ট-ইনসিডেন্ট রিভিউ",
    en: "Post-Incident Review",
  },
  pirGenerateBtn: {
    bn: "PIR রিপোর্ট তৈরি করুন",
    en: "Generate PIR",
  },
  pirRootCauseLabel: {
    bn: "মূল কারণ",
    en: "Root Cause",
  },
  pirImpactLabel: {
    bn: "ইমপ্যাক্ট সারসংক্ষেপ",
    en: "Impact Summary",
  },
  pirActionItemsLabel: {
    bn: "পরবর্তী করণীয়",
    en: "Action Items",
  },
  pirCalibrationTitle: {
    bn: "এআই ক্যালিব্রেশন",
    en: "AI Calibration",
  },
  pirTotalPredictions: {
    bn: "মোট অনুমান",
    en: "Total Predictions",
  },
  pirPrecisionLabel: {
    bn: "সঠিকতার হার",
    en: "Precision",
  },
  pirCorrectionsTitle: {
    bn: "সংশোধন ইতিহাস",
    en: "Corrections History",
  },
  sloExportBtn: {
    bn: "OpenSLO / Prometheus এক্সপোর্ট",
    en: "Export OpenSLO / Prometheus",
  },
  sloDownloadYamlBtn: {
    bn: "YAML ডাউনলোড",
    en: "Download YAML",
  },
  sloLatencyLabel: {
    bn: "ল্যাটেন্সি SLI (p99)",
    en: "Latency SLI (p99)",
  },
  sloMerchantLabel: {
    bn: "মার্চেন্ট SLI হেলথ",
    en: "Per-Merchant SLI Health",
  },
  githubConfigBtn: {
    bn: "GitHub PR কনফিগার ও টেস্ট",
    en: "Configure & Test GitHub",
  },
  githubDialogTitle: {
    bn: "গিট রিপোজিটরি",
    en: "Git Repository",
  },
  githubDialogDesc: {
    bn: "রিয়েল রিকভারি PR খুলতে আপনার GitHub Owner, Repo, Branch ও Token সেট করে টেস্ট করুন।",
    en: "Configure GitHub Owner, Repo, Base Branch, and Token to open real recovery Pull Requests.",
  },
  githubOwnerLabel: {
    bn: "GitHub Owner / Org",
    en: "GitHub Owner / Org",
  },
  githubRepoLabel: {
    bn: "Repository Name",
    en: "Repository Name",
  },
  githubBranchLabel: {
    bn: "Base Branch",
    en: "Base Branch",
  },
  githubTokenLabel: {
    bn: "GitHub Personal Access Token",
    en: "GitHub Personal Access Token",
  },
  githubSavedToast: {
    bn: "GitHub কনফিগারেশন ডাটাবেজে সেভ হয়েছে",
    en: "GitHub configuration saved to database",
  },
  gitProviderLabel: {
    bn: "ভার্শন কন্ট্রোল প্রোভাইডার",
    en: "Version Control Provider",
  },
  gitBaseUrlLabel: {
    bn: "API Base URL (ঐচ্ছিক / Self-hosted)",
    en: "API Base URL (Optional / Self-hosted)",
  },
  gitSignInTab: {
    bn: "Git দিয়ে লগইন",
    en: "Sign in with Git",
  },
  gitEmailTab: {
    bn: "ইমেইল ও পাসওয়ার্ড",
    en: "Email & Password",
  },
  gitSignInBtn: {
    bn: "Git টোকেন দিয়ে প্রবেশ",
    en: "Continue with Git Token",
  },
  loginErrorTitle: {
    bn: "লগইন ব্যর্থ হয়েছে",
    en: "Sign-in failed",
  },
  loginInvalidCreds: {
    bn: "ইমেইল বা পাসওয়ার্ড সঠিক নয় (পাসওয়ার্ড: demo1234)।",
    en: "Invalid email or password (demo password: demo1234).",
  },
  loginEmailLabel: {
    bn: "ইমেইল",
    en: "Email",
  },
  loginPasswordLabel: {
    bn: "পাসওয়ার্ড",
    en: "Password",
  },
  loginSignInBtn: {
    bn: "প্রবেশ করুন",
    en: "Sign In",
  },
  loginQuickTitle: {
    bn: "দ্রুত সাইন-ইন",
    en: "Quick Sign-In",
  },
  profileEditTitle: {
    bn: "তথ্য পরিবর্তন করুন",
    en: "Edit Profile",
  },
  profileAllServices: {
    bn: "সব সার্ভিস",
    en: "All Services",
  },
  selfRollbackBtn: {
    bn: "সেলফ-রোলব্যাক (14A)",
    en: "Self-Rollback (14A)",
  },
  toastSelfRollback: {
    bn: "প্ল্যাটফর্ম সেলফ-রোলব্যাক সম্পন্ন হয়েছে",
    en: "Platform self-rollback executed",
  },
  aiUnavailableTitle: {
    bn: "এআই অনুপলব্ধ",
    en: "AI Unavailable",
  },
  aiUnavailableDesc: {
    bn: "মূল ইনপুট সংরক্ষিত আছে; অনুগ্রহ করে প্রমাণ দেখে ম্যানুয়াল অ্যাট্রিবিউশন দিন।",
    en: "Original input is preserved; inspect the evidence below and submit manual attribution.",
  },
  openLogsBtn: {
    bn: "লগ স্ট্রিমে খুলুন",
    en: "Open in Logs",
  },
  openObservabilityBtn: {
    bn: "অবজারভেবিলিটিতে খুলুন",
    en: "Open in Observability",
  },
  statTokensLabel: {
    bn: "টোকেন",
    en: "Tokens",
  },
  abstainLabel: {
    bn: "বিরত (ABSTAIN)",
    en: "Abstain",
  },
  systemActorLabel: {
    bn: "সিস্টেম",
    en: "System",
  },
  adapterLlm: {
    bn: "LLM (AI)",
    en: "LLM",
  },
  adapterRules: {
    bn: "রুলস (ডিটারমিনিস্টিক)",
    en: "Rules",
  },
  adapterFault: {
    bn: "ফল্ট (সিমুলেশন)",
    en: "Fault",
  },
  adapterFixture: {
    bn: "ফিক্সচার",
    en: "Fixture",
  },
  adapterLiveOtel: {
    bn: "লাইভ OTel",
    en: "Live OTel",
  },
  adapterLlmDesc: {
    bn: "কনফিগার করা এআই মডেল দিয়ে কারণ ও ধাপ বিশ্লেষণ করে",
    en: "Uses configured AI model for root cause & planning",
  },
  adapterRulesDesc: {
    bn: "নির্ভরযোগ্য ডিটারমিনিস্টিক নিয়মে দ্রুত বিশ্লেষণ করে",
    en: "Fast deterministic rule engine (no external API needed)",
  },
  adapterFaultDesc: {
    bn: "গার্ডরেল টেস্ট করার জন্য ফল্ট সিমুলেশন চালায়",
    en: "Simulates reasoning faults to test safety guardrails",
  },
  adapterFixtureDesc: {
    bn: "সিনারিও (A–R) ফিক্সচার ডেটা থেকে মেট্রিক্স ও লগ পড়ে",
    en: "Reads deterministic scenario (A–R) fixture telemetry",
  },
  adapterLiveOtelDesc: {
    bn: "লাইভ OpenTelemetry ও Prometheus স্ট্রিম ব্যবহার করে",
    en: "Queries live OpenTelemetry & Prometheus streams",
  },
  obsSpansLabel: {
    bn: "স্প্যান",
    en: "Spans",
  },
  obsMetricsLabel: {
    bn: "মেট্রিক্স",
    en: "Metrics",
  },
  obsLogsLabel: {
    bn: "লগস",
    en: "Logs",
  },
  guideMenuLabel: {
    bn: "গাইড",
    en: "Guide",
  },
  guideMenuTitle: {
    bn: "রোল-ভিত্তিক গাইড তালিকা",
    en: "Role-Based Guide List",
  },
  guideStartFull: {
    bn: "সম্পূর্ণ ট্যুর শুরু করুন",
    en: "Start Full Guide",
  },
  guideSkipAll: {
    bn: "সম্পূর্ণ গাইড স্কিপ করুন",
    en: "Skip Full Guide",
  },
  guidePrev: {
    bn: "পূর্ববর্তী",
    en: "Previous",
  },
  guideNext: {
    bn: "পরবর্তী",
    en: "Next",
  },
  guideFinish: {
    bn: "সম্পন্ন",
    en: "Finish",
  },
  guideStepPrefix: {
    bn: "ধাপ",
    en: "Step",
  },
  guideOfLabel: {
    bn: "এর মধ্যে",
    en: "of",
  },
  guideTourAgain: {
    bn: "আবার ট্যুর করুন",
    en: "Tour Again",
  },
  guideCompletedLabel: {
    bn: "সম্পন্ন",
    en: "Done",
  },
  guidePendingLabel: {
    bn: "বাকি",
    en: "Pending",
  },
  guideToursCountLabel: {
    bn: "টি ফিচার",
    en: "tours",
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
  workersTitle: {
    bn: "ওয়ার্কার্স ও আউটবক্স",
    en: "Workers & Outbox",
  },
  workersSubtitle: {
    bn: "ব্যাকগ্রাউন্ড ওয়ার্কার স্বাস্থ্য, হার্টবিট, আউটবক্স কিউ এবং রিয়েল-টাইম এক্সিকিউশন লগ",
    en: "Background worker health, heartbeats, outbox queue, and real-time execution logs",
  },
  workerLiveStream: {
    bn: "লাইভ স্ট্রিম",
    en: "Live Stream",
  },
  workerPauseStream: {
    bn: "বিরতি",
    en: "Pause",
  },
  workerResumeStream: {
    bn: "চালু করুন",
    en: "Resume",
  },
  workerRunPoll: {
    bn: "পোল সাইকেল চালান",
    en: "Run Poll Cycle",
  },
  workerClearView: {
    bn: "ভিউ পরিষ্কার করুন",
    en: "Clear View",
  },
  workerHealthLabel: {
    bn: "ওয়ার্কার স্বাস্থ্য",
    en: "Worker Health",
  },
  workerHealthyBadge: {
    bn: "সুস্থ",
    en: "Healthy",
  },
  workerStalledBadge: {
    bn: "স্থবির",
    en: "Stalled",
  },
  workerHeartbeatAge: {
    bn: "শেষ হার্টবিট",
    en: "Last Heartbeat",
  },
  workerQueueDepth: {
    bn: "আউটবক্স কিউ",
    en: "Outbox Queue",
  },
  workerExecutionsLabel: {
    bn: "সম্পন্ন / ব্যর্থ",
    en: "Completed / Failed",
  },
  workerThresholdsLabel: {
    bn: "পোল ও স্থবিরতা সীমা",
    en: "Poll & Stall Limits",
  },
  workerTabLogs: {
    bn: "রিয়েল-টাইম ওয়ার্কার লগস",
    en: "Real-Time Worker Logs",
  },
  workerTabOutbox: {
    bn: "আউটবক্স কিউ",
    en: "Outbox Queue",
  },
  workerEventAll: {
    bn: "সব ইভেন্ট",
    en: "All Events",
  },
  workerRetryBtn: {
    bn: "পুনরায় চেষ্টা করুন",
    en: "Retry",
  },
  workerOutboxEmptyTitle: {
    bn: "কোনো আউটবক্স এন্ট্রি নেই",
    en: "No outbox entries",
  },
  workerOutboxEmptyDesc: {
    bn: "ফিল্টারের সাথে মিলে এমন কোনো আউটবক্স জব পাওয়া যায়নি।",
    en: "No outbox jobs match the current filters.",
  },
  workerLogsEmptyTitle: {
    bn: "কোনো ওয়ার্কার লগ নেই",
    en: "No worker logs yet",
  },
  workerLogsEmptyDesc: {
    bn: "নতুন ওয়ার্কার লগ দেখতে পোল সাইকেল চালান বা ফিল্টার পরিবর্তন করুন।",
    en: "Run a poll cycle or adjust filters to inspect worker logs.",
  },
  workerColOutboxId: {
    bn: "আউটবক্স আইডি",
    en: "Outbox ID",
  },
  workerColIncident: {
    bn: "ঘটনা / অ্যাকশন",
    en: "Incident / Action",
  },
  workerColAttempts: {
    bn: "চেষ্টা",
    en: "Attempts",
  },
  workerColStatus: {
    bn: "অবস্থা",
    en: "Status",
  },
  workerColUpdated: {
    bn: "আপডেট",
    en: "Updated",
  },
  logsTitle: {
    bn: "সিস্টেম লগস",
    en: "System Logs",
  },
  logsSubtitle: {
    bn: "সার্ভিস টেলিমেট্রি, ওয়ার্কার, অডিট, এআই এজেন্ট এবং প্ল্যাটফর্ম অ্যালার্ট লগ এক জায়গায়",
    en: "Service telemetry, worker, audit, AI agent, and platform alert logs in one clean view",
  },
  logsRefreshBtn: {
    bn: "রিফ্রেশ",
    en: "Refresh",
  },
  logsTabAll: {
    bn: "সব লগ",
    en: "All Logs",
  },
  logsTabService: {
    bn: "সার্ভিস ও OTel",
    en: "Service & OTel",
  },
  logsTabWorker: {
    bn: "ওয়ার্কার",
    en: "Worker",
  },
  logsTabAudit: {
    bn: "অডিট ও ইতিহাস",
    en: "Audit & History",
  },
  logsTabAgent: {
    bn: "এআই এজেন্ট",
    en: "Agent Trajectory",
  },
  logsTabPlatform: {
    bn: "প্ল্যাটফর্ম ও অ্যালার্ট",
    en: "Platform & Alerts",
  },
  logsLevelAll: {
    bn: "সব লেভেল",
    en: "All Levels",
  },
  logsSourceAll: {
    bn: "সব উৎস",
    en: "All Sources",
  },
  logsScenarioAll: {
    bn: "সব সিনারিও",
    en: "All Scenarios",
  },
  logsColCategory: {
    bn: "ধরন",
    en: "Category",
  },
  logsColLevel: {
    bn: "লেভেল",
    en: "Level",
  },
  logsColSource: {
    bn: "উৎস",
    en: "Source",
  },
  logsColMessage: {
    bn: "বার্তা ও মেটাডাটা",
    en: "Message & Metadata",
  },
  logsViewTerminal: {
    bn: "টার্মিনাল",
    en: "Terminal",
  },
  logsViewTable: {
    bn: "টেবিল",
    en: "Table",
  },
  logsTerminalLive: {
    bn: "লাইভ স্ট্রিম",
    en: "LIVE STREAM",
  },
  logsTerminalPaused: {
    bn: "বিরতি",
    en: "PAUSED",
  },
  logsTerminalAutoScroll: {
    bn: "অটো-স্ক্রল",
    en: "Auto-scroll",
  },
  logsDetailTitle: {
    bn: "লগ বিস্তারিত",
    en: "Log Entry Details",
  },
  logsDetailDesc: {
    bn: "ট্রেস, অডিট এবং র মেটাডাটা পরিদর্শন করুন",
    en: "Inspect trace identifiers, event context, and raw payload",
  },
  logsFieldTimestamp: {
    bn: "সময়",
    en: "Timestamp",
  },
  logsFieldCategory: {
    bn: "ক্যাটাগরি",
    en: "Category",
  },
  logsFieldEventType: {
    bn: "ইভেন্ট টাইপ",
    en: "Event Type",
  },
  logsFieldSource: {
    bn: "উৎস / অভিনেতা",
    en: "Source / Actor",
  },
  logsFieldTraceId: {
    bn: "ট্রেস আইডি",
    en: "Trace ID",
  },
  logsFieldRequestId: {
    bn: "রিকোয়েস্ট আইডি",
    en: "Request ID",
  },
  logsFieldFlags: {
    bn: "রেসপন্স ফ্ল্যাগ",
    en: "Response Flags",
  },
  logsFieldReporter: {
    bn: "রিপোর্টার",
    en: "Reporter",
  },
  logsFieldRawJson: {
    bn: "র পেলোড (JSON)",
    en: "Raw Payload (JSON)",
  },
  logsEmptyTitle: {
    bn: "কোনো লগ পাওয়া যায়নি",
    en: "No matching logs",
  },
  logsEmptyDesc: {
    bn: "সার্চ বা ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।",
    en: "Try adjusting your category tab, level, or search filter.",
  },
  statConsumedLabel: {
    bn: "ব্যবহৃত",
    en: "Consumed",
  },
  statRemainingLabel: {
    bn: "অবশিষ্ট",
    en: "Remaining",
  },
  statTargetLabel: {
    bn: "লক্ষ্য",
    en: "Target",
  },
  statOpenLabel: {
    bn: "সক্রিয়",
    en: "Open",
  },
  statResolvedLabel: {
    bn: "সমাধান",
    en: "Resolved",
  },
  statValidLabel: {
    bn: "বৈধ",
    en: "Valid",
  },
  statCanaryLabel: {
    bn: "ক্যানারি",
    en: "Canary",
  },
  statRateLimitLabel: {
    bn: "রেট-লিমিট",
    en: "Rate-Limited",
  },
  statRetryLabel: {
    bn: "রিট্রাই",
    en: "Retries",
  },
  statEvidenceLabel: {
    bn: "প্রমাণ লিংক",
    en: "Evidence Links",
  },
  statRuledOutLabel: {
    bn: "বাতিল কারণ",
    en: "Ruled Out",
  },
  statRoutesLabel: {
    bn: "প্রভাবিত রুট",
    en: "Affected Routes",
  },
  statConfidenceLabel: {
    bn: "কারণ নির্ণয় আত্মবিশ্বাস",
    en: "Attribution Confidence",
  },
  statChangeWindowLabel: {
    bn: "পরিবর্তনের উৎস",
    en: "Change Source",
  },
  statGatesSummaryLabel: {
    bn: "নিরাপত্তা গেট",
    en: "Safety Gates",
  },
  statPassedLabel: {
    bn: "পাস",
    en: "Passed",
  },
  statBlockedLabel: {
    bn: "ব্লক",
    en: "Blocked",
  },
  statLadderCompletionLabel: {
    bn: "রিকভারি অগ্রগতি",
    en: "Recovery Progress",
  },
  statActionsBreakdownLabel: {
    bn: "অ্যাকশন সারসংক্ষেপ",
    en: "Action Summary",
  },
  statExecutedLabel: {
    bn: "সম্পন্ন",
    en: "Executed",
  },
  statPendingLabel: {
    bn: "অপেক্ষমাণ",
    en: "Pending",
  },
  statRefusedLabel: {
    bn: "প্রত্যাখ্যাত",
    en: "Refused",
  },
  statGuardrailPassRateLabel: {
    bn: "গার্ডরেল পাস হার",
    en: "Guardrail Pass Rate",
  },
  statTrajectoryTokensLabel: {
    bn: "ধাপ ও টোকেন",
    en: "Steps & Tokens",
  },
  statMeanLatencyLabel: {
    bn: "গড় ধাপ সময়",
    en: "Mean Step Latency",
  },
  statWarnLabel: {
    bn: "সতর্কতা",
    en: "Warn",
  },
  statQueuedLabel: {
    bn: "কিউড",
    en: "Queued",
  },
  statProcessingLabel: {
    bn: "চলমান",
    en: "Processing",
  },
  statCompletedLabel: {
    bn: "সম্পন্ন",
    en: "Completed",
  },
  statFailedLabel: {
    bn: "ব্যর্থ",
    en: "Failed",
  },
  statRevertsLabel: {
    bn: "সেলফ-হিল রিভার্ট",
    en: "Self-Heal Reverts",
  },
  statAlertsRatioLabel: {
    bn: "অ্যালার্ট অবস্থা",
    en: "Alert Status",
  },
  statAuditEventsLabel: {
    bn: "অডিট ইভেন্ট",
    en: "Audit Events",
  },
  statAlertClearRatioLabel: {
    bn: "সুস্থ অ্যালার্ট অনুপাত",
    en: "Clear Alert Ratio",
  },
  statAbstainLabel: {
    bn: "অনিশ্চিত (Abstain)",
    en: "ABSTAIN",
  },
  statSystemActorLabel: {
    bn: "সিস্টেম",
    en: "system",
  },
  revisionsTitle: {
    bn: "পরিবর্তন ইতিহাস",
    en: "Change Revisions",
  },
  revisionsCommitLabel: {
    bn: "কমিট / উৎস",
    en: "Commit / Source",
  },
  revisionsFieldDiffLabel: {
    bn: "ফিল্ড পরিবর্তন",
    en: "Field Diff",
  },
  revisionsEmptyLabel: {
    bn: "এই সিনারিওর জন্য কোনো রিভিশন পাওয়া যায়নি।",
    en: "No change revisions recorded for this scenario.",
  },
  radialServiceRingsTitle: {
    bn: "সার্ভিস স্বাস্থ্য",
    en: "Service Health",
  },
  radialServiceRingsSub: {
    bn: "রিং বা সারিতে হোভার করে সার্ভিসের বিস্তারিত দেখুন",
    en: "Hover any ring or row to inspect service reliability",
  },
  radialCenterSloLabel: {
    bn: "বর্তমান SLI",
    en: "Current SLI",
  },
  radialLiveUpdatedLabel: {
    bn: "লাইভ টেলিমেট্রি সিঙ্ক সক্রিয়",
    en: "Live telemetry sync active",
  },
  radialGaugeGridTitle: {
    bn: "সিস্টেম মিটার",
    en: "System Gauges",
  },
  radialGaugeLatestLabel: {
    bn: "সর্বশেষ",
    en: "Latest",
  },
  radialGaugeLimitLabel: {
    bn: "সীমা",
    en: "Limit",
  },
  radialGaugeAlertsLabel: {
    bn: "সতর্কতা",
    en: "Alerts",
  },
  radialClockTitle: {
    bn: "লগ বিভাজন",
    en: "Log Breakdown",
  },
  radialClockSub: {
    bn: "বৈধ, ক্যানারি, রেট-লিমিট ও রিট্রাই বিভাজন",
    en: "Valid, canary, rate-limited, and retry distribution",
  },
  radialClockTotalLabel: {
    bn: "মোট রিকোয়েস্ট",
    en: "Total Requests",
  },
  radialClockShareLabel: {
    bn: "অংশ",
    en: "Share",
  },
  radialClockPaceLabel: {
    bn: "ইউজার-ভিজিবল এরর",
    en: "User-Visible Errors",
  },
  apiDocsNav: {
    bn: "API ডকুমেন্টেশন",
    en: "API Docs",
  },
  apiDocsTitle: {
    bn: "পাবলিক API ডকুমেন্টেশন",
    en: "Public API Documentation",
  },
  apiDocsSubtitle: {
    bn: "OpenAPI 3.1.0 স্পেসিফিকেশন ও লাইভ এন্ডপয়েন্ট টেস্টার",
    en: "OpenAPI 3.1.0 specification and interactive endpoint reference",
  },
  apiDocsPublicBadge: {
    bn: "পাবলিক • OpenAPI 3.1",
    en: "Public • OpenAPI 3.1",
  },
  apiDocsDownloadSpec: {
    bn: "OpenAPI JSON",
    en: "OpenAPI JSON",
  },
  apiDocsBackHome: {
    bn: "ড্যাশবোর্ডে ফিরুন",
    en: "Back to App",
  },
  apiDocsAllTags: {
    bn: "সব এন্ডপয়েন্ট",
    en: "All Endpoints",
  },
  apiDocsTryBtn: {
    bn: "লাইভ টেস্ট",
    en: "Try Live",
  },
  apiDocsTestingBtn: {
    bn: "চলছে...",
    en: "Running...",
  },
  apiDocsParamsLabel: {
    bn: "প্যারামিটার",
    en: "Parameters",
  },
  apiDocsResponsesLabel: {
    bn: "রেসপন্স",
    en: "Responses",
  },
  apiDocsLiveResponseLabel: {
    bn: "লাইভ রেসপন্স",
    en: "Live Response",
  },
  apiDocsEmptyTitle: {
    bn: "কোনো এন্ডপয়েন্ট পাওয়া যায়নি",
    en: "No matching endpoints",
  },
  apiDocsEmptyDesc: {
    bn: "সার্চ বা ক্যাটাগরি ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।",
    en: "Adjust your search query or tag filter.",
  },
  emulateIncidentButton: {
    bn: "কাস্টম ঘটনা ইমুলেট করুন",
    en: "Emulate Incident",
  },
  emulateDialogTitle: {
    bn: "কাস্টম প্রোডাকশন ঘটনা ইমুলেশন",
    en: "Custom Production Incident Emulation",
  },
  emulateServiceLabel: {
    bn: "টার্গেট সার্ভিস",
    en: "Target Service",
  },
  emulateErrorRateLabel: {
    bn: "এরর রেট (%)",
    en: "Error Rate (%)",
  },
  emulateLatencyLabel: {
    bn: "পি-৯৯ ল্যাটেন্সি (ms)",
    en: "P99 Latency (ms)",
  },
  emulateChangeObjectLabel: {
    bn: "পরিবর্তন অবজেক্ট",
    en: "Change Object",
  },
  emulateChangeFieldLabel: {
    bn: "পরিবর্তন ফিল্ড",
    en: "Change Field",
  },
  emulateSummaryLabel: {
    bn: "ঘটনার বিবরণ (ঐচ্ছিক)",
    en: "Summary (Optional)",
  },
  emulateSubmitButton: {
    bn: "ইমুলেট ও বিশ্লেষণ শুরু করুন",
    en: "Run Emulation",
  },
  emulateRunningButton: {
    bn: "ইমুলেট হচ্ছে...",
    en: "Emulating...",
  },
  toastEmulated: {
    bn: "কাস্টম ঘটনা তৈরি ও বিশ্লেষণ সম্পন্ন হয়েছে।",
    en: "Custom incident emulated and analyzed.",
  },
  strictLiveEmptyBadge: {
    bn: "লাইভ মোড · ০ সক্রিয় ঘটনা",
    en: "Strict Live Mode · 0 Active Incidents",
  },
  agentRunningLabel: {
    bn: "এজেন্ট চলছে...",
    en: "Running Agent...",
  },
  toastNetworkError: {
    bn: "নেটওয়ার্ক বা টাইমআউট ত্রুটি হয়েছে। আবার চেষ্টা করুন।",
    en: "Request timed out or failed due to network error.",
  },
  llmConfigureBtn: {
    bn: "কনফিগার করুন",
    en: "Configure",
  },
  llmConfiguredBtn: {
    bn: "কনফিগার্ড",
    en: "Configured",
  },
  clearKillSwitchBtn: {
    bn: "এজেন্ট পুনরায় চালু করুন",
    en: "Resume Agent",
  },
  toastKillSwitchCleared: {
    bn: "কিল সুইচ বন্ধ করা হয়েছে — এজেন্ট সক্রিয় হয়েছে।",
    en: "Kill switch cleared — agent resumed.",
  },
  agentKillSwitchActiveBadge: {
    bn: "কিল সুইচ",
    en: "Kill Switch",
  },
  agentTakeoverActiveBadge: {
    bn: "মানব নিয়ন্ত্রণ সক্রিয়",
    en: "Takeover Active",
  },
  agentSelectIncidentLabel: {
    bn: "ইনসিডেন্স ও সার্ভিস নির্বাচন",
    en: "Select Incident & Service",
  },
  agentAdapterStatusLabel: {
    bn: "অ্যাডাপ্টার স্ট্যাটাস",
    en: "Adapter Status",
  },
  runBtnShort: {
    bn: "রান",
    en: "Run",
  },
  pauseStopBtn: {
    bn: "কিল",
    en: "Kill",
  },
  takenOverBtn: {
    bn: "নিয়ন্ত্রণে",
    en: "In Control",
  },
  trajectoryFilterAll: {
    bn: "সব",
    en: "All",
  },
  trajectorySearchPlaceholder: {
    bn: "টুল বা সারাংশ খুঁজুন...",
    en: "Filter tool or summary...",
  },
  trajectoryLoadingMore: {
    bn: "আরও ধাপ লোড হচ্ছে...",
    en: "Loading steps...",
  },
  toolColLabel: {
    bn: "টুল",
    en: "Tool",
  },
  summaryColLabel: {
    bn: "বিবরণ",
    en: "Summary",
  },
  servicesCountLabel: {
    bn: "সার্ভিস",
    en: "services",
  },
  workerLiveShort: {
    bn: "লাইভ",
    en: "Live",
  },
  workerClearShort: {
    bn: "মুছুন",
    en: "Clear",
  },
  workerPollShort: {
    bn: "পোল",
    en: "Poll",
  },
  systemHealthTitle: {
    bn: "সিস্টেম ও নেটওয়ার্ক স্ট্যাটাস",
    en: "System & Network Status",
  },
  networkLatencyLabel: {
    bn: "নেটওয়ার্ক ল্যাটেন্সি",
    en: "Network Latency",
  },
  rustEngineLabel: {
    bn: "রাস্ট ইঞ্জিন (FFI)",
    en: "Rust Engine (FFI)",
  },
  instanceIdLabel: {
    bn: "ইনস্ট্যান্স আইডি",
    en: "Instance ID",
  },
  pingTestBtn: {
    bn: "স্পিড টেস্ট",
    en: "Run Speed Check",
  },
  speedFastLabel: {
    bn: "দ্রুত",
    en: "Fast",
  },
  speedModerateLabel: {
    bn: "স্বাভাবিক",
    en: "Normal",
  },
  speedSlowLabel: {
    bn: "ধীর",
    en: "Slow",
  },
  liveLatencyTrendLabel: {
    bn: "লাইভ ল্যাটেন্সি প্রবণতা (বাম থেকে ডান)",
    en: "Live Latency Trend (L → R)",
  },
  memoryUsageLabel: {
    bn: "মেমরি ও আপটাইম",
    en: "Memory & Uptime",
  },
  executionModeLabel: {
    bn: "এক্সিকিউশন ও পোলিং",
    en: "Execution & Poll",
  },
  databaseStatusLabel: {
    bn: "ডাটাবেস",
    en: "Database",
  },
  dbConnectedLabel: {
    bn: "সংযুক্ত",
    en: "Connected",
  },
  dbDisconnectedLabel: {
    bn: "বিচ্ছিন্ন",
    en: "Disconnected",
  },
  dailyTrendTitle: {
    bn: "দৈনিক প্রবণতা",
    en: "Daily Trends",
  },
  dailySliLineLabel: {
    bn: "এজ SLI (%)",
    en: "Edge SLI (%)",
  },
  dailyBudgetLineLabel: {
    bn: "বাজেট বাকি (%)",
    en: "Budget Left (%)",
  },
  dailyBurnLineLabel: {
    bn: "বার্ন রেট (×)",
    en: "Burn Rate (×)",
  },
  pirAbstentionLabel: {
    bn: "সঠিক বিরতি হার",
    en: "Abstention Accuracy",
  },
  pirEvidenceValidityLabel: {
    bn: "প্রমাণ পথের বৈধতা",
    en: "Evidence Validity",
  },
  pirBudgetConsumedLabel: {
    bn: "ব্যবহৃত বাজেট",
    en: "Budget Consumed",
  },
  pirTimelineTitle: {
    bn: "ঘটনার টাইমলাইন",
    en: "Incident Timeline",
  },
  pirPredictedLabel: {
    bn: "এআই অনুমান",
    en: "AI Prediction",
  },
  pirEmptyTitle: {
    bn: "কোনো সক্রিয় ঘটনা নেই",
    en: "No Active Incident for PIR",
  },
  pirEmptyDesc: {
    bn: "পোস্ট-ইনসিডেন্ট রিভিউ তৈরি করতে প্রথমে একটি ঘটনা অনুকরণ বা ট্রিগার করুন।",
    en: "Emulate or trigger an incident first to generate a Post-Incident Review.",
  },
  pirCorrectionsEmptyDesc: {
    bn: "এখনো কোনো অপারেটর সংশোধন রেকর্ড করা হয়নি।",
    en: "No operator corrections have been recorded yet.",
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
  {
    short: LocalizedText
    plain: LocalizedText
    features: Array<{ label: LocalizedText; enabled: boolean }>
  }
> = {
  L0: {
    short: { bn: "L0: শুধু দেখবে", en: "L0: Watch Only" },
    plain: {
      bn: "এআই কোনো পরিবর্তন করবে না।",
      en: "AI only watches and takes no action.",
    },
    features: [
      { label: { bn: "টেলিমেট্রি ও SLO পর্যবেক্ষণ", en: "Telemetry & SLO monitoring" }, enabled: true },
      { label: { bn: "মূল কারণ বিশ্লেষণ ও প্ল্যান প্রস্তাব", en: "Root cause & plan proposal" }, enabled: false },
      { label: { bn: "অনুমোদিত রিকভারি এক্সিকিউশন", en: "Execute approved fixes" }, enabled: false },
      { label: { bn: "নিরাপদ ফিক্স অটো-রান", en: "Auto-execute safe fixes" }, enabled: false },
    ],
  },
  L1: {
    short: { bn: "L1: পরামর্শ দেবে", en: "L1: Suggest" },
    plain: {
      bn: "এআই শুধু সমাধানের পরামর্শ দেবে।",
      en: "AI suggests a fix; human runs it.",
    },
    features: [
      { label: { bn: "টেলিমেট্রি ও SLO পর্যবেক্ষণ", en: "Telemetry & SLO monitoring" }, enabled: true },
      { label: { bn: "মূল কারণ বিশ্লেষণ ও প্ল্যান প্রস্তাব", en: "Root cause & plan proposal" }, enabled: true },
      { label: { bn: "অনুমোদিত রিকভারি এক্সিকিউশন", en: "Execute approved fixes" }, enabled: false },
      { label: { bn: "নিরাপদ ফিক্স অটো-রান", en: "Auto-execute safe fixes" }, enabled: false },
    ],
  },
  L2: {
    short: { bn: "L2: অনুমতি নেবে", en: "L2: Ask First" },
    plain: {
      bn: "মানুষের অনুমোদন পেলে কাজ করবে।",
      en: "Waits for your approval before acting.",
    },
    features: [
      { label: { bn: "টেলিমেট্রি ও SLO পর্যবেক্ষণ", en: "Telemetry & SLO monitoring" }, enabled: true },
      { label: { bn: "মূল কারণ বিশ্লেষণ ও প্ল্যান প্রস্তাব", en: "Root cause & plan proposal" }, enabled: true },
      { label: { bn: "অনুমোদিত রিকভারি এক্সিকিউশন", en: "Execute approved fixes" }, enabled: true },
      { label: { bn: "নিরাপদ ফিক্স অটো-রান", en: "Auto-execute safe fixes" }, enabled: false },
    ],
  },
  L3: {
    short: { bn: "L3: নিরাপদ হলে করবে", en: "L3: Auto-Safe" },
    plain: {
      bn: "শুধু নিরাপদ কাজ নিজে করবে।",
      en: "Runs safe fixes automatically.",
    },
    features: [
      { label: { bn: "টেলিমেট্রি ও SLO পর্যবেক্ষণ", en: "Telemetry & SLO monitoring" }, enabled: true },
      { label: { bn: "মূল কারণ বিশ্লেষণ ও প্ল্যান প্রস্তাব", en: "Root cause & plan proposal" }, enabled: true },
      { label: { bn: "অনুমোদিত রিকভারি এক্সিকিউশন", en: "Execute approved fixes" }, enabled: true },
      { label: { bn: "নিরাপদ ফিক্স অটো-রান", en: "Auto-execute safe fixes" }, enabled: true },
    ],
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

export interface RoleGuideStep {
  id: string
  nav: NavSection
  target: string
  title: LocalizedText
  description: LocalizedText
}

export const ROLE_GUIDE_STEPS: Record<RoleId, RoleGuideStep[]> = {
  sre: [
    {
      id: "sre-replay",
      nav: "overview",
      target: "scenario-replay",
      title: { bn: "১. টেস্ট সিনারিও চালু করুন", en: "1. Load a Test Incident" },
      description: {
        bn: "ড্রপডাউন থেকে যেকোনো একটি সমস্যা (A–R) বেছে Replay চাপুন — পুরো ড্যাশবোর্ডে সেই ঘটনার ডেটা লোড হবে।",
        en: "Pick any incident scenario (A–R) and click Replay to load its live metrics across the app.",
      },
    },
    {
      id: "sre-kpi",
      nav: "overview",
      target: "kpi-grid",
      title: { bn: "২. সিস্টেম হেলথ কার্ড দেখুন", en: "2. Check System Health" },
      description: {
        bn: "গ্রাহকরা কতটা সফলভাবে সেবা পাচ্ছেন, কত বাজেট বাকি আছে এবং কয়টি সমস্যা খোলা আছে তা এখানে দেখুন।",
        en: "See user success rate, remaining error budget, burn speed, and open incidents at a glance.",
      },
    },
    {
      id: "sre-inc-grid",
      nav: "overview",
      target: "incident-grid",
      title: { bn: "৩. সব ইনসিডেন্ট তালিকা", en: "3. Browse All Incidents" },
      description: {
        bn: "যেকোনো ইনসিডেন্ট খুঁজে তার বিস্তারিত দেখতে Inspect বা Open Case বাটনে ক্লিক করুন।",
        en: "Search incidents and click Inspect or Open Case to investigate any issue.",
      },
    },
    {
      id: "sre-slo-cfg",
      nav: "sli",
      target: "slo-config",
      title: { bn: "৪. প্রকৃত ত্রুটি ও টার্গেট", en: "4. True Errors & Target" },
      description: {
        bn: "টেস্ট ট্রাফিক বা রিট্রাই বাদ দিয়ে আসল ইউজার ত্রুটি কতটুকু হচ্ছে তা এখান থেকে দেখুন।",
        en: "View true user-facing error rates after filtering out test traffic, rate limits, and retries.",
      },
    },
    {
      id: "sre-exclusions",
      nav: "sli",
      target: "exclusions-breakdown",
      title: { bn: "৫. বাদ দেওয়া ট্রাফিক হিসাব", en: "5. Filtered Traffic Breakdown" },
      description: {
        bn: "কোন নিয়মে কতটি অনুরোধ হিসাব থেকে বাদ পড়েছে তা এই টেবিলে দেখুন।",
        en: "Check how many non-user requests were filtered out by each exclusion rule.",
      },
    },
    {
      id: "sre-attr-cause",
      nav: "attribution",
      target: "attribution-cause",
      title: { bn: "৬. সমস্যার আসল কারণ", en: "6. Exact Root Cause" },
      description: {
        bn: "ঠিক কোন সেটিং পরিবর্তনের কারণে সমস্যা হয়েছে তা দেখুন; AI ভুল করলে Edit Cause দিয়ে ঠিক করুন।",
        en: "See which config change broke the service, or click Edit Cause if AI guessed wrong.",
      },
    },
    {
      id: "sre-attr-evidence",
      nav: "attribution",
      target: "attribution-evidence",
      title: { bn: "৭. প্রমাণ (মেট্রিক, লগ ও ট্রেস)", en: "7. Verify Proof & Evidence" },
      description: {
        bn: "বাম দিকে কনফিগ পরিবর্তন এবং ডান দিকে মেট্রিক, লগ ও ট্রেস ট্যাব মিলিয়ে কারণ যাচাই করুন।",
        en: "Compare the config diff on the left with Metrics, Logs, and Traces on the right.",
      },
    },
    {
      id: "sre-rec-ladder",
      nav: "recovery",
      target: "recovery-ladder",
      title: { bn: "৮. সমাধান চালান ও যাচাই করুন", en: "8. Run & Verify Recovery" },
      description: {
        bn: "অনুমোদিত সমাধানের ধাপগুলো Run Fix দিয়ে চালান, এরপর Verify Fix ও Close Case দিয়ে সমস্যা বন্ধ করুন।",
        en: "Execute approved fix steps with Run Fix, then click Verify Fix and Close Case.",
      },
    },
    {
      id: "sre-rec-gates",
      nav: "recovery",
      target: "recovery-gates",
      title: { bn: "৯. ৮টি নিরাপত্তা পরীক্ষা", en: "9. 8 Safety Checks" },
      description: {
        bn: "কোনো ফিক্স চালানোর আগে সিস্টেম যে ৮টি নিরাপত্তা গেট যাচাই করে, তার ফলাফল এখানে দেখা যায়।",
        en: "See which of the 8 safety checks passed or blocked an action before execution.",
      },
    },
    {
      id: "sre-agent-ks",
      nav: "agent",
      target: "agent-killswitch",
      title: { bn: "১০. AI চালানো ও কিল সুইচ", en: "10. Run AI & Kill Switch" },
      description: {
        bn: "Run Agent দিয়ে AI-কে তদন্ত করতে দিন, অথবা জরুরি অবস্থায় Kill Switch চেপে সব অটোমেশন বন্ধ করুন।",
        en: "Click Run Agent to investigate, Take Over for manual control, or Kill Switch to halt AI.",
      },
    },
    {
      id: "sre-agent-auto",
      nav: "agent",
      target: "agent-autonomy",
      title: { bn: "১১. AI কাজের সীমা (L0–L3)", en: "11. Control Level (L0–L3)" },
      description: {
        bn: "L0 থেকে L3 যেকোনো লেভেল বেছে নিলেই নিচে সবুজ/ম্লান চিহ্নে দেখতে পাবেন AI কী করতে পারবে।",
        en: "Select L0–L3 to control how much freedom AI has; green checks show enabled capabilities.",
      },
    },
    {
      id: "sre-agent-traj",
      nav: "agent",
      target: "agent-trajectory",
      title: { bn: "১২. AI কাজের ধাপসমূহ", en: "12. AI Step-by-Step Log" },
      description: {
        bn: "AI কোন কোন ধাপে কী টুল চালিয়েছে এবং গার্ডরেল পাস করেছে কি না তা এখানে দেখুন।",
        en: "Review every step AI took, the tools it called, and each safety verdict.",
      },
    },
    {
      id: "sre-alerts",
      nav: "alerts",
      target: "alerts-history",
      title: { bn: "১৩. অ্যালার্ট ও নিয়ম", en: "13. Alert Rules Status" },
      description: {
        bn: "কোন কোন অ্যালার্ট এখন চালু (Firing) বা স্বাভাবিক (Clear) আছে তা ট্যাব দিয়ে ফিল্টার করে দেখুন।",
        en: "Filter active (Firing) and healthy (Clear) alert rules in one clean table.",
      },
    },
    {
      id: "sre-history",
      nav: "alerts",
      target: "audit-timeline",
      title: { bn: "১৪. কাজের ইতিহাস (UTC+6)", en: "14. Action History (UTC+6)" },
      description: {
        bn: "মানুষ, ওয়ার্কার বা AI কে কখন কী করেছে তা সার্চ ও ফিল্টার করে দেখুন।",
        en: "Filter and inspect every human, worker, and AI action recorded in UTC+6 time.",
      },
    },
    {
      id: "sre-obs",
      nav: "observability",
      target: "obs-platform-health",
      title: { bn: "১৫. সিস্টেম স্বাস্থ্য ও মিটার", en: "15. Platform Health & Gauges" },
      description: {
        bn: "সিস্টেমের সার্বিক স্বাস্থ্য, রেসপন্স সময় ও প্রতিটি সার্ভিসের লাইভ অবস্থা এখানে দেখুন।",
        en: "Monitor overall platform health, latency, and per-service metrics.",
      },
    },
    {
      id: "sre-workers",
      nav: "workers",
      target: "workers-status",
      title: { bn: "১৬. ব্যাকগ্রাউন্ড ওয়ার্কার", en: "16. Workers & Queue" },
      description: {
        bn: "ব্যাকগ্রাউন্ড ওয়ার্কার সচল আছে কি না দেখুন এবং দরকার হলে Run Poll Cycle চাপুন।",
        en: "Check background worker health, queued jobs, and trigger a poll cycle if needed.",
      },
    },
    {
      id: "sre-logs",
      nav: "logs",
      target: "logs-stream",
      title: { bn: "১৭. সিস্টেম লগস", en: "17. System Logs Explorer" },
      description: {
        bn: "ক্যাটাগরি ট্যাব বা সার্চ দিয়ে সার্ভিস ও ওয়ার্কারের বিস্তারিত লগ খুঁজে দেখুন।",
        en: "Filter logs by category or keyword and click Inspect to view full trace details.",
      },
    },
    {
      id: "sre-pir",
      nav: "pir",
      target: "pir-summary",
      title: { bn: "১৮. PIR রিপোর্ট তৈরি", en: "18. Generate PIR Report" },
      description: {
        bn: "Generate PIR চাপলে ঘটনার মূল কারণ ও করণীয়সহ রিপোর্ট তৈরি হবে, যা Download MD দিয়ে নামাতে পারবেন।",
        en: "Click Generate PIR to create a post-incident report and download it as Markdown.",
      },
    },
    {
      id: "sre-profile",
      nav: "profile",
      target: "profile-card",
      title: { bn: "১৯. আপনার প্রোফাইল ও ক্ষমতা", en: "19. Your Role & Permissions" },
      description: {
        bn: "আপনার বর্তমান রোল কী কী কাজ করার অনুমতি পায় এবং প্রোফাইল তথ্য এখান থেকে দেখুন।",
        en: "View your active role permissions, assigned services, and update profile details.",
      },
    },
  ],
  platform: [
    {
      id: "plat-replay",
      nav: "overview",
      target: "scenario-replay",
      title: { bn: "১. টেস্ট সিনারিও চালু করুন", en: "1. Load a Test Incident" },
      description: {
        bn: "যেকোনো একটি সিনারিও (যেমন A, C, E) বেছে Replay চাপুন — সিস্টেমের সব কার্ডে ডেটা লোড হবে।",
        en: "Pick a scenario (e.g. A, C, E) and click Replay to load live test telemetry.",
      },
    },
    {
      id: "plat-kpi",
      nav: "overview",
      target: "kpi-grid",
      title: { bn: "২. সার্ভিস হেলথ দেখুন", en: "2. Check Service Health" },
      description: {
        bn: "সেবার সফলতার হার, বাকি বাজেট এবং অ্যাক্টিভ ইনসিডেন্টের সংখ্যা এখানে দেখুন।",
        en: "Monitor success rate, remaining error budget, and active incidents.",
      },
    },
    {
      id: "plat-attr-cause",
      nav: "attribution",
      target: "attribution-cause",
      title: { bn: "৩. সমস্যার আসল কারণ", en: "3. Exact Root Cause" },
      description: {
        bn: "ঠিক কোন কনফিগ পরিবর্তনের কারণে ত্রুটি হয়েছে তা টেবিল থেকে এক নজরে দেখুন।",
        en: "See the exact config object, field, and before/after values that triggered the issue.",
      },
    },
    {
      id: "plat-attr-ev",
      nav: "attribution",
      target: "attribution-evidence",
      title: { bn: "৪. প্রমাণ ও কনফিগ ডিফ", en: "4. Diff & Evidence" },
      description: {
        bn: "কনফিগ ডিফের সাথে মেট্রিক, লগ ও ট্রেস ট্যাব মিলিয়ে কারণ নিশ্চিত করুন।",
        en: "Verify the config diff against Metric, Log, and Trace evidence tabs.",
      },
    },
    {
      id: "plat-rec-ladder",
      nav: "recovery",
      target: "recovery-ladder",
      title: { bn: "৫. সমাধান অনুমোদন ও Git PR", en: "5. Approve & Remediate" },
      description: {
        bn: "প্ল্যাটফর্ম ইঞ্জিনিয়ার হিসেবে নিরাপদ সমাধান অনুমোদন (Approve) বা Git রিপোজিটরি কনফিগার করুন।",
        en: "Approve safe recovery steps, edit plan targets, or configure your Git repository.",
      },
    },
    {
      id: "plat-rec-gates",
      nav: "recovery",
      target: "recovery-gates",
      title: { bn: "৬. নিরাপত্তা ও GitOps গেট", en: "6. Safety & GitOps Checks" },
      description: {
        bn: "কোনো ফিক্স সিস্টেমের সাথে কনফ্লিক্ট করবে কি না তা ৮টি সেফটি চেক থেকে দেখুন।",
        en: "Check all 8 safety gates to make sure fixes will not conflict with GitOps sync.",
      },
    },
    {
      id: "plat-slo-cfg",
      nav: "sli",
      target: "slo-config",
      title: { bn: "৭. SLO ও এক্সক্লুশন নিয়ম", en: "7. Adjust SLO & Exclusions" },
      description: {
        bn: "টার্গেট (৯৯.৯% → ৯৯.৫%) এবং এক্সক্লুশন টগল বদলে লাইভ বার্ন রেট পরীক্ষা করুন।",
        en: "Adjust SLO targets and exclusion toggles to see burn rate recompute live.",
      },
    },
    {
      id: "plat-agent-adp",
      nav: "agent",
      target: "agent-adapters",
      title: { bn: "৮. রানটাইম অ্যাডাপ্টার", en: "8. Runtime Adapters" },
      description: {
        bn: "এখান থেকে AI মডেল (Rules/LLM) এবং ডেটা সোর্স (Fixture/Live OTel) পরিবর্তন করুন।",
        en: "Switch Reasoning (Rules/LLM) and Telemetry (Fixture/Live OTel) adapters live.",
      },
    },
    {
      id: "plat-agent-traj",
      nav: "agent",
      target: "agent-trajectory",
      title: { bn: "৯. AI কাজের লগ", en: "9. AI Step-by-Step Log" },
      description: {
        bn: "AI কোন ধাপে কী টুল ব্যবহার করেছে তা এখান থেকে অডিট করুন।",
        en: "Audit every tool call and guardrail decision made by the AI agent.",
      },
    },
    {
      id: "plat-profile",
      nav: "profile",
      target: "profile-card",
      title: { bn: "১০. রোল ও অনুমতি", en: "10. Role & Permissions" },
      description: {
        bn: "প্ল্যাটফর্ম ইঞ্জিনিয়ারের সব অনুমতি ও প্রোফাইল তথ্য এখানে দেখুন।",
        en: "Review your Platform Engineer permissions and profile details.",
      },
    },
  ],
  owner: [
    {
      id: "owner-kpi",
      nav: "overview",
      target: "kpi-grid",
      title: { bn: "১. সার্ভিস হেলথ দেখুন", en: "1. Service Impact KPIs" },
      description: {
        bn: "আপনার সার্ভিসে গ্রাহকদের ত্রুটির হার ও বাকি এরর বাজেট এক নজরে দেখুন।",
        en: "Check user-facing error rates and remaining budget for your service.",
      },
    },
    {
      id: "owner-inc-grid",
      nav: "overview",
      target: "incident-grid",
      title: { bn: "২. সার্ভিস ইনসিডেন্ট তালিকা", en: "2. Service Incidents" },
      description: {
        bn: "আপনার টিমের সার্ভিসে চলা সক্রিয় ও পুরনো সমস্যাগুলো এখান থেকে দেখুন।",
        en: "Track active and historical incidents affecting your owned services.",
      },
    },
    {
      id: "owner-attr-cause",
      nav: "attribution",
      target: "attribution-cause",
      title: { bn: "৩. কারণ যাচাই ও সংশোধন", en: "3. Check or Edit Cause" },
      description: {
        bn: "আপনার সার্ভিসকে দায়ী করা হলে টেবিল দেখে নিশ্চিত হোন, বা ভুল হলে Edit Cause দিয়ে ঠিক করুন।",
        en: "Review the root cause table or click Edit Cause if AI attributed the wrong target.",
      },
    },
    {
      id: "owner-attr-ev",
      nav: "attribution",
      target: "attribution-evidence",
      title: { bn: "৪. প্রমাণ মিলিয়ে দেখুন", en: "4. Verify Evidence" },
      description: {
        bn: "কনফিগ ডিফ, লগ ও ট্রেস দেখে নিশ্চিত হোন আপনার সার্ভিসই মূল কারণ কি না।",
        en: "Inspect diffs, logs, and traces before confirming service ownership.",
      },
    },
    {
      id: "owner-rec-ladder",
      nav: "recovery",
      target: "recovery-ladder",
      title: { bn: "৫. সমাধান অনুমোদন করুন", en: "5. Approve Recovery" },
      description: {
        bn: "সার্ভিস মালিক হিসেবে নিরাপদ রিকভারি ধাপগুলো অনুমোদন (Approve) করুন।",
        en: "Approve safe recovery steps as the Service Owner.",
      },
    },
    {
      id: "owner-rec-gates",
      nav: "recovery",
      target: "recovery-gates",
      title: { bn: "৬. নিরাপত্তা যাচাই", en: "6. Safety Check Status" },
      description: {
        bn: "প্রস্তাবিত সমাধানটি সব নিরাপত্তা গেট পাস করেছে কি না দেখুন।",
        en: "Verify which safety checks passed or blocked the proposed fix.",
      },
    },
    {
      id: "owner-alerts",
      nav: "alerts",
      target: "alerts-history",
      title: { bn: "৭. অ্যালার্ট অবস্থা", en: "7. Alert Rules Status" },
      description: {
        bn: "সক্রিয় অ্যালার্ট ও সেগুলোর বর্তমান অবস্থা টেবিল থেকে দেখুন।",
        en: "Track firing and cleared platform alerts in the unified table.",
      },
    },
    {
      id: "owner-profile",
      nav: "profile",
      target: "profile-card",
      title: { bn: "৮. দায়িত্বপ্রাপ্ত সার্ভিস", en: "8. Owned Services" },
      description: {
        bn: "আপনার টিমের অধীনে থাকা সার্ভিস ও অনুমোদন ক্ষমতা এখানে দেখুন।",
        en: "View your team's owned services and approval permissions.",
      },
    },
  ],
  manager: [
    {
      id: "mgr-kpi",
      nav: "overview",
      target: "kpi-grid",
      title: { bn: "১. ৩০ দিনের এরর বাজেট", en: "1. 30-Day Error Budget" },
      description: {
        bn: "সার্ভিসের কত শতাংশ বাজেট বাকি আছে এবং কত দ্রুত খরচ হচ্ছে তা এখানে দেখুন।",
        en: "Monitor remaining 30-day error budget and burn speed at a glance.",
      },
    },
    {
      id: "mgr-budgets",
      nav: "overview",
      target: "manager-budgets",
      title: { bn: "২. সব সার্ভিসের বাজেট টেবিল", en: "2. Service Budgets Table" },
      description: {
        bn: "প্রতিটি সার্ভিসের নির্ভরযোগ্যতা ও বাজেট খরচের তুলনা এই টেবিলে দেখুন।",
        en: "Compare reliability and budget consumption across every service.",
      },
    },
    {
      id: "mgr-exclusions",
      nav: "sli",
      target: "exclusions-breakdown",
      title: { bn: "৩. প্রকৃত বনাম নয়েজ এরর", en: "3. True vs. Noise Errors" },
      description: {
        bn: "টেস্ট ট্রাফিক বাদ দেওয়ার পর আসল ইউজার অভিজ্ঞতা কেমন তা এখান থেকে দেখুন।",
        en: "See true user reliability after filtering out test and rate-limited traffic.",
      },
    },
    {
      id: "mgr-alerts",
      nav: "alerts",
      target: "alerts-history",
      title: { bn: "৪. প্ল্যাটফর্ম অ্যালার্ট", en: "4. Platform Alerts" },
      description: {
        bn: "সিস্টেমের কোন অ্যালার্টগুলো সক্রিয় বা স্বাভাবিক আছে তা দেখুন।",
        en: "Monitor active and cleared platform alert rules.",
      },
    },
    {
      id: "mgr-history",
      nav: "alerts",
      target: "audit-timeline",
      title: { bn: "৫. অডিট ও সিদ্ধান্তের ইতিহাস", en: "5. Audit History (UTC+6)" },
      description: {
        bn: "মানুষ ও সিস্টেম কখন কী সিদ্ধান্ত নিয়েছে তার সম্পূর্ণ রেকর্ড দেখুন।",
        en: "Audit the full UTC+6 timeline of system proposals and human approvals.",
      },
    },
    {
      id: "mgr-profile",
      nav: "profile",
      target: "profile-card",
      title: { bn: "৬. ম্যানেজার অ্যাক্সেস", en: "6. Manager Read-Only Scope" },
      description: {
        bn: "ম্যানেজার রোলের রিড-অনলি পর্যবেক্ষণ ও রিপোর্ট দেখার অনুমতি এখানে দেখুন।",
        en: "Review Engineering Manager read-only oversight permissions.",
      },
    },
  ],
}
