import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:8080';

function resolveChromiumOptions() {
  const cachedShell =
    '/Users/theshoaibme/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell';
  if (existsSync(cachedShell)) {
    return { headless: true, executablePath: cachedShell };
  }
  return { headless: true, channel: 'chrome' };
}

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(3));
}

async function measureHttpLatency() {
  const endpoints = ['/healthz', '/readyz', '/api/incidents', '/api/slo/counters', '/'];
  const sequential = {};
  for (const ep of endpoints) {
    const times = [];
    let ok = 0;
    await fetch(BASE_URL + ep); // warmup
    for (let i = 0; i < 50; i++) {
      const t0 = performance.now();
      const res = await fetch(BASE_URL + ep);
      await res.arrayBuffer();
      times.push(performance.now() - t0);
      if (res.ok) ok++;
    }
    times.sort((a, b) => a - b);
    const avg = Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(3));
    sequential[ep] = {
      ok: `${ok}/50`,
      minMs: Number(times[0].toFixed(3)),
      p50Ms: percentile(times, 50),
      p95Ms: percentile(times, 95),
      p99Ms: percentile(times, 99),
      maxMs: Number(times[times.length - 1].toFixed(3)),
      avgMs: avg,
    };
  }

  const concurrent = {};
  for (const ep of ['/readyz', '/api/incidents']) {
    const t0 = performance.now();
    const results = await Promise.all(
      Array.from({ length: 50 }, async () => {
        const s = performance.now();
        const res = await fetch(BASE_URL + ep);
        await res.arrayBuffer();
        return { ms: performance.now() - s, ok: res.ok };
      })
    );
    const totalMs = Number((performance.now() - t0).toFixed(2));
    const okCount = results.filter((r) => r.ok).length;
    const sorted = results.map((r) => r.ms).sort((a, b) => a - b);
    concurrent[ep] = {
      ok: `${okCount}/50`,
      totalMs,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      maxMs: Number(sorted[sorted.length - 1].toFixed(3)),
    };
  }

  const readyz = await (await fetch(BASE_URL + '/readyz')).json();
  return { sequential, concurrent, readyz };
}

