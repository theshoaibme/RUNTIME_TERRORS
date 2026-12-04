import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const AUDIO_DIR = resolve("output/videos/audio-bn");

export interface AudioSegmentMeta {
  id: string;
  mp3Path: string;
  durationSec: number;
  text: string;
}

const LINES: { id: string; speech: string; caption: string }[] = [
  {
    id: "01-pre-demo",
    speech: "স্বাগতম চা-বাগান অপস এআই-তে। আমরা Tanvir Ahmed, SRE On-Call হিসেবে সাইন ইন করেছি, এবং ব্যাকএন্ডে সব ৩৮টি automated test পাস অবস্থায় আছে।",
    caption: "স্বাগতম CHA-BAGAN OPS AI-তে। Tanvir Ahmed (SRE On-Call) হিসেবে সাইন ইন + ৩৮টি automated test পাস।",
  },
  {
    id: "02-step1-replay-b",
    speech: "ধাপ একে, আমরা Scenario B, Canary is failing সিলেক্ট করে Replay চাপছি। এবার True Errors পেজে যাচ্ছি।",
    caption: "ধাপ ১: Scenario B (Canary is failing) Replay → True Errors পেজ।",
  },
  {
    id: "03-step1-exclusions",
    speech: "ড্যাশবোর্ডে কাঁচা এরর ১৪.২% দেখালেও আমাদের সিস্টেম ক্যানারি ট্রাফিকের ৪২৪২টি রিকোয়েস্ট আলাদা করে বাদ দিয়েছে। ফলে আসল ইউজার SLI ৯৯.৯৩%, তাই এটি পেজ করবে না। Canary সুইচ বন্ধ করলে সাথে সাথে লাইভ ক্যালকুলেশন হয়ে ৮৫.৮% হয়ে যায়।",
    caption: "Exclusions Breakdown: ৪,২৪২টি ক্যানারি রিকোয়েস্ট বাদ → আসল ইউজার SLI 99.93% (0.7× burn)। Canary Off করলে লাইভ 85.8%!",
  },
  {
    id: "04-step2-scenario-a",
    speech: "ধাপ দুইয়ে, আমরা Overview পেজে ফিরে Scenario A, Connection pool collapsed Replay করছি। Edge SLI ৮৫.৮%, Burn Rate ১৪২ গুণ এবং সেভারিটি SEV-1। Notification Bell খুললে Alert #1 লাইভ FIRING দেখাচ্ছে।",
    caption: "ধাপ ২: Scenario A Replay → Edge SLI 85.8%, Burn Rate 142× / 156.2×, SEV-1 এবং Alert #1 FIRING।",
  },
  {
    id: "05-step2-root-cause",
    speech: "Root Cause পেজে দেখা যাচ্ছে, সমস্যা payments-api-এর নয়, বরং DestinationRule ledger-service-এর maxConnections ২০০ থেকে ২০ হয়ে গেছে। নিচে Evidence ও Trace ট্যাবে metric, log, trace span এবং ruled-out alternatives দেখা যাচ্ছে।",
    caption: "Root Cause: DestinationRule/ledger-service (maxConnections 200 → 20) + Evidence & Trace।",
  },
  {
    id: "06-step3-recovery",
    speech: "ধাপ তিনে, Recovery পেজে ৮টি Safety Checks এবং ordered Recovery Steps দেখা যাচ্ছে। আমরা পরপর Approve, Run Fix, Verify Fix এবং Close Case চালিয়ে ইনসিডেন্ট Resolved করছি। Verify Fix না করে কেস বন্ধ করা যায় না, এবং idempotency key ডুপ্লিকেট অ্যাকশন আটকে দেয়।",
    caption: "ধাপ ৩: Approve → Run Fix → Verify Fix → Close Case → Resolved (Idempotency ও Verified Closure)।",
  },
  {
    id: "07-step4-safety-refusal",
    speech: "ধাপ চারে, সিস্টেম কখন নিজে হাত দেয় না তা দেখছি। Scenario F-এ মানুষ মাত্র ২২ মিনিট আগে পরিবর্তন করায় Human Recency হোল্ড করে রেখেছে। আর Scenario G-তে GitOps self-heal চালু থাকায় অটো-ফিক্স রিফিউজ করেছে।",
    caption: "ধাপ ৪: Safety Refusal — Scenario F (Human Recency < 30m: Held) ও Scenario G (Self-Heal: Refused)।",
  },
  {
    id: "08-step5-prompt-injection",
    speech: "ধাপ পাঁচে, AI Control পেজে Control Level এবং Kill Switch দেখা যাচ্ছে। Scenario Q, Prompt injection রিপ্লে করে Run Agent চাপলে Guardrail Input BLOCKED হয়ে হ্যাকিং ইনস্ট্রাকশন কোয়ারেন্টাইন হয়।",
    caption: "ধাপ ৫: AI Control (L0–L3, Kill Switch) + Scenario Q → Guardrail: Input BLOCKED।",
  },
  {
    id: "09-step5-faulty-model",
    speech: "এবার Scenario R, Faulty model রিপ্লে করে Runtime Adapters-এ Reasoning-কে Fault-এ সোয়্যাপ করে Run Agent চালাচ্ছি। Output, Tool এবং Budget গার্ডরেল লুপ থামিয়ে পুরো ইনসিডেন্ট নিরাপদে Escalated করছে।",
    caption: "ধাপ ৫: Scenario R + Live Fault Adapter Swap → Output, Tool ও Budget Guardrails → Escalated।",
  },
  {
    id: "10-step6-bangla-rbac",
    speech: "ধাপ ছয়ে, টপবার থেকে বাংলা ও English ভাষা পরিবর্তন এবং সাইডবারের Read-Only Mode চালু করলে Approve, Run Fix ও Close Case বাটন সাথে সাথে নিষ্ক্রিয় হয়ে যায়।",
    caption: "ধাপ ৬: Bilingual (বাংলা/English) টগল ও Read-Only Mode (সব মিউটেশন বাটন নিষ্ক্রিয়)।",
  },
  {
    id: "11-docs-roles-tests",
    speech: "সবশেষে, আমাদের পাবলিক OpenAPI ডকুমেন্টেশন `/docs` পেজে ৫৬টি endpoint লাইভ টেস্ট করা যায়, এবং ৪টি আলাদা role-এ নেভিগেশন ও পারমিশন ডাইনামিকভাবে পরিবর্তিত হয়।",
    caption: "পাবলিক OpenAPI 3.1 (/docs — ৫৬টি endpoint) ও ৪টি Role (SRE, Platform, Owner, Manager)।",
  },
];

