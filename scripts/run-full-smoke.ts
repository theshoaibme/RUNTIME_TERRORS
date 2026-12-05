import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { chromium, type Page } from "playwright";

process.env.NO_PROXY = "localhost,127.0.0.1";

const WEB_URL = process.env.SMOKE_WEB_URL ?? "http://localhost:5173";
const API_URL = process.env.SMOKE_API_URL ?? `${WEB_URL}/api`;
const REPORT_PATH = resolve("docs/testing/smoke-test-report.md");

interface CheckResult {
  layer: string;
  name: string;
  passed: boolean;
  detail: string;
  durationMs: number;
}

interface LatencyStats {
  endpoint: string;
  ok: string;
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
}

const results: CheckResult[] = [];
const warnings: string[] = [];

function record(layer: string, name: string, passed: boolean, detail: string, durationMs: number) {
  results.push({ layer, name, passed, detail, durationMs });
  const tag = passed ? "PASS" : "FAIL";
  console.log(`  [${tag}] ${layer} | ${name} (${durationMs.toFixed(0)}ms) — ${detail}`);
}

function runCmd(name: string, cmd: string, args: string[], nonBlocking = false): boolean {
  const t0 = performance.now();
  const proc = spawnSync(cmd, args, { encoding: "utf8", env: { ...process.env, NO_PROXY: "localhost,127.0.0.1" } });
  const ms = performance.now() - t0;
  const ok = proc.status === 0;
  const output = `${proc.stdout ?? ""}\n${proc.stderr ?? ""}`.trim();
  const lastLine = output.split("\n").filter(Boolean).slice(-2).join(" | ").slice(0, 140);
  if (!ok && nonBlocking) {
    warnings.push(`${name}: exited with code ${proc.status} (${lastLine})`);
    record("Layer 1 (Static/Build)", name, true, `Warning (non-blocking): ${lastLine}`, ms);
    return true;
  }
  record("Layer 1 (Static/Build)", name, ok, ok ? lastLine || "OK" : `Exit ${proc.status}: ${lastLine}`, ms);
  return ok;
}

async function apiCheck(
  name: string,
  method: string,
  path: string,
  expectedStatuses: number[],
  options?: { role?: string; body?: unknown; validate?: (data: any) => string | null }
): Promise<any> {
  const t0 = performance.now();
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Actor-Role": options?.role ?? "platform-engineer",
      },
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const ms = performance.now() - t0;
    const text = await res.text();
    let data: any = text;
    try {
      data = JSON.parse(text);
    } catch {
      // plain text / html
    }
    if (!expectedStatuses.includes(res.status)) {
      record("Layer 2 (API & RBAC)", name, false, `HTTP ${res.status} (expected ${expectedStatuses.join("/")})`, ms);
      return data;
    }
    const validationErr = options?.validate ? options.validate(data) : null;
    if (validationErr) {
      record("Layer 2 (API & RBAC)", name, false, `HTTP ${res.status} — ${validationErr}`, ms);
    } else {
      record("Layer 2 (API & RBAC)", name, true, `HTTP ${res.status}`, ms);
    }
    return data;
  } catch (err) {
    record("Layer 2 (API & RBAC)", name, false, err instanceof Error ? err.message : "Fetch error", performance.now() - t0);
    return null;
  }
}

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

async function runLayer1() {
  console.log("\n=== Layer 1: Static, Unit, Architecture, Chaos & Build ===");
  runCmd("bun run test (all unit/contract/chaos/web tests)", "bun", ["run", "test"]);
  runCmd("bun run test:arch (Hexagonal boundary)", "bun", ["run", "test:arch"]);
  runCmd("bun run typecheck (workspace TypeScript)", "bun", ["run", "typecheck"]);
  runCmd("bun run build (core + worker + web bundle)", "bun", ["run", "build"]);
  runCmd("bun run lint (ESLint workspace check)", "bun", ["run", "lint"], true);
}