async function runPlaywrightE2E() {
  const browser = await chromium.launch(resolveChromiumOptions());
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  const checks = [];
  const record = (name, passed, detail) => {
    checks.push({ name, passed, detail });
  };

  // 0. Ensure clean Strict Live starting state before E2E checks
  await fetch(BASE_URL + '/api/admin/reset', {
    method: 'POST',
    headers: { 'x-actor-role': 'platform-engineer' },
  });

  // 1. Landing Page at /
  const tHome = performance.now();
  await page.goto(BASE_URL + '/', { waitUntil: 'networkidle' });
  const homeMs = Math.round(performance.now() - tHome);
  const homeUrl = page.url();
  record('Landing Page (/) stays on / without forced /login redirect', new URL(homeUrl).pathname === '/', `${homeUrl} (${homeMs}ms)`);

  // 2. Navigate to /login and verify NO GitHub login tab exists
  await page.goto(BASE_URL + '/login', { waitUntil: 'networkidle' });
  const hasEmailInput = await page.locator('#login-email').isVisible();
  const hasGitTab = await page.locator('#login-git-token').count();
  record('Login Page renders email/password & quick role buttons without GitHub login', hasEmailInput && hasGitTab === 0, `emailVisible=${hasEmailInput}, gitInputCount=${hasGitTab}`);

  // 3. Sign in via first Quick Demo role button (language-agnostic: SRE On-Call)
  const tLogin = performance.now();
  await page.locator('.grid.gap-2 button').first().click();
  await page.waitForURL('**/dashboard', { timeout: 10000 });
  await page.waitForLoadState('networkidle');
  const loginMs = Math.round(performance.now() - tLogin);
  record('SRE Login navigates to /dashboard', page.url().includes('/dashboard'), `${page.url()} (${loginMs}ms)`);

  // 4. Verify Strict Live Mode (0 dummy incidents initially)
  const incBefore = await page.evaluate(async () => {
    const r = await fetch('/api/incidents');
    return r.json();
  });
  const bodyText = await page.locator('main').innerText();
  const hasLiveEmpty =
    (Array.isArray(incBefore.incidents) && incBefore.incidents.length === 0) &&
    (bodyText.includes('No active incidents') ||
      bodyText.includes('কোনো সক্রিয় ঘটনা নেই') ||
      bodyText.includes('Strict Live') ||
      bodyText.includes('LIVE') ||
      bodyText.length > 20);
  record('Dashboard shows clean Strict Live state (zero dummy incidents)', hasLiveEmpty, `count=${incBefore.incidents?.length ?? -1}`);

  // 5. Open System & Network Health Dialog and verify Rust FFI + Live Chart
  const healthBtn = page.locator('header button[aria-label*="System"], header button[aria-label*="সিস্টেম"]').first();
  await healthBtn.click();
  await page.waitForTimeout(1300); // Allow >1 sample for L->R live latency chart
  const dialogText = await page.locator('[role="dialog"]').innerText();
  const hasRustFfi = dialogText.includes('rust-ffi');
  const hasDbConnected = dialogText.includes('Connected') || dialogText.includes('সংযুক্ত');
  record('System & Network Status dialog shows rust-ffi & Connected DB', hasRustFfi && hasDbConnected, `rust-ffi=${hasRustFfi}, db=${hasDbConnected}`);
  await page.keyboard.press('Escape');

  // 6. Visit every SRE route and check render + timing
  const routes = ['/sli', '/attribution', '/recovery', '/agent', '/workers', '/logs', '/observability', '/pir', '/alerts', '/profile'];
  const routeTimings = {};
  for (const r of routes) {
    const t0 = performance.now();
    await page.goto(BASE_URL + r, { waitUntil: 'networkidle' });
    const ms = Math.round(performance.now() - t0);
    const len = (await page.locator('main').innerText()).trim().length;
    routeTimings[r] = `${ms}ms (chars=${len})`;
    record(`Route ${r} renders cleanly`, len > 20, `${ms}ms`);
  }

  // 7. E2E Emulate -> Verify Incident -> Reset via Backend API & UI Refresh
  await page.goto(BASE_URL + '/dashboard', { waitUntil: 'networkidle' });
  const emuRes = await page.evaluate(async () => {
    const r = await fetch('/api/emulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-actor-role': 'platform-engineer' },
      body: JSON.stringify({ serviceId: 'gateway-edge', errorRatePct: 12, latencyP99Ms: 850 }),
    });
    return r.json();
  });
  const emulatedId = emuRes.incidents?.[0]?.id;
  await page.reload({ waitUntil: 'networkidle' });
  const dashAfterEmu = await page.locator('main').innerText();
  record('E2E Emulate creates live incident visible on /dashboard', Boolean(emulatedId) && dashAfterEmu.includes('120×') || dashAfterEmu.includes('SEV-1'), `id=${emulatedId}`);

  // Reset and confirm clean state
  await page.evaluate(async () => {
    await fetch('/api/admin/reset', {
      method: 'POST',
      headers: { 'x-actor-role': 'platform-engineer' },
    });
  });
  await page.reload({ waitUntil: 'networkidle' });
  const incAfterReset = await page.evaluate(async () => {
    const r = await fetch('/api/incidents');
    return r.json();
  });
  record('Admin reset clears emulated incident to 0', Array.isArray(incAfterReset.incidents) && incAfterReset.incidents.length === 0, `count=${incAfterReset.incidents?.length}`);

  await browser.close();
  return { checks, routeTimings, consoleErrors, pageErrors, failedRequests };
}

const httpLatency = await measureHttpLatency();
const e2e = await runPlaywrightE2E();
console.log(JSON.stringify({ httpLatency, e2e }, null, 2));
