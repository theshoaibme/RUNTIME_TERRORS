import { MultiSourceChangeEventAdapter } from '../adapters/change-events/multi-source-adapter';
import { SystemClock } from '../adapters/clock/system-clock';
import { ConsoleWebhookNotificationAdapter } from '../adapters/notification/console-webhook-adapter';
import { SqliteAuditStore } from '../adapters/persistence/sqlite-audit-store';
import { FaultReasoningAdapter } from '../adapters/reasoning/fault-reasoning-adapter';
import { LlmReasoningAdapter } from '../adapters/reasoning/llm-reasoning-adapter';
import { RulesReasoningAdapter } from '../adapters/reasoning/rules-reasoning-adapter';
import { GitPrRemediationAdapter } from '../adapters/remediation/git-pr-adapter';
import { SimulatedClusterRemediationAdapter } from '../adapters/remediation/simulated-cluster-adapter';
import { FixtureTelemetryAdapter } from '../adapters/telemetry/fixture-telemetry-adapter';
import { LiveOtelTelemetryAdapter } from '../adapters/telemetry/live-otel-adapter';
import { IncidentService } from '../application/incident-service';
import { SelfTelemetryService } from '../application/self-telemetry';
import { WorkerService } from '../application/worker-service';
import type {
  LogQuery,
  MetricsQuery,
  Reasoning,
  Remediation,
  TraceQuery,
} from '../domain/ports';
import type { AppConfig } from './config/env';
import type { PlatformPolicyConfig, SloSystemConfig } from '../domain/types/services';

export interface AppContainer {
  env: AppConfig;
  platformConfig: PlatformPolicyConfig;
  store: SqliteAuditStore;
  selfTelemetry: SelfTelemetryService;
  notification: ConsoleWebhookNotificationAdapter;
  incidentService: IncidentService;
  workerService: WorkerService;
  switchAdapters: (next: Partial<AppConfig['adapters']>) => AppConfig['adapters'];
  getActiveAdapters: () => AppConfig['adapters'];
  getLlmConfig: () => { enabled: boolean; baseUrl: string; model: string; hasApiKey: boolean };
  updateLlmConfig: (patch: { enabled?: boolean; baseUrl?: string; model?: string; apiKey?: string }) => {
    enabled: boolean;
    baseUrl: string;
    model: string;
    hasApiKey: boolean;
  };
}

export function createContainer(
  env: AppConfig,
  sloConfig: SloSystemConfig,
  platformConfig: PlatformPolicyConfig
): AppContainer {
  const store = new SqliteAuditStore(env.databasePath);
  const clock = new SystemClock();
  const selfTelemetry = new SelfTelemetryService(env.otelExporterOtlpEndpoint, env.instanceId);
  const notification = new ConsoleWebhookNotificationAdapter();
  selfTelemetry.setOnAlertTransition((alert) => {
    void notification.notify({
      incidentId: alert.id,
      severity: alert.firing ? 'SEV-1' : 'SEV-3',
      title: alert.nameKey,
      message: alert.firing ? alert.evidenceKey : alert.recoveryKey,
      timestamp: alert.lastTransitionAt,
    });
  });

  const fixtureTelemetry = new FixtureTelemetryAdapter(store, env.fixturesDir);
  const liveOtelTelemetry = new LiveOtelTelemetryAdapter(
    env.otelPrometheusEndpoint,
    fixtureTelemetry,
    2000,
    env.otelLokiEndpoint,
    env.otelTempoEndpoint
  );
  const changeEvents = new MultiSourceChangeEventAdapter(store, env.fixturesDir);

  const simulatedRemediation = new SimulatedClusterRemediationAdapter();
  const gitPrRemediation = new GitPrRemediationAdapter();

  const rulesReasoning = new RulesReasoningAdapter();
  const llmReasoning = new LlmReasoningAdapter(env.llm, rulesReasoning);
  const faultReasoning = new FaultReasoningAdapter();

  const activeAdapters = { ...env.adapters };

  // Dynamic proxy wrappers so judges can swap adapters at runtime by configuration
  const dynamicReasoning: Reasoning = {
    get adapterName() {
      return activeAdapters.reasoning;
    },
    analyze(input) {
      if (activeAdapters.reasoning === 'fault') return faultReasoning.analyze(input);
      if (activeAdapters.reasoning === 'llm') return llmReasoning.analyze(input);
      return rulesReasoning.analyze(input);
    },
  };

  const dynamicRemediation: Remediation = {
    get adapterName() {
      return activeAdapters.remediation;
    },
    execute(params) {
      return activeAdapters.remediation === 'git-pr'
        ? gitPrRemediation.execute(params)
        : simulatedRemediation.execute(params);
    },
    compensate(params) {
      return activeAdapters.remediation === 'git-pr'
        ? gitPrRemediation.compensate(params)
        : simulatedRemediation.compensate(params);
    },
  };

  const getTelemetry = () =>
    activeAdapters.metrics === 'live-otel' ? liveOtelTelemetry : fixtureTelemetry;

  const dynamicTelemetry: MetricsQuery & LogQuery & TraceQuery = {
    get adapterName() {
      return activeAdapters.metrics;
    },
    queryMetrics(params) {
      return getTelemetry().queryMetrics(params);
    },
    queryRequests(params) {
      return getTelemetry().queryRequests(params);
    },
    queryLogs(params) {
      return getTelemetry().queryLogs(params);
    },
    queryTraces(params) {
      return getTelemetry().queryTraces(params);
    },
  };

  const incidentService = new IncidentService({
    store,
    metrics: dynamicTelemetry,
    logs: dynamicTelemetry,
    traces: dynamicTelemetry,
    changes: changeEvents,
    remediation: dynamicRemediation,
    reasoning: dynamicReasoning,
    notification,
    clock,
    selfTelemetry,
    sloConfig,
    platformConfig,
    agentLimits: env.agentLimits,
    defaultAutonomy: env.defaultAutonomy,
    remediationExecutionMode: env.remediationExecutionMode,
  });

  const workerService = new WorkerService(
    store,
    dynamicRemediation,
    clock,
    selfTelemetry,
    `worker-${env.instanceId}`
  );

  return {
    env,
    platformConfig,
    store,
    selfTelemetry,
    notification,
    incidentService,
    workerService,
    switchAdapters(next) {
      if (next.metrics) activeAdapters.metrics = next.metrics;
      if (next.remediation) activeAdapters.remediation = next.remediation;
      if (next.reasoning) activeAdapters.reasoning = next.reasoning;
      return { ...activeAdapters };
    },
    getActiveAdapters() {
      return { ...activeAdapters };
    },
    getLlmConfig() {
      return llmReasoning.getPublicConfig();
    },
    updateLlmConfig(patch) {
      llmReasoning.updateConfig(patch);
      if (patch.enabled) {
        activeAdapters.reasoning = 'llm';
      }
      return llmReasoning.getPublicConfig();
    },
  };
}
