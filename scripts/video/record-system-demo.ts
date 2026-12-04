import { mkdirSync, writeFileSync, renameSync, existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";

const BASE_URL = process.env.DEMO_BASE_URL ?? "http://localhost:5173";
const VIEWPORT = { width: 1920, height: 1080 };
const RAW_DIR = resolve("output/videos/raw");
const CLIPS_DIR = resolve("output/videos/clips");

export interface ZoomEvent {
  startSec: number;
  endSec: number;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
}

export interface CaptionCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface SceneManifestEntry {
  id: string;
  title: string;
  webmPath: string;
  durationSec: number;
  zoomEvents: ZoomEvent[];
  captions: CaptionCue[];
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
        background: rgba(34, 197, 94, 0.2);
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
      "bottom: 24px",
      "transform: translateX(-50%)",
      "max-width: 1180px",
      "padding: 10px 20px",
      "border-radius: 10px",
      "background: rgba(15, 23, 42, 0.84)",
      "color: #f8fafc",
      "font-family: Inter, system-ui, sans-serif",
      "font-size: 18px",
      "font-weight: 500",
      "line-height: 1.4",
      "letter-spacing: -0.01em",
      "pointer-events: none",
      "z-index: 2147483645",
      "opacity: 0",
      "transition: opacity 220ms ease",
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
    if (document.body && !document.getElementById("__demo-cursor")) {
      injectCursor();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
};

let lastMouse = { x: 960, y: 540 };

async function smoothMove(page: Page, targetX: number, targetY: number, steps = 28): Promise<void> {
  const startX = lastMouse.x;
  const startY = lastMouse.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const x = startX + (targetX - startX) * eased;
    const y = startY + (targetY - startY) * eased;
    await page.mouse.move(x, y);
    await page.waitForTimeout(14);
  }
  lastMouse = { x: targetX, y: targetY };
}

async function moveToLocator(page: Page, locator: Locator, steps = 26): Promise<{ x: number; y: number; w: number; h: number } | null> {
  try {
    await locator.first().scrollIntoViewIfNeeded({ timeout: 4000 });
    await page.waitForTimeout(200);
    const box = await locator.first().boundingBox({ timeout: 4000 });
    if (!box) return null;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await smoothMove(page, cx, cy, steps);
    return { x: box.x, y: box.y, w: box.width, h: box.height };
  } catch {
    return null;
  }
}

async function clickLocator(page: Page, locator: Locator, pauseAfterMs = 900): Promise<{ x: number; y: number; w: number; h: number } | null> {
  const box = await moveToLocator(page, locator);
  if (!box) return null;
  await page.mouse.down();
  await page.waitForTimeout(110);
  await page.mouse.up();
  await page.waitForTimeout(pauseAfterMs);
  return box;
}

async function ensureEnglish(page: Page): Promise<void> {
  const langBtn = page.locator("button", { hasText: /English|বাংলা/ }).first();
  if (await langBtn.count()) {
    const text = (await langBtn.innerText()).trim();
    if (text.includes("English")) {
      await langBtn.click();
      await page.waitForTimeout(400);
    }
  }
}

async function loginAsQuickRole(page: Page, roleLabel: RegExp): Promise<void> {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await ensureEnglish(page);
  const roleBtn = page.locator("button", { hasText: roleLabel }).first();
  await roleBtn.click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 10000 });
  await page.waitForTimeout(1000);
}

async function clickSidebarNav(page: Page, labelRegex: RegExp): Promise<void> {
  const navBtn = page.locator("aside button, nav button, aside a, nav a").filter({ hasText: labelRegex }).first();
  await clickLocator(page, navBtn, 1200);
}

