import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AutonomyLevel, PlatformPolicyConfig, SloSystemConfig } from '../../domain/types/services';

export interface AppConfig {
  port: number;
  instanceId: string;
  corsOrigins?: string[];
  databasePath: string;
  databaseUrl?: string;
  sloConfigPath: string;
  platformConfigPath: string;
  fixturesDir: string;
  workerPollIntervalMs: number;
  workerStallThresholdMs: number;
  workerMaxQueueAgeMs: number;
  remediationExecutionMode: 'sync' | 'async';
  otelExporterOtlpEndpoint?: string;
  adapters: {
    metrics: 'fixture' | 'live-otel';
    remediation: 'simulated' | 'git-pr';
    reasoning: 'rules' | 'llm' | 'fault';
  };
  llm: {
    enabled: boolean;
    baseUrl: string;
    apiKey: string;
    model: string;
    timeoutMs: number;
    circuitBreakerThreshold: number;
    circuitBreakerResetMs: number;
  };
  otelPrometheusEndpoint: string;
  otelLokiEndpoint: string;
  otelTempoEndpoint: string;
  otelCollectorExporterEndpoint: string;
  strictLiveMode: boolean;
  defaultAutonomy: AutonomyLevel;
  pgPool: {
    max: number;
    idleTimeoutSec: number;
    connectTimeoutSec: number;
  };
  cache: {
    maxEntries: number;
    defaultTtlMs: number;
    staleWhileRevalidateMs: number;
  };
  agentLimits: {
    maxSteps: number;
    maxToolCalls: number;
    maxTokens: number;
    maxWallMs: number;
    maxActionsPerHour: number;
    loopRepeatLimit: number;
  };
}

function findRepoRoot(): string {
  const candidates = [process.cwd(), resolve(process.cwd(), '../..')];
  for (const dir of candidates) {
    if (existsSync(resolve(dir, 'config/slo.config.json'))) {
      return dir;
    }
  }
  return process.cwd();
}

export function loadAppConfig(): {
  env: AppConfig;
  sloConfig: SloSystemConfig;
  platformConfig: PlatformPolicyConfig;
} {
  const root = findRepoRoot();
  const sloConfigPath = resolve(root, process.env.SLO_CONFIG_PATH ?? 'config/slo.config.json');
  const sloConfig = JSON.parse(readFileSync(sloConfigPath, 'utf-8')) as SloSystemConfig;

  const platformConfigPath = resolve(
    root,
    process.env.PLATFORM_CONFIG_PATH ?? 'config/platform.config.json'
  );
  const platformConfig = JSON.parse(readFileSync(platformConfigPath, 'utf-8')) as PlatformPolicyConfig;

  if (process.env.HUMAN_RECENCY_MINUTES) {
    sloConfig.humanRecencyMinutes = Number(process.env.HUMAN_RECENCY_MINUTES);
  }
  if (process.env.GITOPS_SYNC_WINDOW_SECONDS) {
    sloConfig.gitopsSyncWindowSeconds = Number(process.env.GITOPS_SYNC_WINDOW_SECONDS);
  }

  const budgetDefaults = platformConfig.guardrails.budgetLimits;

  const env: AppConfig = {
    port: Number(process.env.CORE_PORT ?? process.env.PORT ?? 4001),
    instanceId: process.env.CORE_INSTANCE_ID ?? 'core-api-1',
    corsOrigins: process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined,
    databasePath: resolve(root, process.env.DATABASE_PATH ?? 'data/cha-bagan.db'),
    databaseUrl: process.env.DATABASE_URL?.trim() || undefined,
    sloConfigPath,
    platformConfigPath,
    fixturesDir: resolve(root, process.env.FIXTURES_DIR ?? 'fixtures'),
    workerPollIntervalMs: Number(process.env.WORKER_POLL_INTERVAL_MS ?? 1000),
    workerStallThresholdMs: Number(process.env.WORKER_STALL_THRESHOLD_MS ?? 15000),
    workerMaxQueueAgeMs: Number(process.env.WORKER_MAX_QUEUE_AGE_MS ?? 30000),
    remediationExecutionMode: process.env.REMEDIATION_EXECUTION_MODE === 'async' ? 'async' : 'sync',
    otelExporterOtlpEndpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || undefined,
    adapters: {
      metrics: (process.env.METRICS_ADAPTER as 'fixture' | 'live-otel') ?? 'fixture',
      remediation: (process.env.REMEDIATION_ADAPTER as 'simulated' | 'git-pr') ?? 'simulated',
      reasoning: (process.env.REASONING_ADAPTER as 'rules' | 'llm' | 'fault') ?? 'rules',
    },
    llm: {
      enabled: process.env.LLM_ENABLED === 'true',
      baseUrl: process.env.LLM_BASE_URL ?? '',
      apiKey: process.env.LLM_API_KEY ?? '',
      model: process.env.LLM_MODEL ?? '',
      timeoutMs: Number(process.env.LLM_TIMEOUT_MS ?? 8000),
      circuitBreakerThreshold: Number(process.env.LLM_CIRCUIT_BREAKER_THRESHOLD ?? 3),
      circuitBreakerResetMs: Number(process.env.LLM_CIRCUIT_BREAKER_RESET_MS ?? 30000),
    },
    otelPrometheusEndpoint: process.env.OTEL_PROMETHEUS_ENDPOINT ?? 'http://localhost:9090',
    otelLokiEndpoint: process.env.OTEL_LOKI_ENDPOINT ?? 'http://localhost:3100',
    otelTempoEndpoint: process.env.OTEL_TEMPO_ENDPOINT ?? 'http://localhost:3200',
    otelCollectorExporterEndpoint:
      process.env.OTEL_COLLECTOR_EXPORTER_ENDPOINT ?? 'http://localhost:8889',
    strictLiveMode: process.env.STRICT_LIVE_MODE === 'true',
    defaultAutonomy: (process.env.AGENT_DEFAULT_AUTONOMY as AutonomyLevel) ?? 'L2',
    pgPool: {
      max: Number(process.env.PG_POOL_MAX ?? 20),
      idleTimeoutSec: Number(process.env.PG_IDLE_TIMEOUT_SEC ?? 20),
      connectTimeoutSec: Number(process.env.PG_CONNECT_TIMEOUT_SEC ?? 10),
    },
    cache: {
      maxEntries: Number(process.env.CACHE_MAX_ENTRIES ?? 512),
      defaultTtlMs: Number(process.env.CACHE_DEFAULT_TTL_MS ?? 2000),
      staleWhileRevalidateMs: Number(process.env.CACHE_SWR_MS ?? 5000),
    },
    agentLimits: {
      maxSteps: Number(process.env.AGENT_MAX_STEPS ?? budgetDefaults.maxSteps),
      maxToolCalls: Number(process.env.AGENT_MAX_TOOL_CALLS ?? budgetDefaults.maxToolCalls),
      maxTokens: Number(process.env.AGENT_MAX_TOKENS ?? budgetDefaults.maxTokens),
      maxWallMs: Number(process.env.AGENT_MAX_WALL_MS ?? budgetDefaults.maxWallMs),
      maxActionsPerHour: Number(
        process.env.AGENT_MAX_ACTIONS_PER_HOUR ?? budgetDefaults.maxActionsPerHour
      ),
      loopRepeatLimit: Number(process.env.AGENT_LOOP_REPEAT_LIMIT ?? budgetDefaults.loopRepeatLimit),
    },
  };

  return { env, sloConfig, platformConfig };
}