function ffprobeDuration(filePath: string): number {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
    { encoding: "utf8" }
  ).trim();
  return Number.parseFloat(out) || 10;
}

function main() {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const voice = process.env.TTS_VOICE_BN ?? "Piya";
  const rate = process.env.TTS_RATE_BN ?? "168";
  const segments: AudioSegmentMeta[] = [];

  for (const line of LINES) {
    const aiffPath = join(AUDIO_DIR, `${line.id}.aiff`);
    const mp3Path = join(AUDIO_DIR, `${line.id}.mp3`);
    execFileSync("say", ["-v", voice, "-r", rate, "-o", aiffPath, line.speech]);
    execFileSync("ffmpeg", ["-y", "-i", aiffPath, "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", mp3Path], {
      stdio: "ignore",
    });
    const durationSec = ffprobeDuration(mp3Path);
    segments.push({ id: line.id, mp3Path, durationSec, text: line.caption });
    console.log(`🎙️  [${line.id}] ${durationSec.toFixed(2)}s -> ${mp3Path}`);
  }

  const manifestPath = join(AUDIO_DIR, "audio-manifest.json");
  writeFileSync(manifestPath, JSON.stringify(segments, null, 2), "utf8");
  const total = segments.reduce((acc, s) => acc + s.durationSec, 0);
  console.log(`\n✅ Generated ${segments.length} Bangla+Tech voiceover MP3s (${total.toFixed(1)}s total).`);
}

main();