async function recordScene(
  browser: Browser,
  id: string,
  title: string,
  captions: CaptionCue[],
  run: (ctx: { page: Page; elapsedSec: () => number; addZoom: (box: { x: number; y: number; w: number; h: number } | null, durationSec?: number, scale?: number) => void }) => Promise<void>
): Promise<SceneManifestEntry> {
  const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
  const targetWebm = join(CLIPS_DIR, `${id}.webm`);
  if (onlyArg && onlyArg !== id && existsSync(targetWebm)) {
    console.log(`⏭️  Reusing existing [${id}] -> ${targetWebm}`);
    return { id, title, webmPath: targetWebm, durationSec: 30, zoomEvents: [], captions };
  }
  console.log(`\n🎬 Recording scene [${id}]: ${title}`);
  lastMouse = { x: 960, y: 540 };
  const context: BrowserContext = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: { dir: RAW_DIR, size: VIEWPORT },
  });
  await context.addInitScript(CURSOR_INIT_SCRIPT);
  const page = await context.newPage();
  const startedAt = Date.now();
  const zoomEvents: ZoomEvent[] = [];

  const captionTimers: ReturnType<typeof setTimeout>[] = [];
  const scheduleCaptions = async () => {
    for (const cue of captions) {
      const timer = setTimeout(async () => {
        try {
          await page.evaluate((text) => {
            const el = document.getElementById("__demo-caption");
            if (!el) return;
            el.textContent = text;
            el.style.opacity = text ? "1" : "0";
          }, cue.text);
        } catch {
          // page may be navigating
        }
      }, cue.startSec * 1000);
      captionTimers.push(timer);
    }
  };
  page.on("load", () => {
    const nowSec = (Date.now() - startedAt) / 1000;
    const active = captions.find((c) => nowSec >= c.startSec && nowSec <= c.endSec);
    if (active) {
      page.evaluate((text) => {
        const el = document.getElementById("__demo-caption");
        if (!el) return;
        el.textContent = text;
        el.style.opacity = "1";
      }, active.text).catch(() => {});
    }
  });
  await scheduleCaptions();

  const elapsedSec = () => (Date.now() - startedAt) / 1000;
  const addZoom = (box: { x: number; y: number; w: number; h: number } | null, durationSec = 4.5, scale = 1.42) => {
    if (!box) return;
    const startSec = Math.max(0.5, elapsedSec() - 0.5);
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

  await run({ page, elapsedSec, addZoom });
  for (const t of captionTimers) clearTimeout(t);
  const durationSec = Math.max(4, Math.round(elapsedSec() * 10) / 10);
  const video = page.video();
  await context.close();

  const rawPath = await video?.path();
  if (rawPath && existsSync(rawPath)) {
    renameSync(rawPath, targetWebm);
  }
  console.log(`✅ Finished [${id}] (${durationSec.toFixed(1)}s) -> ${targetWebm}`);
  return { id, title, webmPath: targetWebm, durationSec, zoomEvents, captions };
}

