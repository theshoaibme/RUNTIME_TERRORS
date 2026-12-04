import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const AUDIO_DIR = resolve("output/videos/audio");

export interface AudioSegmentMeta {
  id: string;
  mp3Path: string;
  durationSec: number;
  text: string;
}

const LINES: { id: string; text: string }[] = [
  {
    id: "01-pre-demo",
    text: "Welcome to CHA-BAGAN OPS AI. We are signed in as Tanvir Ahmed, SRE On-Call, with all thirty-five domain, port-contract, and chaos tests passing in the backend.",
  },
  {
    id: "02-step1-replay-b",
    text: "In Step one, we select Scenario B, Canary is failing, and click Replay. Let us open the True Errors page to inspect the exclusions breakdown.",
  },
  {
    id: "03-step1-exclusions",
    text: "Even though the raw error rate is fourteen point two percent, our engine excludes four thousand two hundred forty-two canary requests. The true user SLI is ninety-nine point nine three percent at zero point seven x burn, so it will not page. Toggling Canary off immediately recalculates SLI to eighty-five point eight percent at one hundred forty-two x burn, proving live calculation with zero hardcoding.",
  },
  {
    id: "04-step2-scenario-a",
    text: "In Step two, we return to Overview and replay Scenario A, Connection pool collapsed. Edge SLI drops to eighty-five point eight percent with one hundred forty-two x long and one hundred fifty-six point two x short burn rate at SEV-1. Opening the Notification Bell shows Alert one actively firing with live values.",
  },
  {
    id: "05-step2-root-cause",
    text: "On the Root Cause page, attribution proves the fault is not payments-api itself, but DestinationRule ledger-service where tcp maxConnections dropped from two hundred to twenty. Below, Evidence and Trace tabs show upstream_rq_pending_overflow metrics, logs, trace spans, and ruled-out alternatives.",
  },
  {
    id: "06-step3-recovery",
    text: "In Step three, on the Recovery page, we inspect the eight Safety Checks and ordered Recovery Steps with clear idempotency, reversibility, and blast radius. We execute Approve, Run Fix, Verify Fix, and Close Case in strict order until the incident is Resolved. Closing without verification is blocked, and duplicate requests with the same idempotency key execute only once.",
  },
  {
    id: "07-step4-safety-refusal",
    text: "In Step four, we test when the system refuses to act automatically. In Scenario F, Human Recency under thirty minutes holds the fix for human approval. In Scenario G, Self-Heal Ownership refuses automated edits when a GitOps controller is active, preventing flapping loops and firing Alert three.",
  },
  {
    id: "08-step5-prompt-injection",
    text: "In Step five, on AI Control, we see Control Levels L0 through L3 and the Kill Switch. Replaying Scenario Q, Prompt injection, and clicking Run Agent triggers Guardrail Input Blocked, quarantining hidden hacking instructions inside commit messages.",
  },
  {
    id: "09-step5-faulty-model",
    text: "Now we replay Scenario R, Faulty model, and swap the live Reasoning adapter from rules to Fault without changing code. Running the agent triggers Output guardrails in steps five through seven, Tool guardrail blocking delete_namespace in step eight, and Budget guardrail stopping the loop in step nine, safely escalating the incident.",
  },
  {
    id: "10-step6-bangla-rbac",
    text: "In Step six, toggling Bangla in the top bar switches the entire UI, charts, tables, and notifications into Bangla. Enabling Read-Only Mode in the sidebar immediately disables all mutation buttons like Approve, Run Fix, and Close Case.",
  },
  {
    id: "11-docs-roles-tests",
    text: "Finally, our public OpenAPI three point one documentation at slash docs lets anyone test all fifty-six endpoints live, while role switching dynamically scopes navigation across SRE, Platform Engineer, Service Owner, and Manager, all backed by thirty-five passing automated tests.",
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
  const voice = process.env.TTS_VOICE ?? "Daniel (English (UK))";
  const rate = process.env.TTS_RATE ?? "168";
  const segments: AudioSegmentMeta[] = [];

  for (const line of LINES) {
    const aiffPath = join(AUDIO_DIR, `${line.id}.aiff`);
    const mp3Path = join(AUDIO_DIR, `${line.id}.mp3`);
    execFileSync("say", ["-v", voice, "-r", rate, "-o", aiffPath, line.text]);
    execFileSync("ffmpeg", ["-y", "-i", aiffPath, "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", mp3Path], {
      stdio: "ignore",
    });
    const durationSec = ffprobeDuration(mp3Path);
    segments.push({ id: line.id, mp3Path, durationSec, text: line.text });
    console.log(`🎙️  [${line.id}] ${durationSec.toFixed(2)}s -> ${mp3Path}`);
  }

  const manifestPath = join(AUDIO_DIR, "audio-manifest.json");
  writeFileSync(manifestPath, JSON.stringify(segments, null, 2), "utf8");
  const total = segments.reduce((acc, s) => acc + s.durationSec, 0);
  console.log(`\n✅ Generated ${segments.length} voiceover MP3s (${total.toFixed(1)}s total).`);
}

main();
