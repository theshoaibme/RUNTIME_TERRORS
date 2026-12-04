import type { AutonomyLevel, IncidentStatus, LocalizedText, RoleId } from "@/types/ops"

export const UI_TEXT = {
  appTitle: {
    bn: "CHA-BAGAN OPS AI",
    en: "CHA-BAGAN OPS AI",
  },
  appSubtitle: {
    bn: "কলাপাতা পে — স্মার্ট সার্ভিস মনিটর",
    en: "Kolapata Pay — Smart Incident Platform",
  },
  navGroupMain: {
    bn: "প্রধান মেনু",
    en: "Main Menu",
  },
  navOverview: {
    bn: "এক নজরে (সহজ সারসংক্ষেপ)",
    en: "Overview (Simple Summary)",
  },
  navSli: {
    bn: "আসল ত্রুটি ও বাজেট",
    en: "True Errors & Budget",
  },
  navAttribution: {
    bn: "কারণ ও প্রমাণ",
    en: "Cause & Evidence",
  },
  navRecovery: {
    bn: "সমাধান ও নিরাপত্তা",
    en: "Recovery & Safety",
  },
  navAgent: {
    bn: "এআই এজেন্ট ও নিয়ন্ত্রণ",
    en: "AI Agent & Control",
  },
  navAlerts: {
    bn: "লাইভ সতর্কতা ও ইতিহাস",
    en: "Live Alerts & History",
  },
  roleLabel: {
    bn: "আপনার ভূমিকা",
    en: "Your Role",
  },
  scenarioLabel: {
    bn: "ঘটনা নির্বাচন করুন",
    en: "Select Scenario",
  },
  degradedMode: {
    bn: "সীমিত মোড (শুধু দেখা যাবে)",
    en: "Degraded Mode (Read-Only)",
  },
  degradedBannerTitle: {
    bn: "সিস্টেম এখন সীমিত মোডে আছে",
    en: "System is in Read-Only Degraded Mode",
  },
  degradedBannerDesc: {
    bn: "টেলিমেট্রি বা এআই সংযোগ পাওয়া যাচ্ছে না। নতুন কোনো পরিবর্তন করা যাবে না, তবে আগের সব তথ্য দেখা যাবে।",
    en: "Telemetry or AI source is unreachable. Automatic actions are paused, but all existing records remain readable.",
  },
  killSwitch: {
    bn: "জরুরি থামান (Kill Switch)",
    en: "Emergency Kill Switch",
  },
  killSwitchTitle: {
    bn: "সব স্বয়ংক্রিয় কাজ এখনই থামাবেন?",
    en: "Stop all AI actions immediately?",
  },
  killSwitchDesc: {
    bn: "এটি করলে এআই এজেন্ট সাথে সাথে L0 (শুধু দেখবে) মোডে নেমে যাবে এবং চলমান সব কাজ বন্ধ হবে।",
    en: "This drops the AI agent to L0 (Observe only) within one step and halts any running automation.",
  },
  confirmStop: {
    bn: "হ্যাঁ, এখনই থামান",
    en: "Yes, Stop Now",
  },
  cancel: {
    bn: "বাতিল করুন",
    en: "Cancel",
  },
  resetDemo: {
    bn: "ডেমো রিসেট",
    en: "Reset Demo",
  },
  // Overview 3 core questions
  q1Title: {
    bn: "১. গ্রাহকরা কি আসলেই সমস্যায় পড়ছেন?",
    en: "1. Are users actually facing errors?",
  },
  q1Yes: {
    bn: "হ্যাঁ, আসল সমস্যা হচ্ছে",
    en: "Yes, real user impact",
  },
  q1No: {
    bn: "না, ড্যাশবোর্ডের ভুয়া সতর্কতা",
    en: "No, dashboard noise only",
  },
  q2Title: {
    bn: "২. ঠিক কোন জায়গায় সমস্যা হয়েছে?",
    en: "2. What exact setting broke?",
  },
  q3Title: {
    bn: "৩. এআই নিজে ঠিক করবে নাকি মানুষ?",
    en: "3. Can AI fix it or does a human own it?",
  },
  q3Auto: {
    bn: "নিরাপদ হলে এআই প্রস্তাব করবে",
    en: "Safe for guided recovery",
  },
  q3Human: {
    bn: "মানুষের অনুমতি ছাড়া হাত দেবে না",
    en: "Held for human decision",
  },
  // SLI page
  sliHeader: {
    bn: "আসল ত্রুটি বনাম ড্যাশবোর্ডের সংখ্যা",
    en: "Real User Errors vs. Raw Dashboard",
  },
  sliSub: {
    bn: "পরীক্ষামূলক ট্রাফিক, গেট ব্লক ও ডাবল রিট্রাই বাদ দিলে গ্রাহকের আসল অভিজ্ঞতা বোঝা যায়।",
    en: "Removing canary tests, rate-limit blocks, and duplicate retries reveals what users actually experience.",
  },
  configTitle: {
    bn: "নিয়ম ও লক্ষ্য পরিবর্তন করে পরীক্ষা করুন",
    en: "Test Rules & Objective Live",
  },
  sloTargetLabel: {
    bn: "সফলতার লক্ষ্য (SLO)",
    en: "Success Target (SLO)",
  },
  excludeCanary: {
    bn: "পরীক্ষামূলক ট্রাফিক (Canary) বাদ দিন",
    en: "Exclude Canary Traffic",
  },
  excludeRateLimit: {
    bn: "গেট থেকে ব্লক হওয়া (Rate Limit) বাদ দিন",
    en: "Exclude Mesh Rate-Limit Sheds",
  },
  excludeRetries: {
    bn: "একই কাজের বারবার চেষ্টা (Retries) বাদ দিন",
    en: "Exclude Duplicate Retry Attempts",
  },
  dashboardErrorRate: {
    bn: "ড্যাশবোর্ডের ভুল হার",
    en: "Raw Dashboard Error Rate",
  },
  userVisibleErrorRate: {
    bn: "গ্রাহকের আসল ভুল হার",
    en: "User-Visible Error Rate",
  },
  burnRateLabel: {
    bn: "বাজেট শেষ হওয়ার গতি (Burn Rate)",
    en: "Error Budget Burn Rate",
  },
  budgetRemainingLabel: {
    bn: "৩০ দিনের বাজেট বাকি আছে",
    en: "30-Day Budget Remaining",
  },
  // Attribution page
  attrTitle: {
    bn: "সমস্যার মূল কারণ ও প্রমাণ",
    en: "Root Cause & Supporting Evidence",
  },
  attrSub: {
    bn: "শুধু সার্ভিসের নাম নয় — ঠিক কোন ফাইলের কোন মান বদলেছে তা প্রমাণসহ দেখানো হয়েছে।",
    en: "Not just a service name — shows the exact config object, field, and before/after values with proof.",
  },
  correctCauseBtn: {
    bn: "এআই-এর কারণ সংশোধন করুন",
    en: "Correct AI Attribution",
  },
  ruledOutTitle: {
    bn: "যেগুলো কারণ নয় (বাতিল করা হয়েছে)",
    en: "Ruled-Out Alternatives",
  },
  // Recovery page
  recoveryTitle: {
    bn: "ধাপে ধাপে সমাধানের তালিকা",
    en: "Ordered Recovery Ladder",
  },
  recoverySub: {
    bn: "সবচেয়ে কম ঝুঁকিপূর্ণ সমাধান আগে, আর মানুষের সাম্প্রতিক পরিবর্তনে কোনো স্বয়ংক্রিয় হাত দেওয়া হয় না।",
    en: "Least invasive steps first. Actions stop automatically if a human or GitOps controller owns the change.",
  },
  safetyGatesTitle: {
    bn: "৮-ধাপের নিরাপত্তা পরীক্ষা",
    en: "8-Step Safety Gate Check",
  },
  approveBtn: {
    bn: "অনুমোদন দিন",
    en: "Approve",
  },
  executeBtn: {
    bn: "কার্যকর করুন",
    en: "Execute",
  },
  replayBtn: {
    bn: "পুনরায় পাঠিয়ে পরীক্ষা করুন (Idempotency)",
    en: "Test Duplicate Replay",
  },
  rejectBtn: {
    bn: "বাতিল ও পর্যালোচনায় পাঠান",
    en: "Reject to Review",
  },
  escalateBtn: {
    bn: "মানুষের হাতে দিন (Escalate)",
    en: "Escalate to Human",
  },
  verifyBtn: {
    bn: "সুস্থতা যাচাই করুন",
    en: "Verify Recovery",
  },
  closeIncidentBtn: {
    bn: "ঘটনা বন্ধ করুন (Close)",
    en: "Close Incident",
  },
  // Agent page
  agentTitle: {
    bn: "এআই এজেন্টের কাজের ধাপ ও নিয়ন্ত্রণ",
    en: "AI Agent Control & Step Replay",
  },
  agentSub: {
    bn: "এজেন্ট কতটুকু স্বাধীনতা পাবে তা ঠিক করুন এবং প্রতিটি ধাপ যাচাই করুন।",
    en: "Control how much autonomy the AI has and inspect every single tool call and guardrail.",
  },
  autonomyTitle: {
    bn: "স্বাধীনতার স্তর (Autonomy Level)",
    en: "Autonomy Level (L0–L3)",
  },
  trajectoryTitle: {
    bn: "এজেন্টের প্রতিটি পদক্ষেপের বিবরণ",
    en: "Step-by-Step Agent Trajectory",
  },
  // Alerts & History
  alertsTitle: {
    bn: "প্ল্যাটফর্মের ৩টি জরুরি সতর্কতা",
    en: "3 Required Platform Alerts",
  },
  historyTitle: {
    bn: "সিদ্ধান্তের পূর্ণাঙ্গ ইতিহাস (সময়: UTC+6)",
    en: "Persistent Decision History (UTC+6)",
  },
}

