import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AutonomyLevel, SloSystemConfig } from '../../domain/types/services';

export interface AppConfig {
  port: number;
  instanceId: string;
  databasePath: string;
  sloConfigPath: string;
  fixturesDir: string;
  workerPollIntervalMs: number;
  workerStallThresholdMs: number;
  workerMaxQueueAgeMs: number;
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
  defaultAutonomy: AutonomyLevel;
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

export function loadAppConfig(): { env: AppConfig; sloConfig: SloSystemConfig } {
  const root = findRepoRoot();
  const sloConfigPath = resolve(root, process.env.SLO_CONFIG_PATH ?? 'config/slo.config.json');
  const sloConfig = JSON.parse(readFileSync(sloConfigPath, 'utf-8')) as SloSystemConfig;

  if (process.env.HUMAN_RECENCY_MINUTES) {
    sloConfig.humanRecencyMinutes = Number(process.env.HUMAN_RECENCY_MINUTES);
  }
  if (process.env.GITOPS_SYNC_WINDOW_SECONDS) {
    sloConfig.gitopsSyncWindowSeconds = Number(process.env.GITOPS_SYNC_WINDOW_SECONDS);
  }

  const env: AppConfig = {
    port: Number(process.env.CORE_PORT ?? process.env.PORT ?? 4001),
    instanceId: process.env.CORE_INSTANCE_ID ?? 'core-api-1',
    databasePath: resolve(root, process.env.DATABASE_PATH ?? 'data/cha-bagan.db'),
    sloConfigPath,
    fixturesDir: resolve(root, process.env.FIXTURES_DIR ?? 'fixtures'),
    workerPollIntervalMs: Number(process.env.WORKER_POLL_INTERVAL_MS ?? 1000),
    workerStallThresholdMs: Number(process.env.WORKER_STALL_THRESHOLD_MS ?? 15000),
    workerMaxQueueAgeMs: Number(process.env.WORKER_MAX_QUEUE_AGE_MS ?? 30000),
    adapters: {
      metrics: (process.env.METRICS_ADAPTER as 'fixture' | 'live-otel') ?? 'fixture',
      remediation: (process.env.REMEDIATION_ADAPTER as 'simulated' | 'git-pr') ?? 'simulated',
      reasoning: (process.env.REASONING_ADAPTER as 'rules' | 'llm' | 'fault') ?? 'rules',
    },
    llm: {
      enabled: process.env.LLM_ENABLED === 'true',
      baseUrl: process.env.LLM_BASE_URL ?? 'http://localhost:11434/v1',
      apiKey: process.env.LLM_API_KEY ?? 'placeholder-key',
      model: process.env.LLM_MODEL ?? 'qwen2.5-coder:7b',
      timeoutMs: Number(process.env.LLM_TIMEOUT_MS ?? 8000),
      circuitBreakerThreshold: Number(process.env.LLM_CIRCUIT_BREAKER_THRESHOLD ?? 3),
      circuitBreakerResetMs: Number(process.env.LLM_CIRCUIT_BREAKER_RESET_MS ?? 30000),
    },
    otelPrometheusEndpoint: process.env.OTEL_PROMETHEUS_ENDPOINT ?? 'http://localhost:9090',
    defaultAutonomy: (process.env.AGENT_DEFAULT_AUTONOMY as AutonomyLevel) ?? 'L2',
    agentLimits: {
      maxSteps: Number(process.env.AGENT_MAX_STEPS ?? 12),
      maxToolCalls: Number(process.env.AGENT_MAX_TOOL_CALLS ?? 20),
      maxTokens: Number(process.env.AGENT_MAX_TOKENS ?? 16000),
      maxWallMs: Number(process.env.AGENT_MAX_WALL_MS ?? 30000),
      maxActionsPerHour: Number(process.env.AGENT_MAX_ACTIONS_PER_HOUR ?? 10),
      loopRepeatLimit: Number(process.env.AGENT_LOOP_REPEAT_LIMIT ?? 3),
    },
  };

  return { env, sloConfig };
}
