import { MultiSourceChangeEventAdapter } from '../adapters/change-events/multi-source-adapter';
import { SystemClock } from '../adapters/clock/system-clock';
import { ConsoleWebhookNotificationAdapter } from '../adapters/notification/console-webhook-adapter';
import { PostgresAuditStore } from '../adapters/persistence/postgres-audit-store';
import { SqliteAuditStore } from '../adapters/persistence/sqlite-audit-store';
import { FaultReasoningAdapter } from '../adapters/reasoning/fault-reasoning-adapter';
import { LlmReasoningAdapter } from '../adapters/reasoning/llm-reasoning-adapter';
import { RulesReasoningAdapter } from '../adapters/reasoning/rules-reasoning-adapter';
import { GitPrRemediationAdapter, type GitProvider } from '../adapters/remediation/git-pr-adapter';
import { SimulatedClusterRemediationAdapter } from '../adapters/remediation/simulated-cluster-adapter';
import { FixtureTelemetryAdapter } from '../adapters/telemetry/fixture-telemetry-adapter';
import { LiveOtelTelemetryAdapter } from '../adapters/telemetry/live-otel-adapter';
import { IncidentService } from '../application/incident-service';
import { LogStreamBus } from '../application/log-stream-bus';
import { SelfTelemetryService } from '../application/self-telemetry';
import { WorkerService } from '../application/worker-service';
import type {
  AuditStore,
  ChangeEvent,
  LogQuery,
  MetricsQuery,
  Reasoning,
  Remediation,
  TraceQuery,
} from '../domain/ports';
import type { AppConfig } from './config/env';
import type { PlatformPolicyConfig, SloSystemConfig } from '../domain/types/services';

export type PersistableAuditStore = AuditStore & {
  getPersistedLlmConfig?: () => Promise<{
    enabled?: boolean;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  } | null>;
  savePersistedLlmConfig?: (cfg: {
    enabled: boolean;
    baseUrl: string;
    model: string;
    apiKey: string;
  }) => void | Promise<void>;
  getPersistedGitHubConfig?: () => Promise<{
    provider?: GitProvider;
    baseUrl?: string;
    enabled?: boolean;
    owner?: string;
    repo?: string;
    baseBranch?: string;
    token?: string;
  } | null>;
  savePersistedGitHubConfig?: (cfg: {
    provider?: GitProvider;
    baseUrl?: string;
    enabled: boolean;
    owner: string;
    repo: string;
    baseBranch: string;
    token: string;
  }) => void | Promise<void>;
};

export interface AppContainer {
  env: AppConfig;
  platformConfig: PlatformPolicyConfig;
  store: PersistableAuditStore;
  hydrateConfig: () => Promise<void>;
  selfTelemetry: SelfTelemetryService;
  notification: ConsoleWebhookNotificationAdapter;
  incidentService: IncidentService;
  workerService: WorkerService;
  logStreamBus: LogStreamBus;
  switchAdapters: (next: Partial<AppConfig['adapters']>) => AppConfig['adapters'];
  getActiveAdapters: () => AppConfig['adapters'];
  getLlmConfig: () => {
    enabled: boolean;
    baseUrl: string;
    model: string;
    hasApiKey: boolean;
    apiKeyMasked: string;
  };
  updateLlmConfig: (patch: { enabled?: boolean; baseUrl?: string; model?: string; apiKey?: string }) => {
    enabled: boolean;
    baseUrl: string;
    model: string;
    hasApiKey: boolean;
    apiKeyMasked: string;
  };
  testLlmConnection: (override?: { baseUrl?: string; model?: string; apiKey?: string }) => Promise<{
    ok: boolean;
    status: number;
    model: string;
    latencyMs: number;
    message: string;
  }>;
  getGitHubConfig: () => {
    provider: GitProvider;
    baseUrl: string;
    enabled: boolean;
    owner: string;
    repo: string;
    baseBranch: string;
    hasToken: boolean;
    tokenMasked: string;
  };
  updateGitHubConfig: (patch: {
    provider?: GitProvider;
    baseUrl?: string;
    enabled?: boolean;
    owner?: string;
    repo?: string;
    baseBranch?: string;
    token?: string;
  }) => {
    provider: GitProvider;
    baseUrl: string;
    enabled: boolean;
    owner: string;
    repo: string;
    baseBranch: string;
    hasToken: boolean;
    tokenMasked: string;
  };
  testGitHubConnection: (override?: {
    provider?: GitProvider;
    baseUrl?: string;
    owner?: string;
    repo?: string;
    token?: string;
  }) => Promise<{
    ok: boolean;
    status: number;
    provider: GitProvider;
    repoFullName: string;
    defaultBranch: string;
    latencyMs: number;
    message: string;
  }>;
  verifyGitUserToken: (params: {
    provider?: GitProvider;
    baseUrl?: string;
    token?: string;
  }) => Promise<{
    ok: boolean;
    provider: GitProvider;
    username: string;
    name: string;
    email: string;
    message: string;
  }>;
  telemetry: MetricsQuery & LogQuery & TraceQuery;
  changes: ChangeEvent;
}