export const ROLE_LABELS: Record<RoleId, { label: LocalizedText; desc: LocalizedText }> = {
  sre: {
    label: { bn: "এসআরই অন-কল", en: "SRE On-Call" },
    desc: {
      bn: "কী নষ্ট হয়েছে, কত দ্রুত বাজেট কমছে এবং এখন কী করতে হবে তা দেখেন।",
      en: "Sees what is burning, what broke, and what needs action right now.",
    },
  },
  platform: {
    label: { bn: "প্ল্যাটফর্ম ইঞ্জিনিয়ার", en: "Platform Engineer" },
    desc: {
      bn: "কোন মেশ বা গিট-অপস ফাইল বদলেছে এবং অন্য কন্ট্রোলারের সাথে সংঘর্ষ হবে কিনা দেখেন।",
      en: "Checks exact mesh/GitOps fields and verifies no controller conflict.",
    },
  },
  owner: {
    label: { bn: "সার্ভিস মালিক", en: "Service Owner" },
    desc: {
      bn: "নিজের সার্ভিসের বিরুদ্ধে আসা প্রমাণ দেখে গ্রহণ বা সংশোধন করেন।",
      en: "Reviews evidence naming their service and accepts or corrects it.",
    },
  },
  manager: {
    label: { bn: "ইঞ্জিনিয়ারিং ম্যানেজার", en: "Engineering Manager" },
    desc: {
      bn: "মাসিক ত্রুটির বাজেট কতটা বাকি আছে এবং কোন ঘটনা বেশি ক্ষতি করছে তা দেখেন।",
      en: "Tracks remaining error budget and which incidents consume it.",
    },
  },
}