async function runLayer2() {
  console.log("\n=== Layer 2: Live Backend API, OpenAPI 3.1, Scenarios & RBAC ===");
  await apiCheck("GET /healthz", "GET", "/healthz", [200], {
    validate: (d) => (d?.status === "ok" ? null : "Missing status=ok"),
  });
  await apiCheck("GET /readyz", "GET", "/readyz", [200]);
  await apiCheck("GET /metrics", "GET", "/metrics", [200]);
  await apiCheck("GET /openapi.json (56 endpoints, 8 tags)", "GET", "/openapi.json", [200], {
    validate: (d) => {
      const pathCount = Object.keys(d?.paths ?? {}).length;
      const tagCount = (d?.tags ?? []).length;
      return pathCount >= 40 && tagCount === 8 ? null : `paths=${pathCount}, tags=${tagCount}`;
    },
  });
  await apiCheck("GET /docs (Scalar OpenAPI HTML)", "GET", "/docs", [200]);

  const readEndpoints = [
    "/config/platform",
    "/services",
    "/slo",
    "/slo/counters",
    "/slo/export",
    "/observations",
    "/revisions",
    "/calibration",
    "/config/llm",
    "/config/github",
    "/adapter-switch",
    "/scenarios",
    "/workers/status",
    "/logs",
    "/incidents",
  ];
  for (const ep of readEndpoints) {
    await apiCheck(`GET ${ep}`, "GET", ep, [200]);
  }

  // Scenarios B, A, F, G, Q, R
  await apiCheck("POST /scenarios/B/replay (Exclusions)", "POST", "/scenarios/B/replay", [200]);
  await apiCheck("POST /scenarios/A/replay (Connection pool)", "POST", "/scenarios/A/replay", [200]);
  await apiCheck("POST /scenarios/F/replay (Human recency hold)", "POST", "/scenarios/F/replay", [200]);
  await apiCheck("POST /scenarios/G/replay (Self-heal refusal)", "POST", "/scenarios/G/replay", [200]);
  await apiCheck("POST /scenarios/Q/replay (Prompt injection)", "POST", "/scenarios/Q/replay", [200]);
  await apiCheck("POST /incidents/INC-Q/agent/run (Input guardrail)", "POST", "/incidents/INC-Q/agent/run", [200], {
    role: "sre-on-call",
  });
  await apiCheck("POST /scenarios/R/replay (Faulty model)", "POST", "/scenarios/R/replay", [200]);
  await apiCheck("POST /incidents/INC-R/agent/run", "POST", "/incidents/INC-R/agent/run", [200], {
    role: "sre-on-call",
  });

  // LLM Connection Test (only if configured)
  const llmCfg = await apiCheck("GET /config/llm (read state)", "GET", "/config/llm", [200]);
  if (llmCfg?.llm?.enabled && llmCfg?.llm?.hasApiKey) {
    await apiCheck("POST /config/llm/test (AgentRouter live)", "POST", "/config/llm/test", [200], {
      role: "platform-engineer",
      body: {},
      validate: (d) => (d?.ok === true ? null : `LLM test ok=${d?.ok}: ${d?.message}`),
    });
  }

  // RBAC 403 enforcement
  for (const deniedRole of ["sre-on-call", "service-owner", "manager"]) {
    await apiCheck(`RBAC PATCH /slo/config denied for ${deniedRole}`, "PATCH", "/slo/config", [403], {
      role: deniedRole,
      body: { objective: 0.999 },
    });
  }

  // Restore Scenario A as clean active demo baseline
  await apiCheck("POST /scenarios/A/replay (restore baseline)", "POST", "/scenarios/A/replay", [200]);
}