export function createContainer(
  env: AppConfig,
  sloConfig: SloSystemConfig,
  platformConfig: PlatformPolicyConfig
): AppContainer {
  const store: PersistableAuditStore = env.databaseUrl
    ? new PostgresAuditStore(env.databaseUrl)
    : new SqliteAuditStore(env.databasePath);
  const clock = new SystemClock();
  const selfTelemetry = new SelfTelemetryService(env.otelExporterOtlpEndpoint, env.instanceId);
  const notification = new ConsoleWebhookNotificationAdapter();
  const logStreamBus = new LogStreamBus();
  selfTelemetry.setOnAlertTransition((alert) => {
    void notification.notify({
      incidentId: alert.id,
      severity: alert.firing ? 'SEV-1' : 'SEV-3',
      title: alert.nameKey,
      message: alert.firing ? alert.evidenceKey : alert.recoveryKey,
      params: alert.firing ? alert.evidenceParams : undefined,
      timestamp: alert.lastTransitionAt,
    });
    logStreamBus.publish({
      type: 'unified_log',
      entry: {
        id: `PLOG-${alert.id}-${Date.now()}`,
        category: 'platform',
        timestamp: alert.lastTransitionAt,
        level: alert.firing ? 'WARN' : 'INFO',
        source: 'self-telemetry',
        eventType: alert.firing ? 'alert_firing' : 'alert_cleared',
        message: alert.evidence,
        incidentId: alert.id,
        details: {
          observationWindow: alert.observationWindow,
          condition: alert.condition,
        },
      },
    });
  });

  const fixtureTelemetry = new FixtureTelemetryAdapter(store, env.fixturesDir);
  const liveOtelTelemetry = new LiveOtelTelemetryAdapter(
    env.otelPrometheusEndpoint,
    fixtureTelemetry,
    2000,
    env.otelLokiEndpoint,
    env.otelTempoEndpoint,
    env.strictLiveMode
  );
  const changeEvents = new MultiSourceChangeEventAdapter(store, env.fixturesDir, env.strictLiveMode);

  const simulatedRemediation = new SimulatedClusterRemediationAdapter();
  const gitPrRemediation = new GitPrRemediationAdapter();
  const persistedGitHub = store instanceof SqliteAuditStore ? store.getPersistedGitHubConfigSync() : null;
  if (persistedGitHub) {
    gitPrRemediation.updateConfig(persistedGitHub);
  }

  const rulesReasoning = new RulesReasoningAdapter();
  const persistedLlm = store instanceof SqliteAuditStore ? store.getPersistedLlmConfigSync() : null;
  const llmReasoning = new LlmReasoningAdapter(
    {
      ...env.llm,
      ...(persistedLlm?.baseUrl ? { baseUrl: persistedLlm.baseUrl } : {}),
      ...(persistedLlm?.model ? { model: persistedLlm.model } : {}),
      ...(persistedLlm?.apiKey ? { apiKey: persistedLlm.apiKey } : {}),
      ...(typeof persistedLlm?.enabled === 'boolean' ? { enabled: persistedLlm.enabled } : {}),
    },
    rulesReasoning
  );
  const faultReasoning = new FaultReasoningAdapter();

  const activeAdapters = { ...env.adapters };
  if (persistedLlm?.enabled && persistedLlm.baseUrl && persistedLlm.model && persistedLlm.apiKey) {
    activeAdapters.reasoning = 'llm';
  }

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
    `worker-${env.instanceId}`,
    logStreamBus
  );

  return {
    env,
    platformConfig,
    store,
    selfTelemetry,
    notification,
    incidentService,
    workerService,
    logStreamBus,
    telemetry: dynamicTelemetry,
    changes: changeEvents,
    async hydrateConfig() {
      const [ghCfg, llmCfg, adpRaw] = await Promise.all([
        store.getPersistedGitHubConfig?.() ?? Promise.resolve(null),
        store.getPersistedLlmConfig?.() ?? Promise.resolve(null),
        store.getSystemFlag('platform:adapters').catch(() => null),
      ]);
      if (adpRaw) {
        try {
          const parsed = JSON.parse(adpRaw) as Partial<typeof activeAdapters>;
          if (parsed.metrics) activeAdapters.metrics = parsed.metrics;
          if (parsed.remediation) activeAdapters.remediation = parsed.remediation;
          if (parsed.reasoning) activeAdapters.reasoning = parsed.reasoning;
        } catch {
          // ignore malformed persisted adapters
        }
      }
      if (ghCfg) {
        gitPrRemediation.updateConfig(ghCfg);
      }
      if (llmCfg) {
        llmReasoning.updateConfig(llmCfg);
        if (llmCfg.enabled && llmCfg.baseUrl && llmCfg.model && llmCfg.apiKey) {
          activeAdapters.reasoning = 'llm';
        }
      }
    },
    switchAdapters(next) {
      if (next.metrics) activeAdapters.metrics = next.metrics;
      if (next.remediation) activeAdapters.remediation = next.remediation;
      if (next.reasoning) activeAdapters.reasoning = next.reasoning;
      void store.setSystemFlag('platform:adapters', JSON.stringify(activeAdapters)).catch(() => {});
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
      const internal = llmReasoning.getInternalConfig();
      void store.savePersistedLlmConfig?.({
        enabled: internal.enabled,
        baseUrl: internal.baseUrl,
        model: internal.model,
        apiKey: internal.apiKey,
      });
      if (patch.enabled) {
        activeAdapters.reasoning = 'llm';
      } else if (patch.enabled === false && activeAdapters.reasoning === 'llm') {
        activeAdapters.reasoning = 'rules';
      }
      return llmReasoning.getPublicConfig();
    },
    testLlmConnection(override) {
      return llmReasoning.testConnection(override);
    },
    getGitHubConfig() {
      return gitPrRemediation.getPublicConfig();
    },
    updateGitHubConfig(patch) {
      gitPrRemediation.updateConfig(patch);
      const internal = gitPrRemediation.getInternalConfig();
      void store.savePersistedGitHubConfig?.(internal);
      if (patch.enabled) {
        activeAdapters.remediation = 'git-pr';
      }
      return gitPrRemediation.getPublicConfig();
    },
    testGitHubConnection(override) {
      return gitPrRemediation.testConnection(override);
    },
    verifyGitUserToken(params) {
      return gitPrRemediation.verifyUserToken(params);
    },
  };
}
