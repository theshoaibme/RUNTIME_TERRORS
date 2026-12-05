import { isLocale, t, type Locale } from '@cha-bagan/i18n';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import { SCENARIO_CATALOG } from '../../adapters/fixtures/fixture-generator';
import { computeSliMetricsNative, isRustEngineLoaded, probeRustEngineUs } from '../../adapters/slo/rust-slo-bridge';
import { AppError } from '../../application/incident-service';
import type { LogStreamCategory, UnifiedLogRecord } from '../../application/log-stream-bus';
import { computeCalibrationSummary } from '../../domain/agent/bounded-agent';
import { exportOpenSloYaml, exportPrometheusRulesYaml } from '../../domain/slo/burn-rate';
import type { AutonomyLevel, OperatorRole, Severity, SloSystemConfig } from '../../domain/types/services';
import type { AppContainer } from '../container';
import { HotCache } from '../cache/hot-cache';
import { buildOpenApiSpec } from './openapi';

const READ_ONLY_GUARDED_ROUTES: RegExp[] = [
  /^\/incidents\/[^/]+\/plans(\/[^/]+)?$/,
  /^\/incidents\/[^/]+\/(approvals|actions|verification|closure|reopen|self-rollback)$/,
  /^\/incidents\/[^/]+\/agent\/(run|autonomy)$/,
  /^\/emulate$/,
  /^\/workers\/(tick|outbox\/[^/]+\/retry)$/,
];