export const AUTONOMY_LABELS: Record<
  AutonomyLevel,
  { short: LocalizedText; plain: LocalizedText }
> = {
  L0: {
    short: { bn: "L0: শুধু দেখবে", en: "L0: Observe Only" },
    plain: {
      bn: "এআই কোনো পরামর্শ বা পরিবর্তন করবে না, শুধু তথ্য দেখাবে।",
      en: "AI only observes telemetry; no suggestions or actions.",
    },
  },
  L1: {
    short: { bn: "L1: পরামর্শ দেবে", en: "L1: Suggest Only" },
    plain: {
      bn: "এআই কারণ ও সমাধানের পরামর্শ দেবে, কিন্তু কিছুই চালাবে না।",
      en: "AI suggests cause and plan; human runs everything.",
    },
  },
  L2: {
    short: { bn: "L2: অনুমতি নিয়ে করবে", en: "L2: Act with Approval" },
    plain: {
      bn: "সমাধান তৈরি রাখবে, কিন্তু মানুষের অনুমোদন ছাড়া কার্যকর করবে না।",
      en: "Prepares recovery plan and waits for human approval.",
    },
  },
  L3: {
    short: { bn: "L3: নিরাপদ হলে নিজে করবে", en: "L3: Auto if Safe" },
    plain: {
      bn: "শুধু নিরাপদ ও উল্টানো যায় এমন কাজ নিজে করবে; ঝুঁকি থাকলে থেমে যাবে।",
      en: "Executes only idempotent, reversible actions; stops on human/GitOps conflicts.",
    },
  },
}

export const STATUS_LABELS: Record<IncidentStatus, LocalizedText> = {
  DETECTED: { bn: "শনাক্ত হয়েছে", en: "Detected" },
  ATTRIBUTING: { bn: "কারণ খোঁজা হচ্ছে", en: "Attributing" },
  ATTRIBUTED: { bn: "কারণ পাওয়া গেছে", en: "Attributed" },
  NEEDS_REVIEW: { bn: "মানুষের মতামত প্রয়োজন", en: "Needs Review" },
  PLANNING: { bn: "সমাধান তৈরি হচ্ছে", en: "Planning" },
  AWAITING_APPROVAL: { bn: "অনুমোদনের অপেক্ষায়", en: "Awaiting Approval" },
  EXECUTING: { bn: "সমাধান চলছে", en: "Executing" },
  VERIFYING: { bn: "সুস্থতা যাচাই চলছে", en: "Verifying" },
  RESOLVED: { bn: "সমাধান সম্পন্ন", en: "Resolved" },
  ESCALATED: { bn: "মানুষের হাতে হস্তান্তরিত", en: "Escalated" },
}
