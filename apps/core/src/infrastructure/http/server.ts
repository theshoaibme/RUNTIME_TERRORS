import { isLocale, t, type Locale } from '@cha-bagan/i18n';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { SCENARIO_CATALOG } from '../../adapters/fixtures/fixture-generator';
import { AppError } from '../../application/incident-service';
import { computeCalibrationSummary } from '../../domain/agent/bounded-agent';
import { exportOpenSloYaml, exportPrometheusRulesYaml } from '../../domain/slo/burn-rate';
import type { AutonomyLevel, OperatorRole, Severity, SloSystemConfig } from '../../domain/types/services';
import type { AppContainer } from '../container';

function getLocale(header?: string, queryLang?: string): Locale {
  if (isLocale(queryLang)) return queryLang;
  if (header && header.toLowerCase().startsWith('bn')) return 'bn';
  return 'en';
}

export function createHttpApp(container: AppContainer): Hono {
  const app = new Hono();

  app.use('*', cors());
  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    container.selfTelemetry.recordHttpRequest(Date.now() - start, c.res.status);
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

  // Health & Readiness (R17)
  app.get('/healthz', (c) =>
    c.json({ status: 'ok', instanceId: container.env.instanceId })
  );

  app.get('/readyz', async (c) => {
    const dbOk = await container.store.isHealthy();
    if (!dbOk) {
      return c.json({ status: 'not_ready', db: false, instanceId: container.env.instanceId }, 503);
    }
    return c.json({
      status: 'ready',
      db: true,
      instanceId: container.env.instanceId,
      adapters: container.getActiveAdapters(),
    });
  });

  app.get('/metrics', (c) => {
    return c.text(container.selfTelemetry.toPrometheusText(), 200, {
      'Content-Type': 'text/plain; version=0.0.4',
    });
  });

  // Core 14 Endpoints + Platform Config
  app.get('/config/platform', (c) => {
    return c.json({
      ...container.incidentService.getPlatformConfig(),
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

  app.get('/slo', (c) => {
    return c.json(container.incidentService.getSloConfig());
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
    const bundle = await container.store.getTelemetryBundle(scenarioId);

    const minuteMap = new Map<
      string,
      { total: number; failed: number; canary: number; ratelimit: number; retry: number }
    >();
    for (const r of bundle?.requests ?? []) {
      const min = `${r.timestamp.slice(0, 16)}:00Z`;
      const b = minuteMap.get(min) ?? { total: 0, failed: 0, canary: 0, ratelimit: 0, retry: 0 };
      b.total++;
      if (r.outcome !== '200') b.failed++;
      if (r.is_canary) b.canary++;
      if (r.mesh_rejected || r.outcome === '429') b.ratelimit++;
      if (r.attempt_number > 1) b.retry++;
      minuteMap.set(min, b);
    }

    const sortedMins = Array.from(minuteMap.keys()).sort();
    let cumTotal = 0;
    let cumFailed = 0;
    let cumCanary = 0;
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
      cumRatelimit += b.ratelimit;
      cumRetry += b.retry;
      totalPoints.push({ timestamp: min, value: cumTotal });
      failedPoints.push({ timestamp: min, value: cumFailed });
      canaryPoints.push({ timestamp: min, value: cumCanary });
      ratelimitPoints.push({ timestamp: min, value: cumRatelimit });
      retryPoints.push({ timestamp: min, value: cumRetry });
    }

    const report = container.incidentService.computeCounterWindowSli({
      serviceId,
      totalPoints,
      failedPoints,
      canaryPoints,
      ratelimitPoints,
      retryPoints,
      windowMinutes: Number.isFinite(windowMinutes) ? windowMinutes : 4320,
    });
    return c.json({ counters: report, scenarioId });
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
    const bundle = await container.store.getTelemetryBundle(scenarioId.toUpperCase());
    if (!bundle) {
      return c.json({ scenarioId, requests: [], metrics: [], logs: [], spans: [] });
    }
    return c.json({
      scenarioId: bundle.scenarioId,
      windowStart: bundle.windowStart,
      windowEnd: bundle.windowEnd,
      requestsCount: bundle.requests.length,
      requestsSample: bundle.requests.slice(0, 50),
      metrics: bundle.metrics,
      logs: bundle.logs,
      spans: bundle.spans,
    });
  });

  app.get('/incidents', async (c) => {
    const severity = c.req.query('severity') as Severity | undefined;
    const status = c.req.query('status');
    const service = c.req.query('service');
    const incidents = await container.incidentService.listIncidents({ severity, status, service });
    return c.json({ incidents });
  });

  app.get('/incidents/:id', async (c) => {
    const inc = await container.incidentService.getIncident(c.req.param('id'));
    const history = await container.store.getHistory(inc.id);
    const trajectory = await container.store.getTrajectory(inc.id);
    return c.json({ incident: inc, history, trajectory });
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
      locale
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
    return c.json({ revisions: bundle?.changes ?? [] });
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

  // Bounded Agent Controls (R15 & R16)
  app.post('/incidents/:id/agent/run', async (c) => {
    const role = c.req.header('X-Actor-Role');
    const res = await container.incidentService.runAgentLoop(c.req.param('id'), role);
    return c.json(res);
  });

  app.get('/incidents/:id/agent/trajectory', async (c) => {
    const trajectory = await container.store.getTrajectory(c.req.param('id'));
    return c.json({ trajectory });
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
    return c.json({
      alerts: container.selfTelemetry.getAlerts(locale),
      platform: container.selfTelemetry.getMetricsSnapshot(),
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

  app.get('/calibration', async (c) => {
    const records = await container.store.listCalibrations();
    const corrections = await container.store.listCorrections();
    return c.json({
      summary: computeCalibrationSummary(records),
      records,
      corrections,
    });
  });

  app.get('/adapter-switch', (c) => {
    return c.json({ adapters: container.getActiveAdapters() });
  });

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
    await container.store.resetAll();
    return c.json({ reset: true });
  });

  return app;
}

export type { OperatorRole };
