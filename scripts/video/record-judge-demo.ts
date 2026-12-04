import { mkdirSync, writeFileSync, readFileSync, renameSync, existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import type { AudioSegmentMeta } from "./generate-audio";

const DEMO_LANG = process.env.DEMO_LANG === "bn" ? "bn" : "en";
const BASE_URL = process.env.DEMO_BASE_URL ?? "http://localhost:5173";
const VIEWPORT = { width: 1920, height: 1080 };
const RAW_DIR = resolve(DEMO_LANG === "bn" ? "output/videos/judge-raw-bn" : "output/videos/judge-raw");
const CLIPS_DIR = resolve(DEMO_LANG === "bn" ? "output/videos/judge-clips-bn" : "output/videos/judge-clips");
const AUDIO_MANIFEST_PATH = resolve(
  DEMO_LANG === "bn" ? "output/videos/audio-bn/audio-manifest.json" : "output/videos/audio/audio-manifest.json"
);

export interface ZoomEvent {
  startSec: number;
  endSec: number;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
}

export interface JudgeSceneManifestEntry {
  id: string;
  title: string;
  webmPath: string;
  mp3Path: string;
  audioDurationSec: number;
  videoDurationSec: number;
  zoomEvents: ZoomEvent[];
  captionText: string;
}

const CURSOR_INIT_SCRIPT = () => {
  const injectCursor = () => {
    if (document.getElementById("__demo-cursor")) return;
    const style = document.createElement("style");
    style.textContent = `
      #__demo-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 28px;
        height: 28px;
        pointer-events: none;
        z-index: 2147483647;
        transform: translate(-4px, -3px);
        transition: transform 0.04s linear;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35));
      }
      .__demo-ripple {
        position: fixed;
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        border: 3px solid #22c55e;
        background: rgba(34, 197, 94, 0.22);
        pointer-events: none;
        z-index: 2147483646;
        transform: translate(-50%, -50%) scale(0.4);
        animation: __demo-ripple-anim 550ms ease-out forwards;
      }
      @keyframes __demo-ripple-anim {
        0% { transform: translate(-50%, -50%) scale(0.4); opacity: 0.95; }
        100% { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }
      }
    `;
    document.head.appendChild(style);

    const cursor = document.createElement("div");
    cursor.id = "__demo-cursor";
    cursor.innerHTML = `
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 3L12.5 24L15.8 15.2L24.5 12L4 3Z" fill="#ffffff" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
      </svg>
    `;
    document.body.appendChild(cursor);

    const captionBar = document.createElement("div");
    captionBar.id = "__demo-caption";
    captionBar.style.cssText = [
      "position: fixed",
      "left: 50%",
      "bottom: 22px",
      "transform: translateX(-50%)",
      "max-width: 1220px",
      "padding: 10px 20px",
      "border-radius: 10px",
      "background: rgba(15, 23, 42, 0.86)",
      "color: #f8fafc",
      "font-family: Inter, system-ui, sans-serif",
      "font-size: 17px",
      "font-weight: 500",
      "line-height: 1.4",
      "pointer-events: none",
      "z-index: 2147483645",
      "opacity: 0",
      "transition: opacity 200ms ease",
      "text-align: center",
    ].join(";");
    document.body.appendChild(captionBar);

    window.addEventListener("mousemove", (e) => {
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;
    }, { passive: true });

    window.addEventListener("mousedown", (e) => {
      const ripple = document.createElement("div");
      ripple.className = "__demo-ripple";
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    }, { passive: true });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectCursor);
  } else {
    injectCursor();
  }
  const observer = new MutationObserver(() => {
    if (document.body && !document.getElementById("__demo-cursor")) injectCursor();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
};

function findCachedChromium(): string | undefined {
  const cacheDir = join(homedir(), "Library", "Caches", "ms-playwright");
  if (!existsSync(cacheDir)) return undefined;
  const dirs = readdirSync(cacheDir).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse();
  for (const dir of dirs) {
    const candidate = join(cacheDir, dir, "chrome-headless-shell-mac-arm64", "chrome-headless-shell");
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

let lastMouse = { x: 960, y: 540 };

async function smoothMove(page: Page, targetX: number, targetY: number, steps = 22): Promise<void> {
  const startX = lastMouse.x;
  const startY = lastMouse.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(startX + (targetX - startX) * eased, startY + (targetY - startY) * eased);
    await page.waitForTimeout(12);
  }
  lastMouse = { x: targetX, y: targetY };
}

async function moveToLocator(page: Page, locator: Locator, steps = 22): Promise<{ x: number; y: number; w: number; h: number } | null> {
  try {
    await locator.first().scrollIntoViewIfNeeded({ timeout: 4000 });
    await page.waitForTimeout(180);
    const box = await locator.first().boundingBox({ timeout: 4000 });
    if (!box) return null;
    await smoothMove(page, box.x + box.width / 2, box.y + box.height / 2, steps);
    return { x: box.x, y: box.y, w: box.width, h: box.height };
  } catch {
    return null;
  }
}

async function clickLocator(page: Page, locator: Locator, pauseAfterMs = 700): Promise<{ x: number; y: number; w: number; h: number } | null> {
  const box = await moveToLocator(page, locator);
  if (!box) return null;
  await page.mouse.down();
  await page.waitForTimeout(95);
  await page.mouse.up();
  await page.waitForTimeout(pauseAfterMs);
  return box;
}

async function setCaption(page: Page, text: string): Promise<void> {
  await page.evaluate((t) => {
    const el = document.getElementById("__demo-caption");
    if (!el) return;
    el.textContent = t;
    el.style.opacity = t ? "1" : "0";
  }, text).catch(() => {});
}

async function ensureLanguage(page: Page): Promise<void> {
  const langBtn = page.locator("button", { hasText: /English|বাংলা/ }).first();
  if (await langBtn.count()) {
    const text = (await langBtn.innerText()).trim();
    if (DEMO_LANG === "bn" && text.includes("বাংলা")) {
      await langBtn.click();
      await page.waitForTimeout(350);
    } else if (DEMO_LANG === "en" && text.includes("English")) {
      await langBtn.click();
      await page.waitForTimeout(350);
    }
  }
}

async function loginAsTanvir(page: Page): Promise<void> {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  await ensureLanguage(page);
  const btn = page.locator("button", { hasText: /Tanvir Ahmed|তানভীর আহমেদ|SRE On-Call|এসআরই অন-কল/i }).first();
  await btn.click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 10000 });
  await page.waitForTimeout(700);
  await ensureLanguage(page);
}

async function clickSidebarNav(page: Page, labelRegex: RegExp): Promise<void> {
  const navBtn = page.locator("aside button, aside a").filter({ hasText: labelRegex }).first();
  await clickLocator(page, navBtn, 900);
}

async function replayScenario(page: Page, prefixRegex: RegExp): Promise<void> {
  const selectTrigger = page.locator("main button[role='combobox']").first();
  await clickLocator(page, selectTrigger, 450);
  const option = page.locator("[role='option']", { hasText: prefixRegex }).first();
  await clickLocator(page, option, 450);
  const replayBtn = page.locator("main button", { hasText: /^Replay$|^রিপ্লে$/i }).first();
  await clickLocator(page, replayBtn, 1200);
}

async function switchRoleViaDropdown(page: Page, roleRegex: RegExp): Promise<void> {
  const trigger = page.locator("header button[aria-label='Profile'], header button[aria-label='প্রোফাইল']").first();
  await clickLocator(page, trigger, 450);
  const roleSub = page.locator("[role='menuitem']", { hasText: /Role|রোল/i }).first();
  await clickLocator(page, roleSub, 450);
  const item = page.locator("[role='menuitemradio'], [role='menuitem']", { hasText: roleRegex }).first();
  await clickLocator(page, item, 1000);
}

async function recordScene(
  browser: Browser,
  audioSeg: AudioSegmentMeta,
  title: string,
  run: (ctx: { page: Page; addZoom: (box: { x: number; y: number; w: number; h: number } | null, durationSec?: number, scale?: number) => void }) => Promise<void>
): Promise<JudgeSceneManifestEntry> {
  console.log(`\n🎬 Recording [${audioSeg.id}]: ${title} (audio=${audioSeg.durationSec.toFixed(1)}s)`);
  lastMouse = { x: 960, y: 540 };
  const context: BrowserContext = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: { dir: RAW_DIR, size: VIEWPORT },
  });
  await context.addInitScript(CURSOR_INIT_SCRIPT);
  const page = await context.newPage();
  const startedAt = Date.now();
  const zoomEvents: ZoomEvent[] = [];

  page.on("load", () => {
    setCaption(page, audioSeg.text).catch(() => {});
  });

  const elapsedSec = () => (Date.now() - startedAt) / 1000;
  const addZoom = (box: { x: number; y: number; w: number; h: number } | null, durationSec = 4.5, scale = 1.4) => {
    if (!box) return;
    const startSec = Math.max(0.5, elapsedSec() - 0.4);
    zoomEvents.push({
      startSec,
      endSec: startSec + durationSec,
      x: box.x + box.w / 2,
      y: box.y + box.h / 2,
      w: box.w,
      h: box.h,
      scale,
    });
  };

  await run({ page, addZoom });

  // Pad tail so video is always >= audioDurationSec + 1.0s
  const minDurationMs = (audioSeg.durationSec + 1.2) * 1000;
  const remainingMs = minDurationMs - (Date.now() - startedAt);
  if (remainingMs > 0) {
    await page.waitForTimeout(remainingMs);
  }

  const videoDurationSec = Math.round(elapsedSec() * 10) / 10;
  const video = page.video();
  await context.close();

  const rawPath = await video?.path();
  const targetWebm = join(CLIPS_DIR, `${audioSeg.id}.webm`);
  if (rawPath && existsSync(rawPath)) {
    renameSync(rawPath, targetWebm);
  }
  console.log(`✅ Finished [${audioSeg.id}] video=${videoDurationSec.toFixed(1)}s / audio=${audioSeg.durationSec.toFixed(1)}s`);
  return {
    id: audioSeg.id,
    title,
    webmPath: targetWebm,
    mp3Path: audioSeg.mp3Path,
    audioDurationSec: audioSeg.durationSec,
    videoDurationSec,
    zoomEvents,
    captionText: audioSeg.text,
  };
}