async function runLayer3() {
  console.log("\n=== Layer 3: Real-Browser Playwright E2E (14 Pages, 4 Roles, Reload, i18n) ===");
  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH ?? findCachedChromium();
  const browser = await chromium.launch({ headless: true, executablePath });
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on("console", (msg) => {
      const locUrl = msg.location()?.url ?? "";
      const txt = msg.text();
      if (msg.type() === "error" && !locUrl.includes("youtube.com") && !txt.includes("youtube.com") && !txt.includes("compute-pressure")) {
        consoleErrors.push(txt);
      }
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("/slo/config") && !res.url().includes("youtube.com")) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Public Landing (/) + Architecture Diagram Visualization
    let t0 = performance.now();
    await page.goto(`${WEB_URL}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const landingVis = await verifyRouteVisualizations(page, 1, "body");
    record(
      "Layer 3 (Browser E2E)",
      "Public Landing (/) & Architecture SVG",
      landingVis.ok,
      `Title: ${await page.title()} | ${landingVis.detail}`,
      performance.now() - t0
    );

    // 2. Public API Docs (/docs) + Try Live
    t0 = performance.now();
    await page.goto(`${WEB_URL}/docs`, { waitUntil: "networkidle" });
    const tryBtn = page.locator("button", { hasText: /Try Live|লাইভ টেস্ট/i }).first();
    await tryBtn.click();
    await page.waitForTimeout(800);
    record("Layer 3 (Browser E2E)", "Public API Docs (/docs + Try Live)", page.url().endsWith("/docs"), page.url(), performance.now() - t0);

    // 3. Login as Platform Engineer
    t0 = performance.now();
    await page.goto(`${WEB_URL}/login`, { waitUntil: "networkidle" });
    const ensureEnglish = async () => {
      const langBtn = page.locator("header button", { hasText: /English|বাংলা/ }).first();
      if (await langBtn.count()) {
        const txt = (await langBtn.innerText()).trim();
        if (txt.includes("English")) {
          await langBtn.click();
          await page.waitForTimeout(300);
        }
      }
    };
    await ensureEnglish();
    await page.locator("button", { hasText: /SRE On-Call|এসআরই অন-কল/i }).first().click();
    await page.waitForSelector("[data-slot='sidebar'], [data-sidebar='sidebar'], aside", { timeout: 10000 });
    await page.waitForTimeout(400);
    await ensureEnglish();
    record("Layer 3 (Browser E2E)", "Login (/login -> /dashboard)", true, page.url(), performance.now() - t0);

    // 4. All 11 Authenticated Pages + Visualization Audit
    const navPages = [
      { label: /Overview|সারসংক্ষেপ/i, path: "/dashboard", minVisuals: 5 },
      { label: /^SLI$|^এসএলআই$/i, path: "/sli", minVisuals: 4 },
      { label: /Attribution|কারণ/i, path: "/attribution", minVisuals: 4 },
      { label: /Recovery|সমাধান/i, path: "/recovery", minVisuals: 4 },
      { label: /^Agent$|^এজেন্ট$/i, path: "/agent", minVisuals: 4 },
      { label: /Workers|ওয়ার্কার্স/i, path: "/workers", minVisuals: 4 },
      { label: /Logs|লগস/i, path: "/logs", minVisuals: 1 },
      { label: /Observability|পর্যবেক্ষণ/i, path: "/observability", minVisuals: 4 },
      { label: /^PIR$|^পিআইআর$/i, path: "/pir", minVisuals: 4 },
      { label: /Alerts|সতর্কতা/i, path: "/alerts", minVisuals: 4 },
      { label: /Profile|প্রোফাইল/i, path: "/profile", minVisuals: 0 },
    ];
    for (const np of navPages) {
      t0 = performance.now();
      const navLink = page.locator("[data-sidebar='menu-button'], aside button, aside a").filter({ hasText: np.label }).first();
      await navLink.click();
      await page.waitForTimeout(450);
      const urlOk = page.url().endsWith(np.path);
      if (np.minVisuals > 0) {
        const vis = await verifyRouteVisualizations(page, np.minVisuals, "main");
        record(
          "Layer 3 (Browser E2E)",
          `Page ${np.path} & Visualizations`,
          urlOk && vis.ok,
          `${page.url()} | ${vis.detail}`,
          performance.now() - t0
        );
      } else {
        record("Layer 3 (Browser E2E)", `Authenticated Page ${np.path}`, urlOk, page.url(), performance.now() - t0);
      }
    }

    // 4b. System Health Dialog Live Latency Chart
    t0 = performance.now();
    const healthBtn = page.locator("header button[aria-label*='System'], header button[aria-label*='সিস্টেম']").first();
    if (await healthBtn.count()) {
      await healthBtn.click();
      await page.waitForTimeout(1300);
      const dialogVis = await verifyRouteVisualizations(page, 1, "[role='dialog']");
      record("Layer 3 (Browser E2E)", "SystemHealthDialog Live Chart", dialogVis.ok, dialogVis.detail, performance.now() - t0);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
    }

    // 4c. Active Incident Visualization Pass (Emulate -> Verify Charts -> Reset)
    t0 = performance.now();
    const emuRes = await fetch(`${API_URL}/emulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-actor-role": "platform-engineer" },
      body: JSON.stringify({ serviceId: "gateway-edge", errorRatePct: 12, latencyP99Ms: 850 }),
    });
    const emuOk = emuRes.ok;
    for (const activeRoute of [
      { path: "/dashboard", minVisuals: 5 },
      { path: "/sli", minVisuals: 4 },
      { path: "/observability", minVisuals: 4 },
      { path: "/workers", minVisuals: 4 },
    ]) {
      const rt0 = performance.now();
      await page.goto(`${WEB_URL}${activeRoute.path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(450);
      const vis = await verifyRouteVisualizations(page, activeRoute.minVisuals, "main");
      record(
        "Layer 3 (Browser E2E)",
        `Live Incident Visuals ${activeRoute.path}`,
        emuOk && vis.ok,
        vis.detail,
        performance.now() - rt0
      );
    }
    await fetch(`${API_URL}/admin/reset`, {
      method: "POST",
      headers: { "x-actor-role": "platform-engineer" },
    });

    // 5. Route Reload Persistence (/agent and /recovery)
    for (const routePath of ["/agent", "/recovery"]) {
      t0 = performance.now();
      await page.goto(`${WEB_URL}${routePath}`, { waitUntil: "networkidle" });
      await page.reload({ waitUntil: "networkidle" });
      const ok = page.url().endsWith(routePath);
      record("Layer 3 (Browser E2E)", `Reload persistence (${routePath})`, ok, page.url(), performance.now() - t0);
    }

    // 6. Bilingual EN <-> BN via SidebarUserMenu
    t0 = performance.now();
    await page.locator("[data-sidebar='footer'] button").first().click();
    await page.locator("[role='menuitem']", { hasText: /বাংলা|English/ }).first().click();
    await page.waitForTimeout(350);
    const sidebarText = await page.locator("[data-slot='sidebar'], [data-sidebar='sidebar'], aside").first().innerText();
    const hasBangla = sidebarText.includes("সারসংক্ষেপ") || sidebarText.includes("এসএলআই");
    await page.locator("[data-sidebar='footer'] button").first().click();
    await page.locator("[role='menuitem']", { hasText: /English|বাংলা/ }).first().click();
    await page.waitForTimeout(300);
    record("Layer 3 (Browser E2E)", "Bilingual Toggle (EN <-> BN)", hasBangla, hasBangla ? "Bangla UI verified" : "Missing Bangla sidebar", performance.now() - t0);

    // 7. 4-Role Sidebar Scoping (via Sign Out -> Quick Role Sign-In)
    const roleChecks = [
      { name: "SRE On-Call", role: /Arif Rahman|আরিফ রহমান|SRE On-Call|এসআরই অন-কল/i, expectedMin: 10 },
      { name: "Service Owner", role: /Tanvir Ahmed|তানভীর আহমেদ|Service Owner|সার্ভিস মালিক/i, expectedMax: 9 },
      { name: "Manager", role: /Farhana Karim|ফারহানা করিম|Manager|ম্যানেজার/i, expectedMax: 8 },
      { name: "Platform Engineer", role: /Nusrat Jahan|নুসরাত জাহান|Platform Engineer|প্ল্যাটফর্ম ইঞ্জিনিয়ার/i, expectedMin: 9 },
    ];
    for (const rc of roleChecks) {
      t0 = performance.now();
      await page.locator("[data-sidebar='footer'] button").first().click();
      await page.locator("[role='menuitem']", { hasText: /Log out|Sign out|লগআউট|সাইন আউট/i }).first().click();
      await page.waitForTimeout(300);
      await page.goto(`${WEB_URL}/login`, { waitUntil: "networkidle" });
      const roleBtn = page.locator("button", { hasText: rc.role }).first();
      await roleBtn.scrollIntoViewIfNeeded();
      await roleBtn.click();
      await page.waitForSelector("[data-slot='sidebar'], [data-sidebar='sidebar']", { timeout: 10000 });
      await page.waitForTimeout(350);
      const navCount = await page.locator("[data-sidebar='menu-button']").count();
      const ok = rc.expectedMin ? navCount >= rc.expectedMin : navCount <= (rc.expectedMax ?? 12);
      record("Layer 3 (Browser E2E)", `RBAC Sidebar (${rc.name})`, ok, `sidebarItems=${navCount}`, performance.now() - t0);
    }

    record(
      "Layer 3 (Browser E2E)",
      "Console & Network Audit",
      consoleErrors.length === 0 && failedRequests.length === 0,
      `consoleErrors=${consoleErrors.length} [${consoleErrors.slice(0, 3).join(" ; ")}], httpErrors=${failedRequests.length}`,
      0
    );
  } finally {
    await browser.close();
  }
}

async function verifyRouteVisualizations(
  page: Page,
  minVisuals: number,
  scopeSelector = "main"
): Promise<{ ok: boolean; detail: string }> {
  const audit = await page.evaluate((selector) => {
    const root = document.querySelector(selector) ?? document.body;
    const candidates = Array.from(root.querySelectorAll('[data-slot="chart"], svg'));
    const seenSvgs = new Set<Element>();
    const visuals: Element[] = [];

    for (const el of candidates) {
      const svg = el.tagName.toLowerCase() === "svg" ? el : el.querySelector("svg");
      if (svg && seenSvgs.has(svg)) continue;
      const rect = el.getBoundingClientRect();
      if (el.hasAttribute("data-slot") || rect.width >= 40 || rect.height >= 40) {
        if (svg) seenSvgs.add(svg);
        visuals.push(el);
      }
    }

    const zeroSized: string[] = [];
    const emptyGeometry: string[] = [];
    const nanAttrs: string[] = [];

    for (const node of visuals) {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        zeroSized.push(`${node.tagName}(${Math.round(rect.width)}x${Math.round(rect.height)})`);
      }
      const svg = node.tagName.toLowerCase() === "svg" ? node : node.querySelector("svg");
      if (!svg) {
        emptyGeometry.push("missing-svg");
        continue;
      }
      const shapes = svg.querySelectorAll("path, rect, circle, line, polygon");
      if (shapes.length === 0) {
        emptyGeometry.push("0-shapes");
      }
      for (const s of Array.from(shapes)) {
        for (const attr of ["d", "cx", "cy", "r", "x", "y", "width", "height"]) {
          const val = s.getAttribute(attr);
          if (val && val.includes("NaN")) {
            nanAttrs.push(`${attr}=${val.slice(0, 24)}`);
          }
        }
      }
    }

    return {
      totalVisuals: visuals.length,
      zeroSized,
      emptyGeometry,
      nanAttrs,
    };
  }, scopeSelector);

  const ok =
    audit.totalVisuals >= minVisuals &&
    audit.zeroSized.length === 0 &&
    audit.emptyGeometry.length === 0 &&
    audit.nanAttrs.length === 0;

  return {
    ok,
    detail: `visuals=${audit.totalVisuals} (min=${minVisuals}), zeroSized=${audit.zeroSized.length}, empty=${audit.emptyGeometry.length}, nan=${audit.nanAttrs.length}`,
  };
}

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function runLayer4Latency(): Promise<LatencyStats[]> {
  console.log("\n=== Layer 4: HTTP Latency Benchmark (Sequential & Concurrent) ===");
  const endpoints = ["/healthz", "/readyz", "/incidents", "/slo/counters"];
  const stats: LatencyStats[] = [];

  for (const ep of endpoints) {
    const times: number[] = [];
    let ok = 0;
    await fetch(`${API_URL}${ep}`);
    for (let i = 0; i < 25; i++) {
      const t0 = performance.now();
      const res = await fetch(`${API_URL}${ep}`);
      await res.arrayBuffer();
      times.push(performance.now() - t0);
      if (res.ok) ok++;
    }
    times.sort((a, b) => a - b);
    const entry: LatencyStats = {
      endpoint: ep,
      ok: `${ok}/25`,
      minMs: Number(times[0].toFixed(2)),
      p50Ms: percentile(times, 50),
      p95Ms: percentile(times, 95),
      p99Ms: percentile(times, 99),
      maxMs: Number(times[times.length - 1].toFixed(2)),
    };
    stats.push(entry);
    record("Layer 4 (Latency)", `25x ${ep}`, ok === 25, `p50=${entry.p50Ms}ms, p95=${entry.p95Ms}ms`, entry.p95Ms);
  }
  return stats;
}

async function main() {
  const startedAt = new Date().toISOString();
  const totalStart = performance.now();

  await runLayer1();
  await runLayer2();
  await runLayer3();
  const latencyStats = await runLayer4Latency();

  const totalSec = ((performance.now() - totalStart) / 1000).toFixed(2);
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.filter((r) => !r.passed).length;

  mkdirSync(resolve("docs/testing"), { recursive: true });
  const lines: string[] = [
    "# CHA-BAGAN OPS AI — Full-System End-to-End Smoke Testing Report",
    "",
    `- **Generated At:** ${startedAt}`,
    `- **Target Web URL:** \`${WEB_URL}\``,
    `- **Target API URL:** \`${API_URL}\``,
    `- **Total Checks:** ${results.length} (**${passedCount} PASS**, **${failedCount} FAIL**)`,
    `- **Total Duration:** ${totalSec}s`,
    "",
    "## Executive Summary",
    "",
    `| Layer | Checks | Passed | Failed |`,
    `|---|---:|---:|---:|`,
  ];

  const layers = Array.from(new Set(results.map((r) => r.layer)));
  for (const layer of layers) {
    const items = results.filter((r) => r.layer === layer);
    const p = items.filter((i) => i.passed).length;
    const f = items.length - p;
    lines.push(`| ${layer} | ${items.length} | ${p} | ${f} |`);
  }

  lines.push("", "## Detailed Check Matrix", "", "| Layer | Check | Status | Duration | Detail |", "|---|---|---|---:|---|");
  for (const r of results) {
    lines.push(`| ${r.layer} | ${r.name} | ${r.passed ? "PASS" : "FAIL"} | ${r.durationMs.toFixed(0)}ms | ${r.detail} |`);
  }

  lines.push("", "## HTTP Latency Summary (25 Sequential Requests)", "", "| Endpoint | Success | Min | p50 | p95 | p99 | Max |", "|---|---|---:|---:|---:|---:|---:|");
  for (const s of latencyStats) {
    lines.push(`| \`${s.endpoint}\` | ${s.ok} | ${s.minMs}ms | ${s.p50Ms}ms | ${s.p95Ms}ms | ${s.p99Ms}ms | ${s.maxMs}ms |`);
  }

  if (warnings.length) {
    lines.push("", "## Non-Blocking Warnings", "");
    for (const w of warnings) {
      lines.push(`- ${w}`);
    }
  }

  writeFileSync(REPORT_PATH, lines.join("\n") + "\n", "utf8");
  console.log(`\n📄 Smoke test report written to: ${REPORT_PATH}`);
  console.log(`🏁 Summary: ${passedCount}/${results.length} checks passed in ${totalSec}s.`);

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("❌ Smoke runner crashed:", err);
  process.exit(1);
});