function isReadOnlyGuarded(method: string, path: string): boolean {
  const upper = method.toUpperCase();
  if (upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS') return false;
  const normalized = path.replace(/^\/api(?=\/)/, '');
  return READ_ONLY_GUARDED_ROUTES.some((pattern) => pattern.test(normalized));
}

function telemetryBudgetPrometheusText(container: AppContainer): string {
  const health = container.getTelemetryHealth();
  const budget = container.getTelemetryBudget();
  if (!health || !budget) return '';
  const lines = [
    '# HELP cha_bagan_telemetry_outbound_queries_total Outbound queries sent to monitored telemetry backends',
    '# TYPE cha_bagan_telemetry_outbound_queries_total counter',
    ...health.paths.map((p) => `cha_bagan_telemetry_outbound_queries_total{path="${p.id}"} ${p.outboundQueries}`),
    '# HELP cha_bagan_telemetry_queries_last_cycle Outbound telemetry queries during the last full analysis cycle',
    '# TYPE cha_bagan_telemetry_queries_last_cycle gauge',
    `cha_bagan_telemetry_queries_last_cycle ${budget.lastCycle?.outboundQueries ?? 0}`,
    '# HELP cha_bagan_telemetry_max_queries_per_cycle Configured cap on outbound telemetry queries per analysis cycle',
    '# TYPE cha_bagan_telemetry_max_queries_per_cycle gauge',
    `cha_bagan_telemetry_max_queries_per_cycle ${budget.maxQueriesPerCycle}`,
    '# HELP cha_bagan_telemetry_queries_last_minute Outbound telemetry queries in the last 60 seconds',
    '# TYPE cha_bagan_telemetry_queries_last_minute gauge',
    `cha_bagan_telemetry_queries_last_minute ${budget.outboundQueriesLastMinute}`,
    '# HELP cha_bagan_telemetry_cache_hits_total Telemetry queries served from cache or coalesced',
    '# TYPE cha_bagan_telemetry_cache_hits_total counter',
    `cha_bagan_telemetry_cache_hits_total ${budget.cacheHits}`,
  ];
  return lines.join('\n') + '\n';
}

function getLocale(header?: string, queryLang?: string): Locale {
  if (isLocale(queryLang)) return queryLang;
  if (header && header.toLowerCase().startsWith('bn')) return 'bn';
  return 'en';
}

export function createHttpApp(container: AppContainer): Hono {
  const app = new Hono();
  const hotCache = new HotCache(container.env.cache);
  const invalidateHotCaches = (broadcast = true) => {
    hotCache.clear();
    if (broadcast) {
      void container.store.publishNotification?.('chabagan_cache_invalidate', container.env.instanceId);
    }
  };
  void container.store
    .subscribeNotifications?.('chabagan_cache_invalidate', (originId) => {
      if (originId !== container.env.instanceId) {
        invalidateHotCaches(false);
      }
    })
    .catch(() => {});

  const allowedOrigins = container.env.corsOrigins;
  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!allowedOrigins || allowedOrigins.length === 0) return origin || '*';
        return allowedOrigins.includes(origin) ? origin : '';
      },
    })
  );
  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    const durationMs = Date.now() - start;
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    container.selfTelemetry.recordHttpRequest(durationMs, c.res.status);
    const method = c.req.method.toUpperCase();
    const path = c.req.path;
    if (
      (method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE') &&
      c.res.status < 400 &&
      !path.endsWith('/test')
    ) {
      invalidateHotCaches();
    }
    if ((method !== 'GET' && method !== 'OPTIONS') || c.res.status >= 400) {
      container.logStreamBus.publish({
        type: 'unified_log',
        entry: {
          id: `HTTP-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          category: 'platform',
          timestamp: new Date().toISOString(),
          level: c.res.status >= 500 ? 'ERROR' : c.res.status >= 400 ? 'WARN' : 'INFO',
          source: container.env.instanceId,
          eventType: 'http_request',
          message: `${method} ${path} -> ${c.res.status} (${durationMs}ms)`,
          details: {
            method,
            path,
            status: c.res.status,
            durationMs,
            role: c.req.header('X-Actor-Role') ?? container.platformConfig.defaultRole,
          },
        },
      });
    }
  });

  app.use('*', async (c, next) => {
    if (!isReadOnlyGuarded(c.req.method, c.req.path) || !container.selfTelemetry.isReadOnly()) {
      return next();
    }
    if (!(await container.refreshReadOnlyState())) return next();
    const locale = getLocale(c.req.header('Accept-Language'), c.req.query('lang'));
    const reasons = container.selfTelemetry.getDegradedReasons(locale);
    return c.json(
      {
        error: 'READ_ONLY_MODE',
        message: t(locale, 'error.readOnlyMode'),
        messageKey: 'error.readOnlyMode',
        detail: reasons.map((r) => r.message).join('; '),
        degradedReasons: reasons,
      },
      503
    );
  });

  app.onError((err, c) => {
    const locale = getLocale(c.req.header('Accept-Language'), c.req.query('lang'));
    if (err instanceof AppError) {
      const translated = err.messageKey
        ? t(locale, err.messageKey, err.params)
        : err.message;
      return c.json(
        {
          error: err.code,
          message: translated,
          messageKey: err.messageKey,
          params: err.params,
          detail: err.detail,
        },
        err.statusCode
      );
    }
    return c.json(
      {
        error: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : t(locale, 'error.internal'),
        messageKey: 'error.internal',
        detail: t(locale, 'error.internalDetail'),
      },
      500
    );
  });

  // Health & Readiness (R17) + Public OpenAPI Docs
  app.get('/openapi.json', (c) => {
    const base = c.req.query('base') || '';
    return c.json(buildOpenApiSpec(base || '/'));
  });

  app.get('/docs', (c) => {
    const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>CHA-BAGAN OPS AI — API Reference</title>
  </head>
  <body>
    <script id="api-reference" data-url="/openapi.json"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>`;
    return c.html(html);
  });

  app.get('/healthz', (c) =>
    c.json({ status: 'ok', instanceId: container.env.instanceId, rustEngine: isRustEngineLoaded() })
  );

  app.get('/readyz', async (c) => {
    const dbOk = await container.store.isHealthy();
    if (!dbOk) {
      return c.json({ status: 'not_ready', db: false, instanceId: container.env.instanceId }, 503);
    }
    const writable = await container.incidentService.remediationGate.probe();
    const rustProbe = probeRustEngineUs();
    const memoryMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
    return c.json({
      status: 'ready',
      db: true,
      writable,
      readOnly: container.selfTelemetry.isReadOnly(),
      telemetryPaths: container.getTelemetryHealth(),
      instanceId: container.env.instanceId,
      adapters: container.getActiveAdapters(),
      rustEngine: rustProbe.loaded,
      rustProbeUs: rustProbe.probeUs,
      uptimeSec: Math.round(process.uptime()),
      memoryMb,
      cache: hotCache.getStats(),
      config: {
        strictLiveMode: container.env.strictLiveMode,
        executionMode: container.env.remediationExecutionMode,
        workerPollMs: container.env.workerPollIntervalMs,
        servicesCount: container.incidentService.getSloConfig().services.length,
      },
    });
  });

  app.get('/metrics', (c) => {
    return c.text(container.selfTelemetry.toPrometheusText() + telemetryBudgetPrometheusText(container), 200, {
      'Content-Type': 'text/plain; version=0.0.4',
    });
  });

  // Core 14 Endpoints + Platform Config
  app.get('/config/platform', async (c) => {
    const killSwitchActive = await container.store.getGlobalKillSwitch();
    return c.json({
      ...container.incidentService.getPlatformConfig(),
      strictLiveMode: container.env.strictLiveMode,
      killSwitchActive,
      objectiveBounds: container.incidentService.getSloConfig().objectiveBounds ?? {
        min: 0.9,
        max: 0.9999,
        step: 0.001,
      },
    });
  });

  app.get('/services', (c) => {
    return c.json({ services: container.incidentService.getSloConfig().services });
  });

  app.get('/slo', async (c) => {
    const { value, status } = await hotCache.getOrLoad('slo:summary', () =>
      container.incidentService.getSloSummary()
    );
    c.header('X-Cache', status);
    return c.json(value);
  });

  app.patch('/slo/config', async (c) => {
    const { role: bodyRole, ...body } = (await c.req.json()) as Partial<SloSystemConfig> & {
      role?: OperatorRole;
    };
    const role = bodyRole ?? c.req.header('X-Actor-Role');
    const updated = await container.incidentService.updateSloConfig(body, role);
    return c.json(updated);
  });

  app.get('/slo/counters', async (c) => {
    const cfg = container.incidentService.getSloConfig();
    const defaultServiceId =
      cfg.defaultServiceId ?? container.platformConfig.defaultServiceId ?? cfg.services[0]?.id;
    const serviceId = c.req.query('service') ?? defaultServiceId;
    const windowMinutes = Number(c.req.query('windowMinutes') ?? 4320);
    const defaultScenario =
      cfg.defaultScenarioId ??
      container.platformConfig.defaultScenarioId ??
      SCENARIO_CATALOG[0]?.id ??
      'A';
    const scenarioId = (c.req.query('scenario') ?? defaultScenario).toUpperCase();
    const cacheKey = `counters:${serviceId}:${scenarioId}:${windowMinutes}`;
    const { value: payload, status } = await hotCache.getOrLoad(cacheKey, async () => {
      const bundle = await container.store.getTelemetryBundle(scenarioId);
    const requestList =
      bundle?.requests && bundle.requests.length > 0
        ? bundle.requests
        : (await container.telemetry.queryRequests({ scenarioId })).requests;

    const minuteMap = new Map<
      string,
      { total: number; failed: number; canary: number; canaryFailed: number; ratelimit: number; retry: number }
    >();
    for (const r of requestList) {
      const min = `${r.timestamp.slice(0, 16)}:00Z`;
      const b = minuteMap.get(min) ?? {
        total: 0,
        failed: 0,
        canary: 0,
        canaryFailed: 0,
        ratelimit: 0,
        retry: 0,
      };
      b.total++;
      if (r.outcome !== '200') b.failed++;
      if (r.is_canary) {
        b.canary++;
        if (r.outcome !== '200') b.canaryFailed++;
      }
      if (r.mesh_rejected || r.outcome === '429') b.ratelimit++;
      if (r.attempt_number > 1) b.retry++;
      minuteMap.set(min, b);
    }

    const sortedMins = Array.from(minuteMap.keys()).sort();
    let cumTotal = 0;
    let cumFailed = 0;
    let cumCanary = 0;
    let cumCanaryFailed = 0;
    let cumRatelimit = 0;
    let cumRetry = 0;
    const totalPoints = [];
    const failedPoints = [];
    const canaryPoints = [];
    const ratelimitPoints = [];
    const retryPoints = [];

    for (const min of sortedMins) {
      const b = minuteMap.get(min)!;
      cumTotal += b.total;
      cumFailed += b.failed;
      cumCanary += b.canary;
      cumCanaryFailed += b.canaryFailed;
      cumRatelimit += b.ratelimit;
      cumRetry += b.retry;
      totalPoints.push({ timestamp: min, value: cumTotal });
      failedPoints.push({ timestamp: min, value: cumFailed });
      canaryPoints.push({ timestamp: min, value: cumCanary });
      ratelimitPoints.push({ timestamp: min, value: cumRatelimit });
      retryPoints.push({ timestamp: min, value: cumRetry });
    }

    const svcTarget =
      cfg.services.find((s) => s.id === serviceId)?.objective ?? cfg.services[0]?.objective ?? 0.999;
    const nativeMetrics = computeSliMetricsNative({
      totalRaw: cumTotal,
      rawFailed: cumFailed,
      canaryTotal: cumCanary,
      canaryFailed: cumCanaryFailed,
      rateLimited: cumRatelimit,
      retries: cumRetry,
      objective: svcTarget,
    });
    const report = container.incidentService.computeCounterWindowSli({
      serviceId,
      totalPoints,
      failedPoints,
      canaryPoints,
      ratelimitPoints,
      retryPoints,
      windowMinutes: Number.isFinite(windowMinutes) ? windowMinutes : 4320,
    });
      return { counters: report, nativeMetrics, scenarioId };
    });
    c.header('X-Cache', status);
    return c.json(payload as Record<string, unknown>);
  });

  app.get('/slo/export', (c) => {
    const format = c.req.query('format') ?? 'openslo';
    const cfg = container.incidentService.getSloConfig();
    const defaultServiceId =
      cfg.defaultServiceId ?? container.platformConfig.defaultServiceId ?? cfg.services[0]?.id;
    const serviceId = c.req.query('service') ?? defaultServiceId;
    const svc = cfg.services.find((s) => s.id === serviceId) ?? cfg.services[0];
    const yaml =
      format === 'prometheus'
        ? exportPrometheusRulesYaml(svc, cfg)
        : exportOpenSloYaml(svc, cfg);
    return c.text(yaml, 200, { 'Content-Type': 'application/yaml' });
  });

  app.get('/observations', async (c) => {
    const defaultScenario =
      container.incidentService.getSloConfig().defaultScenarioId ??
      container.platformConfig.defaultScenarioId ??
      SCENARIO_CATALOG[0]?.id ??
      '';
    const scenarioId = c.req.query('scenario') ?? defaultScenario;
    const { value, status } = await hotCache.getOrLoad(
      `observations:${scenarioId.toUpperCase()}`,
      async () => {
        const bundle = await container.store.getTelemetryBundle(scenarioId.toUpperCase());
        if (!bundle) {
          const [reqRes, metRes, logRes, trcRes] = await Promise.all([
            container.telemetry.queryRequests({ scenarioId }),
            container.telemetry.queryMetrics({ scenarioId }),
            container.telemetry.queryLogs({ scenarioId }),
            container.telemetry.queryTraces({ scenarioId }),
          ]);
          return {
            scenarioId,
            requestsCount: reqRes.requests.length,
            requestsSample: reqRes.requests.slice(0, 50),
            metrics: metRes.series,
            logs: logRes.logs,
            spans: trcRes.spans,
          };
        }
        return {
          scenarioId: bundle.scenarioId,
          windowStart: bundle.windowStart,
          windowEnd: bundle.windowEnd,
          requestsCount: bundle.requests.length,
          requestsSample: bundle.requests.slice(0, 50),
          metrics: bundle.metrics,
          logs: bundle.logs,
          spans: bundle.spans,
        };
      }
    );
    c.header('X-Cache', status);
    return c.json(value as Record<string, unknown>);
  });

  app.get('/incidents', async (c) => {
    const severity = c.req.query('severity') as Severity | undefined;
    const status = c.req.query('status');
    const service = c.req.query('service');
    const cacheKey = `incidents:list:${severity ?? ''}:${status ?? ''}:${service ?? ''}`;
    const { value, status: cacheStatus } = await hotCache.getOrLoad(cacheKey, async () => {
      const incidents = await container.incidentService.listIncidents({ severity, status, service });
      return { incidents };
    });
    c.header('X-Cache', cacheStatus);
    return c.json(value);
  });

  app.get('/incidents/:id', async (c) => {
    const id = c.req.param('id');
    const { value, status } = await hotCache.getOrLoad(`incidents:detail:${id}`, async () => {
      const inc = await container.incidentService.getIncident(id);
      const [history, trajectory] = await Promise.all([
        container.store.getHistory(inc.id),
        container.store.getTrajectory(inc.id),
      ]);
      return { incident: inc, history, trajectory };
    });
    c.header('X-Cache', status);
    return c.json(value);
  });

  app.post('/incidents/:id/attribution', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.submitAttribution
    >[1];
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.submitAttribution(c.req.param('id'), { ...body, role });
    return c.json({ incident: inc });
  });

  app.patch('/incidents/:id', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.updateIncident
    >[1];
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.updateIncident(c.req.param('id'), { ...body, role });
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/plans', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { actor?: string; role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const plan = await container.incidentService.proposePlan(
      c.req.param('id'),
      body.actor ?? container.platformConfig.defaultActor,
      role
    );
    return c.json({ plan });
  });

  app.patch('/incidents/:id/plans/:planId', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.editPlan
    >[2];
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.editPlan(
      c.req.param('id'),
      c.req.param('planId'),
      { ...body, actor: body.actor ?? container.platformConfig.defaultActor, role }
    );
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/clarification', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.answerClarification
    >[1];
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.answerClarification(c.req.param('id'), {
      ...body,
      actor: body.actor ?? container.platformConfig.defaultActor,
      role,
    });
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/self-rollback', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { actor?: string; role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const res = await container.incidentService.selfRollback(
      c.req.param('id'),
      body.actor ?? container.platformConfig.defaultActor,
      role
    );
    return c.json(res);
  });

  app.post('/incidents/:id/approvals', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.handleApproval
    >[1];
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.handleApproval(c.req.param('id'), { ...body, role });
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/actions', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.executeAction
    >[1];
    const role = body.role ?? c.req.header('X-Actor-Role');
    const result = await container.incidentService.executeAction(c.req.param('id'), { ...body, role });
    return c.json(result, 200);
  });

  app.post('/incidents/:id/verification', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.recordVerification
    >[1] & { role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.recordVerification(c.req.param('id'), { ...body, role });
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/closure', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.closeIncident
    >[1] & { role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.closeIncident(c.req.param('id'), { ...body, role });
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/reopen', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.reopenIncident
    >[1] & { role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.reopenIncident(c.req.param('id'), { ...body, role });
    return c.json({ incident: inc });
  });

  app.get('/incidents/:id/pir', async (c) => {
    const locale = getLocale(c.req.header('Accept-Language'), c.req.query('lang'));
    const role = c.req.header('X-Actor-Role');
    const pir = await container.incidentService.generatePir(
      c.req.param('id'),
      container.platformConfig.defaultActor,
      role,
      locale,
      false
    );
    return c.json({ pir });
  });

  app.post('/incidents/:id/pir', async (c) => {
    const locale = getLocale(c.req.header('Accept-Language'), c.req.query('lang'));
    const body = (await c.req.json().catch(() => ({}))) as { actor?: string; role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const pir = await container.incidentService.generatePir(
      c.req.param('id'),
      body.actor ?? container.platformConfig.defaultActor,
      role,
      locale
    );
    return c.json({ pir });
  });

  app.get('/revisions', async (c) => {
    const defaultScenario =
      container.incidentService.getSloConfig().defaultScenarioId ??
      container.platformConfig.defaultScenarioId ??
      SCENARIO_CATALOG[0]?.id ??
      '';
    const scenarioId = c.req.query('scenario') ?? defaultScenario;
    const bundle = await container.store.getTelemetryBundle(scenarioId.toUpperCase());
    if (bundle) {
      return c.json({ revisions: bundle.changes });
    }
    const chgRes = await container.changes.listChanges({ scenarioId: scenarioId.toUpperCase() });
    return c.json({ revisions: chgRes.changes });
  });

  app.get('/history/:entity_id', async (c) => {
    const events = await container.store.getHistory(c.req.param('entity_id'));
    return c.json({ entityId: c.req.param('entity_id'), events });
  });

  // Scenarios & Replay
  app.get('/scenarios', (c) => {
    const locale = getLocale(c.req.header('Accept-Language'), c.req.query('lang'));
    const localized = SCENARIO_CATALOG.map((s) => {
      const nameKey = `scenario.${s.id}.name`;
      const descKey = `scenario.${s.id}.description`;
      const trName = t(locale, nameKey);
      const trDesc = t(locale, descKey);
      return {
        ...s,
        name: trName === nameKey ? s.name : trName,
        description: trDesc === descKey ? s.description : trDesc,
      };
    });
    return c.json({ scenarios: localized });
  });

  app.post('/scenarios/:id/replay', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as Partial<SloSystemConfig>;
    const incidents = await container.incidentService.replayScenario(c.req.param('id'), body);
    return c.json({ incidents });
  });

  app.post('/emulate', async (c) => {
    const body = (await c.req.json()) as {
      serviceId: string;
      errorRatePct: number;
      latencyP99Ms: number;
      totalRequests?: number;
      canaryRequests?: number;
      rateLimitedRequests?: number;
      retryRequests?: number;
      changeObject?: string;
      changeField?: string;
      previousValue?: string;
      currentValue?: string;
      author?: string;
      summary?: string;
    };
    if (!body?.serviceId || typeof body.errorRatePct !== 'number' || typeof body.latencyP99Ms !== 'number') {
      throw new AppError(
        400,
        'INVALID_INPUT',
        'Missing required emulation parameters',
        'Provide serviceId, errorRatePct, and latencyP99Ms',
        'error.invalidInput',
        { detail: 'serviceId, errorRatePct, latencyP99Ms' }
      );
    }
    const incidents = await container.incidentService.emulateCustomScenario(body);
    return c.json({ incidents }, 201);
  });

  // Bounded Agent Controls (R15 & R16)
  app.post('/incidents/:id/agent/run', async (c) => {
    const role = c.req.header('X-Actor-Role');
    const res = await container.incidentService.runAgentLoop(c.req.param('id'), role);
    return c.json(res);
  });

  app.get('/incidents/:id/agent/trajectory', async (c) => {
    const all = await container.store.getTrajectory(c.req.param('id'));
    const offsetParam = c.req.query('offset');
    const limitParam = c.req.query('limit');
    if (offsetParam !== undefined || limitParam !== undefined) {
      const offset = Math.max(0, Number(offsetParam ?? 0) || 0);
      const limit = Math.min(200, Math.max(1, Number(limitParam ?? 50) || 50));
      const trajectory = all.slice(offset, offset + limit);
      return c.json({
        trajectory,
        total: all.length,
        hasMore: offset + trajectory.length < all.length,
      });
    }
    return c.json({ trajectory: all, total: all.length, hasMore: false });
  });

  app.post('/incidents/:id/agent/autonomy', async (c) => {
    const body = (await c.req.json()) as { level: AutonomyLevel; actor?: string; role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.setAutonomyLevel(
      c.req.param('id'),
      body.level,
      body.actor ?? container.platformConfig.defaultActor,
      role
    );
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/agent/takeover', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      actor?: string;
      role?: OperatorRole;
      reason?: string;
    };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const inc = await container.incidentService.takeoverAgent(
      c.req.param('id'),
      body.actor ?? container.platformConfig.defaultActor,
      role,
      body.reason
    );
    return c.json({ incident: inc });
  });

  app.post('/agent/kill-switch', async (c) => {
    const body = (await c.req.json()) as { active: boolean; actor?: string; role?: OperatorRole };
    const role = body.role ?? c.req.header('X-Actor-Role');
    const res = await container.incidentService.triggerKillSwitch(
      body.active,
      body.actor ?? container.platformConfig.defaultActor,
      role
    );
    return c.json(res);
  });

  app.get('/agent/kill-switch', async (c) => {
    return c.json({ killSwitchActive: await container.store.getGlobalKillSwitch() });
  });

  // Live Observability, Alerts (14B), Calibration (R14), Adapter Switching (R19)
  app.get('/alerts', async (c) => {
    const locale = getLocale(c.req.header('Accept-Language'), c.req.query('lang'));
    const outbox = await container.store.listOutbox();
    const queued = outbox.filter((o) => o.status === 'queued');
    const oldestQueuedAgeMs =
      queued.length > 0
        ? Date.now() - new Date(queued[queued.length - 1].createdAt).getTime()
        : 0;
    const persistedHb = await container.store.getSystemFlag('worker_last_heartbeat_ms');
    const persistedHbMs = persistedHb ? Number(persistedHb) : undefined;
    const incidents = await container.store.listIncidents();
    const pageBurnThreshold =
      container.incidentService.getSloConfig().severityThresholds?.pageBurnRate5m ?? 14.4;
    const selfHealTargets: string[] = [];
    for (const inc of incidents) {
      if (inc.status === 'RESOLVED') continue;
      const bundle = await container.store.getTelemetryBundle(inc.scenarioId);
      const selfHealChange = bundle?.changes.find((ch) => ch.self_heal_enabled);
      if (selfHealChange) {
        selfHealTargets.push(selfHealChange.object_name || inc.serviceId);
      }
    }
    container.selfTelemetry.evaluateIncidentAlerts(incidents, pageBurnThreshold, selfHealTargets);
    container.selfTelemetry.evaluateWorkerHealth(
      container.env.workerMaxQueueAgeMs,
      oldestQueuedAgeMs,
      container.env.workerStallThresholdMs,
      Number.isFinite(persistedHbMs) ? persistedHbMs : undefined
    );
    const platform = container.selfTelemetry.getMetricsSnapshot(locale);
    const heartbeatMs = Number.isFinite(persistedHbMs) && persistedHbMs ? persistedHbMs : Date.now() - platform.workerHeartbeatAgeMs;
    return c.json({
      alerts: container.selfTelemetry.getAlerts(locale),
      platform: {
        ...platform,
        telemetryPaths: container.getTelemetryHealth(),
        telemetryBudget: container.getTelemetryBudget(),
      },
      platformHealth: {
        workerHealthy: Date.now() - heartbeatMs <= container.env.workerStallThresholdMs,
        workerLastHeartbeatAt: new Date(heartbeatMs).toISOString(),
        queueDepth: queued.length,
        oldestQueuedAgeMs,
        actionSuccessCount: outbox.filter((o) => o.status === 'completed').length,
        actionFailureCount: outbox.filter((o) => o.status === 'failed').length,
        platformRequestCount: platform.requestCount,
        platformErrorCount: platform.errorCount,
        platformP99LatencyMs: platform.p99LatencyMs,
        otlpExportedSpans: platform.otlpExportedSpans,
        otlpExportedMetrics: platform.otlpExportedMetrics,
        otlpExportedLogs: platform.otlpExportedLogs,
      },
      outboxQueued: queued.length,
    });
  });

  app.get('/notifications', (c) => {
    return c.json({
      notifications: container.notification.listNotifications(),
      unreadCount: container.notification.getUnreadCount(),
    });
  });

  app.post('/notifications/:id/read', (c) => {
    const ok = container.notification.markRead(c.req.param('id'));
    return c.json({
      ok,
      unreadCount: container.notification.getUnreadCount(),
    });
  });

  app.post('/notifications/read-all', (c) => {
    container.notification.markAllRead();
    return c.json({
      ok: true,
      unreadCount: 0,
    });
  });

  // Dedicated Workers & Real-Time Logs Endpoints
  app.get('/workers/status', async (c) => {
    const outbox = await container.store.listOutbox();
    const persistedHb = await container.store.getSystemFlag('worker_last_heartbeat_ms');
    const persistedHbMs = persistedHb ? Number(persistedHb) : undefined;
    const metrics = container.selfTelemetry.getMetricsSnapshot();
    const lastHeartbeatMs =
      persistedHbMs && Number.isFinite(persistedHbMs)
        ? persistedHbMs
        : Date.now() - metrics.workerHeartbeatAgeMs;
    const heartbeatAgeMs = Math.max(0, Date.now() - lastHeartbeatMs);
    const counts = {
      queued: outbox.filter((o) => o.status === 'queued').length,
      processing: outbox.filter((o) => o.status === 'processing').length,
      completed: outbox.filter((o) => o.status === 'completed').length,
      failed: outbox.filter((o) => o.status === 'failed').length,
    };
    const recentLogs = await container.store.listWorkerLogs({ limit: 150 });
    return c.json({
      workerId: `worker-${container.env.instanceId}`,
      healthy: heartbeatAgeMs <= container.env.workerStallThresholdMs,
      lastHeartbeatMs,
      heartbeatAgeMs,
      pollIntervalMs: container.env.workerPollIntervalMs,
      stallThresholdMs: container.env.workerStallThresholdMs,
      maxQueueAgeMs: container.env.workerMaxQueueAgeMs,
      selfHealReverts: metrics.selfHealReverts,
      counts,
      outbox,
      recentLogs,
    });
  });

  app.post('/workers/tick', async (c) => {
    const result = await container.workerService.processOnce({ recordIdleHeartbeat: true });
    return c.json(result);
  });

  app.post('/workers/outbox/:id/retry', async (c) => {
    const id = c.req.param('id');
    const updated = await container.store.retryOutbox(id);
    if (!updated) {
      throw new AppError(404, 'NOT_FOUND', `Outbox entry ${id} not found`, 'Outbox entry does not exist', 'error.notFound', { id });
    }
    const logEntry = {
      id: `WLOG-${Date.now()}-RETRY`,
      workerId: `worker-${container.env.instanceId}`,
      timestamp: new Date().toISOString(),
      level: 'INFO' as const,
      eventType: 'outbox_retried' as const,
      incidentId: updated.incidentId,
      actionId: updated.actionId,
      outboxId: updated.id,
      message: `Re-queued outbox ${updated.id} for retry`,
    };
    await container.store.appendWorkerLog(logEntry);
    container.logStreamBus.publishWorkerLog(logEntry);
    return c.json({ ok: true, entry: updated });
  });

  app.get('/workers/logs', async (c) => {
    const level = c.req.query('level');
    const eventType = c.req.query('eventType');
    const incidentId = c.req.query('incidentId');
    const q = c.req.query('q');
    const limitParam = Number(c.req.query('limit') ?? 200);
    const logs = await container.store.listWorkerLogs({
      level,
      eventType,
      incidentId,
      q,
      limit: Number.isFinite(limitParam) ? limitParam : 200,
    });
    return c.json({ logs });
  });

  app.get('/workers/logs/stream', (c) => {
    return streamSSE(c, async (stream) => {
      const unsubscribe = container.logStreamBus.subscribe((evt) => {
        if (evt.type === 'worker_log') {
          void stream.writeSSE({
            event: 'worker_log',
            data: JSON.stringify(evt.entry),
          });
        }
      });
      const keepAlive = setInterval(() => {
        void stream.writeSSE({ event: 'ping', data: String(Date.now()) });
      }, 15000);
      c.req.raw.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        unsubscribe();
      });
      while (!c.req.raw.signal.aborted) {
        await stream.sleep(1000);
      }
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  app.get('/logs', async (c) => {
    const locale = getLocale(c.req.header('Accept-Language'), c.req.query('lang'));
    const typeFilter = (c.req.query('type') ?? 'all').toLowerCase();
    const levelFilter = (c.req.query('level') ?? 'ALL').toUpperCase();
    const serviceFilter = c.req.query('service');
    const scenarioFilter = c.req.query('scenario')?.toUpperCase();
    const incidentFilter = c.req.query('incidentId');
    const q = c.req.query('q')?.trim().toLowerCase() ?? '';
    const limit = Math.min(Math.max(Number(c.req.query('limit') ?? 250) || 250, 1), 500);
    const logCacheKey = `logs:${locale}:${typeFilter}:${levelFilter}:${serviceFilter ?? ''}:${scenarioFilter ?? ''}:${incidentFilter ?? ''}:${q}:${limit}`;
    const { value: logPayload, status: cacheStatus } = await hotCache.getOrLoad(logCacheKey, async () => {
    const records: UnifiedLogRecord[] = [];
    const want = (cat: LogStreamCategory) => typeFilter === 'all' || typeFilter === cat;

    if (want('service')) {
      const scenariosToScan =
        scenarioFilter && scenarioFilter !== 'ALL'
          ? [scenarioFilter]
          : container.env.strictLiveMode
            ? Array.from(
                new Set((await container.store.listIncidents()).map((inc) => inc.scenarioId.toUpperCase()))
              )
            : SCENARIO_CATALOG.map((s) => s.id);
      const bundles = await Promise.all(
        scenariosToScan.map(async (sid) => ({ sid, bundle: await container.store.getTelemetryBundle(sid) }))
      );
      let matchedBundleLogs = 0;
      for (const { sid, bundle } of bundles) {
        if (!bundle) continue;
        for (const log of bundle.logs) {
          matchedBundleLogs++;
          records.push({
            id: `${sid}-${log.id}`,
            category: 'service',
            timestamp: log.timestamp,
            level: log.level,
            source: log.service,
            eventType: 'otel_log',
            message: log.message,
            scenarioId: sid,
            traceId: log.trace_id,
            requestId: log.request_id,
            responseFlags: log.response_flags,
            reporter: log.reporter,
          });
        }
      }
      if (matchedBundleLogs === 0 && (container.env.strictLiveMode || container.getActiveAdapters().metrics === 'live-otel')) {
        const liveLogs = await container.telemetry.queryLogs({
          scenarioId: scenarioFilter && scenarioFilter !== 'ALL' ? scenarioFilter : undefined,
          service: serviceFilter,
        });
        for (const log of liveLogs.logs) {
          records.push({
            id: `live-${log.id}`,
            category: 'service',
            timestamp: log.timestamp,
            level: log.level,
            source: log.service,
            eventType: 'otel_log',
            message: log.message,
            scenarioId: scenarioFilter ?? 'LIVE',
            traceId: log.trace_id,
            requestId: log.request_id,
            responseFlags: log.response_flags,
            reporter: log.reporter,
          });
        }
      }
    }

    if (want('worker')) {
      const workerLogs = await container.store.listWorkerLogs({ limit: 200 });
      for (const wl of workerLogs) {
        records.push({
          id: wl.id,
          category: 'worker',
          timestamp: wl.timestamp,
          level: wl.level,
          source: wl.workerId,
          eventType: wl.eventType,
          message: wl.message,
          incidentId: wl.incidentId,
          details: { actionId: wl.actionId, outboxId: wl.outboxId, ...(wl.details ?? {}) },
        });
      }
    }

    if (want('audit')) {
      const history = await container.store.listAllHistory(200);
      for (const evt of history) {
        records.push({
          id: evt.id,
          category: 'audit',
          timestamp: evt.timestamp,
          level: evt.eventType.includes('refused') || evt.eventType.includes('escalated') ? 'WARN' : 'INFO',
          source: evt.actor,
          eventType: evt.eventType,
          message: evt.messageKey ? t(locale, evt.messageKey, evt.params) : evt.note,
          incidentId: evt.incidentId,
          details: {
            role: evt.role,
            entityId: evt.entityId,
            beforeValue: evt.beforeValue,
            afterValue: evt.afterValue,
          },
        });
      }
    }

    if (want('agent')) {
      const steps = await container.store.listAllTrajectories(200);
      for (const step of steps) {
        const blocked = step.guardrailDecisions.some((g) => !g.allowed);
        records.push({
          id: step.id,
          category: 'agent',
          timestamp: step.timestamp,
          level: blocked ? 'BLOCKED' : 'INFO',
          source: step.tool,
          eventType: `step_${step.stepNumber}`,
          message: `${step.reasoningSummary} — ${step.resultSummary}`,
          incidentId: step.incidentId,
          details: {
            stepNumber: step.stepNumber,
            arguments: step.arguments,
            durationMs: step.durationMs,
            tokensUsed: step.tokensUsed,
            guardrailDecisions: step.guardrailDecisions,
          },
        });
      }
    }

    if (want('platform')) {
      const alerts = container.selfTelemetry.getAlerts(locale);
      for (const al of alerts) {
        records.push({
          id: `AL-${al.id}-${al.lastTransitionAt}`,
          category: 'platform',
          timestamp: al.lastTransitionAt,
          level: al.firing ? 'WARN' : 'INFO',
          source: 'self-telemetry',
          eventType: al.firing ? 'alert_firing' : 'alert_clear',
          message: `${al.name}: ${al.evidence}`,
          incidentId: al.id,
          details: { condition: al.condition, observationWindow: al.observationWindow },
        });
      }
      const alertMap = new Map<string, (typeof alerts)[number]>(alerts.map((a) => [a.id, a]));
      for (const notif of container.notification.listNotifications()) {
        const matchedAlert = alertMap.get(notif.incidentId);
        const titleText = notif.title.includes('.')
          ? matchedAlert?.name ?? t(locale, notif.title)
          : notif.title;
        const msgText = notif.message.includes('.')
          ? matchedAlert?.evidence ?? t(locale, notif.message, matchedAlert?.evidenceParams)
          : notif.message;
        records.push({
          id: notif.id,
          category: 'platform',
          timestamp: notif.timestamp,
          level: notif.severity === 'SEV-1' ? 'ERROR' : 'INFO',
          source: 'notification',
          eventType: notif.severity,
          message: `${titleText}: ${msgText}`,
          incidentId: notif.incidentId,
        });
      }
    }

    const seenIds = new Set(records.map((r) => r.id));
    for (const liveEntry of container.logStreamBus.listRecentUnifiedLogs()) {
      if (want(liveEntry.category) && !seenIds.has(liveEntry.id)) {
        seenIds.add(liveEntry.id);
        records.push(liveEntry);
      }
    }

    const filtered = records
      .filter((r) => {
        if (levelFilter !== 'ALL' && r.level !== levelFilter) return false;
        if (serviceFilter && serviceFilter !== 'ALL' && r.source !== serviceFilter) return false;
        if (incidentFilter && r.incidentId !== incidentFilter) return false;
        if (!q) return true;
        return (
          r.message.toLowerCase().includes(q) ||
          r.source.toLowerCase().includes(q) ||
          r.eventType.toLowerCase().includes(q) ||
          (r.incidentId?.toLowerCase().includes(q) ?? false) ||
          (r.traceId?.toLowerCase().includes(q) ?? false) ||
          (r.requestId?.toLowerCase().includes(q) ?? false) ||
          (r.responseFlags?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
      .slice(0, limit);

    return { logs: filtered, total: filtered.length };
    });
    c.header('X-Cache', cacheStatus);
    return c.json(logPayload);
  });

  app.get('/logs/stream', (c) => {
    return streamSSE(c, async (stream) => {
      const unsubscribe = container.logStreamBus.subscribe((evt) => {
        if (evt.type === 'unified_log') {
          void stream.writeSSE({
            event: 'unified_log',
            data: JSON.stringify(evt.entry),
          });
        }
      });
      const keepAlive = setInterval(() => {
        void stream.writeSSE({ event: 'ping', data: String(Date.now()) });
      }, 15000);
      c.req.raw.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        unsubscribe();
      });
      while (!c.req.raw.signal.aborted) {
        await stream.sleep(1000);
      }
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  app.get('/calibration', async (c) => {
    const { value, status } = await hotCache.getOrLoad('calibration:summary', async () => {
      const [records, corrections] = await Promise.all([
        container.store.listCalibrations(),
        container.store.listCorrections(),
      ]);
      return {
        summary: computeCalibrationSummary(records),
        records,
        corrections,
      };
    });
    c.header('X-Cache', status);
    return c.json(value);
  });

  app.get('/adapter-switch', (c) => {
    return c.json({ adapters: container.getActiveAdapters() });
  });

  const assertLlmManagePermission = (role?: OperatorRole) => {
    const resolvedRole = role ?? container.platformConfig.defaultRole;
    const roleCfg = container.platformConfig.roles.find((r) => r.id === resolvedRole);
    const perms = roleCfg?.permissions ?? [];
    if (!perms.includes('agent:run') && !perms.includes('slo:configure')) {
      throw new AppError(
        403,
        'FORBIDDEN',
        `Role ${resolvedRole} is not permitted to configure AI reasoning`,
        'Requires agent:run or slo:configure permission',
        'error.forbidden',
        { role: resolvedRole, permission: 'agent:run' }
      );
    }
  };

  const assertSafeLlmBaseUrl = (baseUrl?: string) => {
    if (!baseUrl || !baseUrl.trim()) return;
    let parsed: URL;
    try {
      parsed = new URL(baseUrl.trim());
    } catch {
      throw new AppError(
        400,
        'INVALID_INPUT',
        'Invalid LLM Base URL',
        'Provide a valid https:// URL',
        'error.invalidInput',
        { detail: 'baseUrl' }
      );
    }
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === 'host.docker.internal');
    if (!isHttps && !isLocalHttp) {
      throw new AppError(
        400,
        'INVALID_INPUT',
        'Unsafe LLM Base URL protocol or host',
        'Only https:// or local http://localhost endpoints are allowed',
        'error.invalidInput',
        { detail: 'baseUrl' }
      );
    }
  };

  app.get('/config/llm', (c) => {
    return c.json({ llm: container.getLlmConfig() });
  });

  app.post('/config/llm', async (c) => {
    const body = (await c.req.json()) as {
      enabled?: boolean;
      baseUrl?: string;
      model?: string;
      apiKey?: string;
      role?: OperatorRole;
    };
    assertLlmManagePermission(body.role ?? c.req.header('X-Actor-Role'));
    assertSafeLlmBaseUrl(body.baseUrl);
    return c.json({ llm: container.updateLlmConfig(body), adapters: container.getActiveAdapters() });
  });

  app.post('/config/llm/test', async (c) => {
    const body = (await c.req.json()) as {
      baseUrl?: string;
      model?: string;
      apiKey?: string;
      role?: OperatorRole;
    };
    assertLlmManagePermission(body.role ?? c.req.header('X-Actor-Role'));
    assertSafeLlmBaseUrl(body.baseUrl);
    const result = await container.testLlmConnection(body);
    return c.json(result);
  });

  app.get('/config/github', (c) => {
    return c.json({ github: container.getGitHubConfig() });
  });

  app.get('/config/git', (c) => {
    return c.json({ git: container.getGitHubConfig() });
  });

  const handleGitConfigSave = async (c: {
    req: { json: () => Promise<unknown>; header: (name: string) => string | undefined };
    json: (data: unknown) => Response;
  }) => {
    const body = (await c.req.json()) as {
      provider?: 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';
      baseUrl?: string;
      enabled?: boolean;
      owner?: string;
      repo?: string;
      baseBranch?: string;
      token?: string;
      role?: OperatorRole;
    };
    assertLlmManagePermission(body.role ?? c.req.header('X-Actor-Role'));
    assertSafeLlmBaseUrl(body.baseUrl);
    const saved = container.updateGitHubConfig(body);
    return c.json({
      github: saved,
      git: saved,
      adapters: container.getActiveAdapters(),
    });
  };

  app.post('/config/github', handleGitConfigSave);
  app.post('/config/git', handleGitConfigSave);

  const handleGitConfigTest = async (c: {
    req: { json: () => Promise<unknown>; header: (name: string) => string | undefined };
    json: (data: unknown) => Response;
  }) => {
    const body = (await c.req.json()) as {
      provider?: 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';
      baseUrl?: string;
      owner?: string;
      repo?: string;
      token?: string;
      role?: OperatorRole;
    };
    assertLlmManagePermission(body.role ?? c.req.header('X-Actor-Role'));
    assertSafeLlmBaseUrl(body.baseUrl);
    const result = await container.testGitHubConnection(body);
    return c.json(result);
  };

  app.post('/config/github/test', handleGitConfigTest);
  app.post('/config/git/test', handleGitConfigTest);

  app.post('/adapter-switch', async (c) => {
    const body = (await c.req.json()) as Partial<AppContainer['env']['adapters']>;
    const options = container.platformConfig.adapterOptions;
    if (options) {
      if (body.metrics && !options.metrics.includes(body.metrics)) {
        throw new AppError(400, 'INVALID_INPUT', `Unsupported metrics adapter: ${body.metrics}`, `Allowed: ${options.metrics.join(', ')}`, 'error.invalidInput', { detail: 'metrics' });
      }
      if (body.remediation && !options.remediation.includes(body.remediation)) {
        throw new AppError(400, 'INVALID_INPUT', `Unsupported remediation adapter: ${body.remediation}`, `Allowed: ${options.remediation.join(', ')}`, 'error.invalidInput', { detail: 'remediation' });
      }
      if (body.reasoning && !options.reasoning.includes(body.reasoning)) {
        throw new AppError(400, 'INVALID_INPUT', `Unsupported reasoning adapter: ${body.reasoning}`, `Allowed: ${options.reasoning.join(', ')}`, 'error.invalidInput', { detail: 'reasoning' });
      }
    }
    const updated = container.switchAdapters(body);
    return c.json({ adapters: updated });
  });

  app.post('/admin/reset', async (c) => {
    const role = (c.req.header('X-Actor-Role') ?? container.platformConfig.defaultRole) as OperatorRole;
    const roleCfg = container.platformConfig.roles.find((r) => r.id === role);
    const canReset =
      roleCfg &&
      (roleCfg.permissions.includes('slo:configure') ||
        roleCfg.permissions.includes('incident:execute'));
    if (!canReset) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Admin reset requires slo:configure or incident:execute permission',
        `Role '${role}' lacks reset permission`,
        'error.forbidden',
        { role: container.platformConfig.approvalRole }
      );
    }
    await container.store.setGlobalKillSwitch(false);
    await container.store.resetAll();
    return c.json({ reset: true });
  });

  return app;
}

export type { OperatorRole };