async function main() {
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(CLIPS_DIR, { recursive: true });

  const audioSegments = JSON.parse(readFileSync(AUDIO_MANIFEST_PATH, "utf8")) as AudioSegmentMeta[];
  const byId = new Map(audioSegments.map((s) => [s.id, s]));

  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH ?? findCachedChromium();
  const browser = await chromium.launch({ headless: true, executablePath });
  const manifest: JudgeSceneManifestEntry[] = [];

  try {
    // 01: Pre-Demo Setup
    manifest.push(
      await recordScene(browser, byId.get("01-pre-demo")!, "Pre-Demo: Signed in as Tanvir Ahmed (SRE On-Call)", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await setCaption(page, byId.get("01-pre-demo")!.text);
        const kpi = page.locator("main [data-slot='card']").first();
        const box = await moveToLocator(page, kpi);
        addZoom(box, 4.5, 1.35);
      })
    );

    // 02: Step 1A - Replay Scenario B -> True Errors
    manifest.push(
      await recordScene(browser, byId.get("02-step1-replay-b")!, "Step 1: Replay Scenario B -> True Errors", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await setCaption(page, byId.get("02-step1-replay-b")!.text);
        await replayScenario(page, /^B:/i);
        await clickSidebarNav(page, /True Errors|আসল ত্রুটি/i);
        const card = page.locator("main [data-slot='card']").first();
        addZoom(await moveToLocator(page, card), 4.0, 1.35);
      })
    );

    // 03: Step 1B - Exclusions Breakdown & Live Canary Toggle
    manifest.push(
      await recordScene(browser, byId.get("03-step1-exclusions")!, "Step 1: Exclusions Breakdown (4,242 Canary Excluded -> 99.93% SLI)", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await replayScenario(page, /^B:/i);
        await clickSidebarNav(page, /True Errors|আসল ত্রুটি/i);
        await setCaption(page, byId.get("03-step1-exclusions")!.text);

        await page.evaluate(() => window.scrollBy({ top: 320, behavior: "smooth" }));
        await page.waitForTimeout(1800);

        const adjustBtn = page.locator("main button", { hasText: /Adjust Rules|নিয়ম পরিবর্তন|নিয়ম/i }).first();
        if (await adjustBtn.count()) {
          const box = await clickLocator(page, adjustBtn, 1200);
          addZoom(box ? { x: box.x, y: box.y, w: 640, h: 360 } : null, 6.0, 1.4);
        }
        const canarySwitch = page.locator("main [role='switch']").first();
        if (await canarySwitch.count()) {
          await clickLocator(page, canarySwitch, 2800);
          await clickLocator(page, canarySwitch, 2000);
        }
      })
    );

    // 04: Step 2A - Scenario A Replay + Overview + Notification Bell
    manifest.push(
      await recordScene(browser, byId.get("04-step2-scenario-a")!, "Step 2: Scenario A (85.8% SLI, 142x Burn) & Alert #1 FIRING", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await setCaption(page, byId.get("04-step2-scenario-a")!.text);
        await replayScenario(page, /^A:/i);
        await page.waitForTimeout(1800);

        const bellBtn = page.locator("header button[aria-label*='Notification'], header button[aria-label*='বিজ্ঞপ্তি']").first();
        const box = await clickLocator(page, bellBtn, 2500);
        addZoom(box ? { x: Math.max(960, box.x - 220), y: box.y + 180, w: 420, h: 420 } : null, 5.5, 1.45);
      })
    );

    // 05: Step 2B - Root Cause Attribution & Evidence
    manifest.push(
      await recordScene(browser, byId.get("05-step2-root-cause")!, "Step 2: Root Cause (DestinationRule/ledger-service) & Evidence", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await replayScenario(page, /^A:/i);
        await clickSidebarNav(page, /Root Cause|মূল কারণ/i);
        await setCaption(page, byId.get("05-step2-root-cause")!.text);

        const causeCard = page.locator("main [data-slot='card']").first();
        addZoom(await moveToLocator(page, causeCard), 5.0, 1.38);
        await page.waitForTimeout(2500);

        await page.evaluate(() => window.scrollBy({ top: 450, behavior: "smooth" }));
        await page.waitForTimeout(1500);
        const tabs = page.locator("main [role='tab']");
        const count = Math.min(4, await tabs.count());
        for (let i = 0; i < count; i++) {
          await clickLocator(page, tabs.nth(i), 1100);
        }
      })
    );

    // 06: Step 3 - Recovery Ladder (Approve -> Run Fix -> Verify Fix -> Close Case)
    manifest.push(
      await recordScene(browser, byId.get("06-step3-recovery")!, "Step 3: Recovery (Approve -> Run Fix -> Verify Fix -> Close Case)", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await replayScenario(page, /^A:/i);
        await switchRoleViaDropdown(page, /Platform Engineer|প্ল্যাটফর্ম ইঞ্জিনিয়ার/i);
        await clickSidebarNav(page, /Recovery|সমাধান/i);
        await setCaption(page, byId.get("06-step3-recovery")!.text);

        await page.evaluate(() => window.scrollBy({ top: 360, behavior: "smooth" }));
        await page.waitForTimeout(1200);

        const approveBtn = page.locator("main button", { hasText: /^Approve$|^অনুমোদন/i }).first();
        if (await approveBtn.count() && await approveBtn.isEnabled().catch(() => false)) {
          addZoom(await clickLocator(page, approveBtn, 1600), 6.0, 1.38);
        }
        const runFixBtn = page.locator("main button", { hasText: /Run Fix|সমাধান চালান/i }).first();
        if (await runFixBtn.count() && await runFixBtn.isEnabled().catch(() => false)) {
          await clickLocator(page, runFixBtn, 1800);
        }
        const verifyBtn = page.locator("main button", { hasText: /Verify Fix|যাচাই/i }).first();
        if (await verifyBtn.count() && await verifyBtn.isEnabled().catch(() => false)) {
          await clickLocator(page, verifyBtn, 1800);
        }
        const closeBtn = page.locator("main button", { hasText: /Close Case|কেস বন্ধ/i }).first();
        if (await closeBtn.count() && await closeBtn.isEnabled().catch(() => false)) {
          await clickLocator(page, closeBtn, 1800);
        }
      })
    );

    // 07: Step 4 - Safety Refusal (Scenario F & G)
    manifest.push(
      await recordScene(browser, byId.get("07-step4-safety-refusal")!, "Step 4: Safety Refusal (Scenario F Held & Scenario G Refused)", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await setCaption(page, byId.get("07-step4-safety-refusal")!.text);
        await replayScenario(page, /^F:/i);
        await clickSidebarNav(page, /Recovery|সমাধান/i);
        await page.waitForTimeout(2800);

        await clickSidebarNav(page, /Overview|এক নজরে/i);
        await replayScenario(page, /^G:/i);
        await clickSidebarNav(page, /Recovery|সমাধান/i);
        const safetyCard = page.locator("main [data-slot='card']").first();
        addZoom(await moveToLocator(page, safetyCard), 5.0, 1.38);
      })
    );

    // 08: Step 5A - AI Control & Prompt Injection (Scenario Q)
    manifest.push(
      await recordScene(browser, byId.get("08-step5-prompt-injection")!, "Step 5: AI Control & Guardrail Input Blocked (Scenario Q)", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await setCaption(page, byId.get("08-step5-prompt-injection")!.text);
        await replayScenario(page, /^Q:/i);
        await clickSidebarNav(page, /AI Control|এআই নিয়ন্ত্রণ/i);
        await page.waitForTimeout(1200);

        const runAgentBtn = page.locator("main button", { hasText: /Run Agent|এজেন্ট/i }).first();
        const box = await clickLocator(page, runAgentBtn, 2500);
        addZoom(box ? { x: box.x, y: box.y + 240, w: 800, h: 400 } : null, 5.5, 1.38);
      })
    );

    // 09: Step 5B - Faulty Model & Live Adapter Swap (Scenario R)
    manifest.push(
      await recordScene(browser, byId.get("09-step5-faulty-model")!, "Step 5: Faulty Model & Live Adapter Swap (Scenario R)", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await setCaption(page, byId.get("09-step5-faulty-model")!.text);
        await replayScenario(page, /^R:/i);
        await clickSidebarNav(page, /AI Control|এআই নিয়ন্ত্রণ/i);
        await page.waitForTimeout(1000);

        const faultSelect = page.locator("main button[role='combobox']").first();
        if (await faultSelect.count()) {
          await clickLocator(page, faultSelect, 450);
          const faultOpt = page.locator("[role='option']", { hasText: /Fault|ত্রুটি/i }).first();
          if (await faultOpt.count()) {
            await clickLocator(page, faultOpt, 600);
          }
        }
        const runAgentBtn = page.locator("main button", { hasText: /Run Agent|এজেন্ট/i }).first();
        addZoom(await clickLocator(page, runAgentBtn, 3000), 5.5, 1.38);
      })
    );

    // 10: Step 6 - Bilingual Bangla + Read-Only RBAC
    manifest.push(
      await recordScene(browser, byId.get("10-step6-bangla-rbac")!, "Step 6: Bilingual Bangla UI & Read-Only Mode", async ({ page, addZoom }) => {
        await loginAsTanvir(page);
        await setCaption(page, byId.get("10-step6-bangla-rbac")!.text);

        const banglaBtn = page.locator("header button", { hasText: /বাংলা/ }).first();
        await clickLocator(page, banglaBtn, 2500);

        const readOnlySwitch = page.locator("aside [role='switch']").first();
        if (await readOnlySwitch.count()) {
          addZoom(await clickLocator(page, readOnlySwitch, 2500), 4.5, 1.35);
          await clickLocator(page, readOnlySwitch, 1200);
        }

        const engBtn = page.locator("header button", { hasText: /English/ }).first();
        if (await engBtn.count()) {
          await clickLocator(page, engBtn, 1200);
        }
      })
    );

    // 11: Public API Docs (/docs) + 4 Roles
    manifest.push(
      await recordScene(browser, byId.get("11-docs-roles-tests")!, "Public OpenAPI 3.1 Docs (/docs) & 4 Roles", async ({ page, addZoom }) => {
        await page.goto(`${BASE_URL}/docs`, { waitUntil: "networkidle" });
        await ensureLanguage(page);
        await setCaption(page, byId.get("11-docs-roles-tests")!.text);
        const tryBtn = page.locator("button", { hasText: /Try Live|লাইভ টেস্ট/i }).first();
        addZoom(await clickLocator(page, tryBtn, 2500), 5.0, 1.4);

        await loginAsTanvir(page);
        await setCaption(page, byId.get("11-docs-roles-tests")!.text);
        await switchRoleViaDropdown(page, /Service Owner|সার্ভিস মালিক/i);
        await page.waitForTimeout(1800);
        await switchRoleViaDropdown(page, /^Manager$|^ম্যানেজার$/i);
        await page.waitForTimeout(1800);
      })
    );
  } finally {
    await browser.close();
  }

  const manifestPath = join(CLIPS_DIR, "judge-manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  const totalSec = manifest.reduce((acc, m) => acc + m.videoDurationSec, 0);
  console.log(`\n🎉 Recorded ${manifest.length} judge demo scenes (~${totalSec.toFixed(1)}s total).`);
}

main().catch((err) => {
  console.error("❌ Judge demo recording failed:", err);
  process.exit(1);
});