function findCachedChromium(): string | undefined {
  const cacheDir = join(homedir(), "Library", "Caches", "ms-playwright");
  if (!existsSync(cacheDir)) return undefined;
  const dirs = readdirSync(cacheDir)
    .filter((d) => d.startsWith("chromium_headless_shell-"))
    .sort()
    .reverse();
  for (const dir of dirs) {
    const candidate = join(cacheDir, dir, "chrome-headless-shell-mac-arm64", "chrome-headless-shell");
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function main() {
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(CLIPS_DIR, { recursive: true });

  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH ?? findCachedChromium();
  const browser = await chromium.launch({ headless: true, executablePath });
  const manifest: SceneManifestEntry[] = [];

  try {
    // Scene 1: Public Landing Page (/)
    manifest.push(
      await recordScene(
        browser,
        "01-landing",
        "Public Landing Page (/)",
        [
          { startSec: 0, endSec: 11, text: "CHA-BAGAN OPS AI — Autonomous SRE & SLO Incident Operations Platform." },
          { startSec: 11, endSec: 23, text: "Full English & Bangla i18n, adaptive Light/Dark themes, and Hexagonal Architecture." },
          { startSec: 23, endSec: 34, text: "Interactive architecture explorer showing Ports & Adapters isolation." },
        ],
        async ({ page, addZoom }) => {
          await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
          await page.waitForTimeout(1500);
          await ensureEnglish(page);

          // Toggle EN -> BN -> EN
          const langBtn = page.locator("header button", { hasText: /বাংলা|English/ }).first();
          await clickLocator(page, langBtn, 1800);
          await clickLocator(page, langBtn, 1500);

          // Toggle Theme
          const themeBtn = page.locator("header button[aria-label*='mode'], header button[aria-label*='থিম'], header button[aria-label*='Switch']").first();
          if (await themeBtn.count()) {
            await clickLocator(page, themeBtn, 1400);
            await clickLocator(page, themeBtn, 1200);
          }

          // Scroll to Architecture Diagram and zoom in
          const archHeading = page.locator("h2, h3", { hasText: /Architecture|আর্কিটেকচার/i }).first();
          if (await archHeading.count()) {
            const box = await moveToLocator(page, archHeading);
            addZoom(box ? { x: box.x, y: box.y + 120, w: 900, h: 480 } : null, 5.5, 1.35);
            await page.waitForTimeout(3500);
          }

          const zoomInBtn = page.locator("button[aria-label*='Zoom in'], button[title*='Zoom in']").first();
          if (await zoomInBtn.count()) {
            await clickLocator(page, zoomInBtn, 1200);
            await clickLocator(page, zoomInBtn, 1200);
          }

          await page.evaluate(() => window.scrollBy({ top: 650, behavior: "smooth" }));
          await page.waitForTimeout(3500);
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
          await page.waitForTimeout(2000);
        }
      )
    );

    // Scene 2: Public API Docs (/docs)
    manifest.push(
      await recordScene(
        browser,
        "02-api-docs",
        "Public OpenAPI 3.1 Docs (/docs)",
        [
          { startSec: 0, endSec: 12, text: "Public API Documentation (/docs) — 56 OpenAPI 3.1 endpoints, no login required." },
          { startSec: 12, endSec: 25, text: "Filter by operational tags, search endpoints, and execute live HTTP 200 tests." },
        ],
        async ({ page, addZoom }) => {
          await page.goto(`${BASE_URL}/docs`, { waitUntil: "networkidle" });
          await ensureEnglish(page);
          await page.waitForTimeout(1500);

          const healthTab = page.locator("[role='tab']", { hasText: /^Health/ }).first();
          await clickLocator(page, healthTab, 1400);

          const sloTab = page.locator("[role='tab']", { hasText: /SLO & Telemetry/ }).first();
          await clickLocator(page, sloTab, 1400);

          const allTab = page.locator("[role='tab']", { hasText: /All Endpoints/ }).first();
          await clickLocator(page, allTab, 1200);

          const searchInput = page.locator("input[placeholder*='Search']").first();
          await clickLocator(page, searchInput, 400);
          await searchInput.fill("healthz");
          await page.waitForTimeout(1400);

          const tryBtn = page.locator("button", { hasText: /Try Live/ }).first();
          const box = await clickLocator(page, tryBtn, 2200);
          addZoom(box ? { x: Math.max(200, box.x - 450), y: box.y, w: 900, h: 360 } : null, 5.0, 1.45);
          await page.waitForTimeout(4500);
        }
      )
    );

    // Scene 3: Login & Role Selection (/login)
    manifest.push(
      await recordScene(
        browser,
        "03-login",
        "Authentication & Role Entry (/login)",
        [
          { startSec: 0, endSec: 10, text: "Authenticate via Credentials, GitHub/GitLab Token, or Quick Demo Roles." },
          { startSec: 10, endSec: 20, text: "Signing in as SRE to enter the live Operations Command Center." },
        ],
        async ({ page, addZoom }) => {
          await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
          await ensureEnglish(page);
          await page.waitForTimeout(1400);

          const gitTab = page.locator("[role='tab']", { hasText: /Git/i }).first();
          if (await gitTab.count()) {
            await clickLocator(page, gitTab, 1600);
          }

          const credTab = page.locator("[role='tab']", { hasText: /Credentials|Password/i }).first();
          if (await credTab.count()) {
            await clickLocator(page, credTab, 1200);
          }

          const sreBtn = page.locator("button", { hasText: /SRE/ }).first();
          const box = await moveToLocator(page, sreBtn);
          addZoom(box ? { x: box.x, y: box.y - 60, w: 480, h: 320 } : null, 4.0, 1.4);
          await page.waitForTimeout(2000);
          await clickLocator(page, sreBtn, 2500);
        }
      )
    );

    // Scene 4: Command Center Overview (/dashboard)
    manifest.push(
      await recordScene(
        browser,
        "04-overview",
        "Command Center Overview (/dashboard)",
        [
          { startSec: 0, endSec: 15, text: "Command Center Overview: ReUI Sparkline KPIs, Radial Gauges, and Live Incident Status." },
          { startSec: 15, endSec: 30, text: "Real-time burn rate, error budget consumption, and active remediation state." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);
          await page.waitForTimeout(1500);

          const firstCard = page.locator("main [data-slot='card'], main .rounded-xl").first();
          const box = await moveToLocator(page, firstCard);
          addZoom(box ? { x: box.x + 250, y: box.y + 80, w: 900, h: 420 } : null, 5.5, 1.35);
          await page.waitForTimeout(4500);

          await page.evaluate(() => window.scrollBy({ top: 450, behavior: "smooth" }));
          await page.waitForTimeout(3500);

          const tableRow = page.locator("main table tbody tr").first();
          if (await tableRow.count()) {
            await moveToLocator(page, tableRow);
            await page.waitForTimeout(2500);
          }
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
          await page.waitForTimeout(2000);
        }
      )
    );

    // Scene 5: SLI & Error Budget (/sli)
    manifest.push(
      await recordScene(
        browser,
        "05-sli",
        "SLI & Error Budget Breakdown (/sli)",
        [
          { startSec: 0, endSec: 13, text: "SLI & Error Budget: Multi-window burn rate arithmetic (14.2% error, 142x burn)." },
          { startSec: 13, endSec: 25, text: "Exclusions automatically filter health probes, client 4xx, and retry amplification." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);
          await clickSidebarNav(page, /SLI/i);
          await page.waitForTimeout(2000);

          const mainArea = page.locator("main").first();
          const box = await moveToLocator(page, mainArea);
          addZoom(box ? { x: box.x + 300, y: box.y + 180, w: 850, h: 420 } : null, 5.5, 1.4);
          await page.waitForTimeout(4000);

          await page.evaluate(() => window.scrollBy({ top: 480, behavior: "smooth" }));
          await page.waitForTimeout(5000);
        }
      )
    );

    // Scene 6: Root Cause Attribution (/attribution)
    manifest.push(
      await recordScene(
        browser,
        "06-attribution",
        "Root Cause Attribution & Blast Radius (/attribution)",
        [
          { startSec: 0, endSec: 13, text: "Root Cause Attribution correlates telemetry spikes with recent GitOps & mesh changes." },
          { startSec: 13, endSec: 25, text: "Pinpoints DestinationRule/ledger-service with blast radius and trace evidence." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);
          await clickSidebarNav(page, /Attribution/i);
          await page.waitForTimeout(2000);

          const card = page.locator("main [data-slot='card']").first();
          const box = await moveToLocator(page, card);
          addZoom(box, 5.5, 1.4);
          await page.waitForTimeout(4500);

          await page.evaluate(() => window.scrollBy({ top: 420, behavior: "smooth" }));
          await page.waitForTimeout(4500);
        }
      )
    );

    // Scene 7: 4-Step Recovery Ladder & Safety Chain (/recovery)
    manifest.push(
      await recordScene(
        browser,
        "07-recovery",
        "4-Step Recovery Ladder & Safety Chain (/recovery)",
        [
          { startSec: 0, endSec: 15, text: "Safety Chain blocks unsafe edits during recent human deploys (<30m) or GitOps drift." },
          { startSec: 15, endSec: 30, text: "4-Step Recovery Ladder enforces Propose, Approve, Execute, Verify, and Close." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);
          await clickSidebarNav(page, /Recovery/i);
          await page.waitForTimeout(2000);

          const ladderCard = page.locator("main [data-slot='card']").first();
          const box = await moveToLocator(page, ladderCard);
          addZoom(box, 6.0, 1.4);
          await page.waitForTimeout(5000);

          await page.evaluate(() => window.scrollBy({ top: 480, behavior: "smooth" }));
          await page.waitForTimeout(5000);
        }
      )
    );

    // Scene 8: Autonomous AI Agent, Guardrails & Kill Switch (/agent)
    manifest.push(
      await recordScene(
        browser,
        "08-agent",
        "AI Agent, 5-Layer Guardrails & Kill Switch (/agent)",
        [
          { startSec: 0, endSec: 15, text: "Autonomous AI Agent runs inside 5 strict guardrails: Input, Tool, Output, Policy, Budget." },
          { startSec: 15, endSec: 30, text: "Full Trajectory Viewer auditability plus instant Global Kill Switch override." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);
          await clickSidebarNav(page, /Agent/i);
          await page.waitForTimeout(2000);

          const guardrailCard = page.locator("main [data-slot='card']").first();
          const box = await moveToLocator(page, guardrailCard);
          addZoom(box, 5.5, 1.4);
          await page.waitForTimeout(5000);

          await page.evaluate(() => window.scrollBy({ top: 500, behavior: "smooth" }));
          await page.waitForTimeout(5000);
        }
      )
    );

    // Scene 9: Workers, Live SSE Logs & Observability
    manifest.push(
      await recordScene(
        browser,
        "09-workers-logs-obs",
        "Durable Workers, Live Logs & Observability",
        [
          { startSec: 0, endSec: 10, text: "Durable Outbox Workers ensure idempotent background execution and crash recovery." },
          { startSec: 10, endSec: 20, text: "Real-time SSE Log Stream with severity filtering and structured payload inspector." },
          { startSec: 20, endSec: 30, text: "Observability tracks service health and OTel/LLM circuit-breaker fallbacks." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);

          await clickSidebarNav(page, /Workers/i);
          await page.waitForTimeout(4000);

          await clickSidebarNav(page, /Logs/i);
          await page.waitForTimeout(2500);
          const logRow = page.locator("main table tbody tr, main [role='row']").nth(1);
          if (await logRow.count()) {
            const box = await clickLocator(page, logRow, 2200);
            addZoom(box, 4.5, 1.35);
            await page.keyboard.press("Escape");
            await page.waitForTimeout(800);
          }

          await clickSidebarNav(page, /Observability/i);
          await page.waitForTimeout(4500);
        }
      )
    );

    // Scene 10: PIR & Alerts Config (/pir, /alerts)
    manifest.push(
      await recordScene(
        browser,
        "10-pir-alerts",
        "Post-Incident Review & Alerts Config (/pir, /alerts)",
        [
          { startSec: 0, endSec: 10, text: "Post-Incident Review (PIR) maintains an immutable timeline and learning audit trail." },
          { startSec: 10, endSec: 20, text: "Alerts & SLO Config manages burn-rate thresholds, exclusions, and alert history." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);

          await clickSidebarNav(page, /PIR/i);
          const pirCard = page.locator("main [data-slot='card']").first();
          const box = await moveToLocator(page, pirCard);
          addZoom(box, 4.5, 1.35);
          await page.waitForTimeout(4500);

          await clickSidebarNav(page, /Alerts/i);
          await page.waitForTimeout(4500);
        }
      )
    );

    // Scene 11: All 4 Roles One-by-One (/profile + Role Switcher)
    manifest.push(
      await recordScene(
        browser,
        "11-roles-profile",
        "All 4 Roles One-by-One & Permissions (/profile)",
        [
          { startSec: 0, endSec: 10, text: "Role 1 (SRE): 11 views — proposes, executes, verifies, and controls Kill Switch." },
          { startSec: 10, endSec: 18, text: "Role 2 (Platform Lead): Full 11 views + incident:approve & slo:configure rights." },
          { startSec: 18, endSec: 24, text: "Role 3 (Service Owner): Sidebar scopes to 7 service-owner views & approvals." },
          { startSec: 24, endSec: 32, text: "Role 4 (Engineering Manager): 6 executive views + escalation & Kill Switch." },
        ],
        async ({ page, addZoom }) => {
          await loginAsQuickRole(page, /SRE/);
          await clickSidebarNav(page, /Profile/i);
          await page.waitForTimeout(2200);

          const openProfileSwitcher = async (roleRegex: RegExp) => {
            const trigger = page.locator("header button[aria-label='Profile'], header button[aria-label='প্রোফাইল']").first();
            await clickLocator(page, trigger, 500);
            const roleSubTrigger = page.locator("[role='menuitem']", { hasText: /Role|রোল/i }).first();
            await clickLocator(page, roleSubTrigger, 500);
            const item = page.locator("[role='menuitemradio'], [role='menuitem']", { hasText: roleRegex }).first();
            await clickLocator(page, item, 2200);
          };

          const sidebarBox = await moveToLocator(page, page.locator("aside").first());
          addZoom(sidebarBox ? { x: 0, y: 120, w: 320, h: 720 } : null, 6.0, 1.35);

          await openProfileSwitcher(/Platform Engineer/i);
          await page.waitForTimeout(2800);

          await openProfileSwitcher(/Service Owner/i);
          await page.waitForTimeout(3200);

          await openProfileSwitcher(/^Manager$/i);
          await page.waitForTimeout(3500);
        }
      )
    );
  } finally {
    await browser.close();
  }

  const manifestPath = join(CLIPS_DIR, "manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  const totalSec = manifest.reduce((acc, m) => acc + m.durationSec, 0);
  console.log(`\n🎉 Recorded ${manifest.length} scenes (~${totalSec.toFixed(1)}s total). Manifest: ${manifestPath}`);
}

main().catch((err) => {
  console.error("❌ Video recording failed:", err);
  process.exit(1);
});
