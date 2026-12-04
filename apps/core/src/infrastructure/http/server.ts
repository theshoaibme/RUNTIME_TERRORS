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
    const body = (await c.req.json()) as Partial<SloSystemConfig>;
    const updated = container.incidentService.updateSloConfig(body);
    await container.incidentService.recomputeOpenIncidentsSli();
    return c.json(updated);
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
    const inc = await container.incidentService.submitAttribution(c.req.param('id'), body);
    return c.json({ incident: inc });
  });

  app.patch('/incidents/:id', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.updateIncident
    >[1];
    const inc = await container.incidentService.updateIncident(c.req.param('id'), body);
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/plans', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { actor?: string };
    const plan = await container.incidentService.proposePlan(
      c.req.param('id'),
      body.actor ?? container.platformConfig.defaultActor
    );
    return c.json({ plan });
  });

  app.post('/incidents/:id/approvals', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.handleApproval
    >[1];
    const inc = await container.incidentService.handleApproval(c.req.param('id'), body);
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/actions', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.executeAction
    >[1];
    const result = await container.incidentService.executeAction(c.req.param('id'), body);
    return c.json(result, 200);
  });

  app.post('/incidents/:id/verification', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.recordVerification
    >[1];
    const inc = await container.incidentService.recordVerification(c.req.param('id'), body);
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/closure', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.closeIncident
    >[1];
    const inc = await container.incidentService.closeIncident(c.req.param('id'), body);
    return c.json({ incident: inc });
  });

  app.post('/incidents/:id/reopen', async (c) => {
    const body = (await c.req.json()) as Parameters<
      typeof container.incidentService.reopenIncident
    >[1];
    const inc = await container.incidentService.reopenIncident(c.req.param('id'), body);
    return c.json({ incident: inc });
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
    return c.json({ scenarios: SCENARIO_CATALOG });
  });

  app.post('/scenarios/:id/replay', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as Partial<SloSystemConfig>;
    const incidents = await container.incidentService.replayScenario(c.req.param('id'), body);
    return c.json({ incidents });
  });

  // Bounded Agent Controls (R15 & R16)
  app.post('/incidents/:id/agent/run', async (c) => {
    const res = await container.incidentService.runAgentLoop(c.req.param('id'));
    return c.json(res);
  });

  app.get('/incidents/:id/agent/trajectory', async (c) => {
    const trajectory = await container.store.getTrajectory(c.req.param('id'));
    return c.json({ trajectory });
  });

  app.post('/incidents/:id/agent/autonomy', async (c) => {
    const body = (await c.req.json()) as { level: AutonomyLevel; actor?: string };
    const inc = await container.incidentService.setAutonomyLevel(
      c.req.param('id'),
      body.level,
      body.actor ?? container.platformConfig.defaultActor
    );
    return c.json({ incident: inc });
  });

  app.post('/agent/kill-switch', async (c) => {
    const body = (await c.req.json()) as { active: boolean; actor?: string };
    const res = await container.incidentService.triggerKillSwitch(
      body.active,
      body.actor ?? container.platformConfig.defaultActor
    );
    return c.json(res);
  });

  app.get('/agent/kill-switch', async (c) => {
    return c.json({ killSwitchActive: await container.store.getGlobalKillSwitch() });
  });

  // Live Observability, Alerts (14B), Calibration (R14), Adapter Switching (R19)
  app.get('/alerts', async (c) => {
    const outbox = await container.store.listOutbox();
    const queued = outbox.filter((o) => o.status === 'queued');
    const oldestQueuedAgeMs =
      queued.length > 0
        ? Date.now() - new Date(queued[queued.length - 1].createdAt).getTime()
        : 0;
    container.selfTelemetry.evaluateWorkerHealth(
      container.env.workerMaxQueueAgeMs,
      oldestQueuedAgeMs,
      container.env.workerStallThresholdMs
    );
    return c.json({
      alerts: container.selfTelemetry.getAlerts(),
      platform: container.selfTelemetry.getMetricsSnapshot(),
      outboxQueued: queued.length,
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
