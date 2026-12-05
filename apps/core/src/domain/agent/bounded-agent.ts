import {
  evaluateBudgetGuardrail,
  evaluateInputGuardrail,
  evaluateOutputGuardrail,
  evaluatePolicyGuardrail,
  evaluateToolGuardrail,
  type AgentBudgetLimits,
  type AgentBudgetUsage,
} from '../safety/guardrails';
import type { SafetyContext } from '../safety/safety-chain';
import type {
  AgentTrajectoryStep,
  BlastRadius,
  CalibrationRecord,
  GuardrailDecision,
  Incident,
  LocalizedMessage,
  RemediationAction,
  RemediationPlan,
  SliReport,
} from '../types/incident';
import type {
  GuardrailPolicyConfig,
  PlatformPolicyConfig,
  RecoveryLadderStep,
  Severity,
  SloSystemConfig,
} from '../types/services';
import type { ChangeEventRecord, LogLine, MetricSeries, TraceSpan } from '../types/telemetry';

export function determineSeverityAndBlastRadius(params: {
  serviceId: string;
  sliReport: SliReport;
  metrics: MetricSeries[];
  logs: LogLine[];
  spans: TraceSpan[];
  sloConfig: SloSystemConfig;
}): { severity: Severity; severityReason: LocalizedMessage; blastRadius: BlastRadius } {
  const { serviceId, sliReport, metrics, spans, sloConfig } = params;
  const pageFiring = sliReport.burnRateTiers.some((t) => t.severity === 'page' && t.firing);
  const hasPodCrash = metrics.some((m) => m.name === 'kube_pod_status_ready' && m.value === 0);
  const latencyFiring = sliReport.latencySli?.firing ?? false;
  const merchantFiring = (sliReport.perMerchantSli ?? []).some((m) => m.firing);

  const serviceCfg = sloConfig.services.find((s) => s.id === serviceId);
  const defaultRoutes = serviceCfg?.defaultRoutes ?? sloConfig.defaultRoutes ?? [];
  const defaultJourneys = serviceCfg?.defaultJourneys ?? sloConfig.defaultJourneys ?? [];

  const pageTierThreshold =
    sloConfig.severityThresholds?.pageBurnRate5m ??
    sloConfig.burnRateTiers.find((t) => t.severity === 'page')?.burnRateThreshold ??
    14.4;
  const subsetErrorThreshold = sloConfig.severityThresholds?.subsetUserVisibleErrorRate ?? 0.002;
  const internalErrorThreshold = sloConfig.severityThresholds?.internalAnomalyErrorRate ?? 0.01;

  const podSuffix = sloConfig.podSuffix ?? 'pod-2';
  const affectedPods = hasPodCrash
    ? [
        metrics.find((m) => m.name === 'kube_pod_status_ready' && m.value === 0)?.labels.pod ??
          `${serviceId}-${podSuffix}`,
      ]
    : [];
  const affectedRoutes =
    sliReport.latencySli?.affectedRoutes.length
      ? sliReport.latencySli.affectedRoutes
      : defaultRoutes;
  const affectedServices = Array.from(new Set([serviceId, ...spans.map((s) => s.service)]));

  const blastRadius: BlastRadius = {
    affectedServices,
    affectedRoutes,
    affectedJourneys: defaultJourneys,
    affectedPods,
    userVisibleRequestCount: sliReport.userVisibleTotal,
    userVisibleErrorRate: sliReport.userVisibleErrorRate,
    internalErrorRate: sliReport.internalErrorRate,
    retryAmplificationFactor: sliReport.retryAmplificationFactor,
  };

  if (pageFiring || sliReport.singleWindowBurnRate5m >= pageTierThreshold) {
    return {
      severity: 'SEV-1',
      severityReason: {
        key: 'severityReason.pageBurnRate',
        params: {
          burnRate: sliReport.singleWindowBurnRate5m,
          threshold: pageTierThreshold,
        },
      },
      blastRadius,
    };
  }
  if (hasPodCrash || latencyFiring || merchantFiring || sliReport.userVisibleErrorRate > subsetErrorThreshold) {
    return {
      severity: 'SEV-2',
      severityReason: hasPodCrash
        ? { key: 'severityReason.podCrash' }
        : latencyFiring
          ? { key: 'severityReason.latencySli' }
          : { key: 'severityReason.subset' },
      blastRadius,
    };
  }
  if (sliReport.internalErrorRate > internalErrorThreshold) {
    return {
      severity: 'SEV-3',
      severityReason: { key: 'severityReason.internalAnomaly' },
      blastRadius,
    };
  }
  return {
    severity: 'UNATTRIBUTED',
    severityReason: { key: 'severityReason.unattributed' },
    blastRadius,
  };
}

export function buildRecoveryLadderPlan(params: {
  incident: Incident;
  recentChange?: ChangeEventRecord;
  nowIso: string;
  viaGitPr?: boolean;
  platformConfig: PlatformPolicyConfig;
  sloConfig?: SloSystemConfig;
}): RemediationPlan {
  const { incident, nowIso, viaGitPr, platformConfig, sloConfig } = params;
  const attr = incident.attribution;
  const target = attr ? `${attr.objectKind}/${attr.objectName}` : `Service/${incident.serviceId}`;
  const retryThreshold = sloConfig?.severityThresholds?.retryAmplificationCircuitBreak ?? 1.05;

  const findStepConfig = (stepName: RecoveryLadderStep) =>
    platformConfig.recoveryLadder.find((l) => l.step === stepName);

  const steps: Array<{
    step: RecoveryLadderStep;
    idempotencyClass: RemediationAction['idempotencyClass'];
    reversibility: RemediationAction['reversibility'];
    scope: RemediationAction['blastRadiusScope'];
    requiresApproval: boolean;
    via?: string;
  }> = [];

  const pushStep = (step: RecoveryLadderStep, via?: string) => {
    if (steps.some((s) => s.step === step)) return;
    const cfg = findStepConfig(step);
    steps.push({
      step,
      idempotencyClass: cfg?.defaultIdempotencyClass ?? 'idempotent',
      reversibility: cfg?.defaultReversibility ?? 'reversible',
      scope: cfg?.defaultScope ?? 'single_route',
      requiresApproval: cfg?.defaultRequiresApproval ?? false,
      via,
    });
  };

  // Ordered least-to-most invasive (R4 7-step recovery ladder)
  const failureMode = attr?.failureMode;
  if (failureMode === 'upstream_load_shedding' || failureMode === 'deadline_exceeded') {
    pushStep('retry_with_backoff');
  }

  if (failureMode === 'pod_crash_subset' || failureMode === 'connection_termination') {
    pushStep('refresh');
  }

  if (
    incident.sliReport.retryAmplificationFactor > retryThreshold ||
    failureMode === 'upstream_load_shedding'
  ) {
    pushStep('circuit_break');
  }

  if (failureMode === 'canary_failure') {
    pushStep('fall_back');
  }

  if (attr && attr.changeEventId !== 'NONE') {
    pushStep('roll_back', viaGitPr ? 'git_pr' : 'direct');
  }

  if (failureMode === 'pod_crash_subset' && (!attr || attr.changeEventId === 'NONE')) {
    pushStep('quarantine');
  }

  if (steps.length === 0) {
    pushStep('escalate_to_human');
  }

  // Ensure steps remain ordered from least to most invasive according to recoveryLadder
  const ladderOrder = new Map(platformConfig.recoveryLadder.map((l) => [l.step, l.level]));
  steps.sort((a, b) => (ladderOrder.get(a.step) ?? 99) - (ladderOrder.get(b.step) ?? 99));

  const actions: RemediationAction[] = steps.map((s, idx) => {
    const ladderCfg = findStepConfig(s.step);
    const fallbackLevel = platformConfig.recoveryLadder.findIndex((l) => l.step === s.step) + 1;
    return {
      id: `ACT-${incident.id}-${idx + 1}`,
      action: s.step,
      ladderLevel: ladderCfg?.level ?? (fallbackLevel > 0 ? fallbackLevel : idx + 1),
      target,
      parameters: {
        field: attr?.field ?? 'unknown',
        currentValue: attr?.currentValue ?? 'unknown',
        revertTo: attr?.previousValue ?? 'unknown',
        via: s.via ?? 'simulated',
      },
      idempotencyClass: s.idempotencyClass,
      reversibility: s.reversibility,
      blastRadiusScope: s.scope,
      idempotencyKey: `idem-${incident.id}-${s.step}-${idx + 1}`,
      requiresApproval: s.requiresApproval,
      status: 'pending',
    };
  });

  return {
    id: `PLAN-${incident.id}`,
    incidentId: incident.id,
    actions,
    approvalState: 'pending',
    createdAt: nowIso,
  };
}

export function runBoundedAgentStep(params: {
  incident: Incident;
  stepNumber: number;
  nowIso: string;
  tool: string;
  args: Record<string, unknown>;
  rawModelOutputJson?: string;
  untrustedTexts: Array<{ source: string; text: string }>;
  validEvidenceIds: Set<string>;
  usage: AgentBudgetUsage;
  limits: AgentBudgetLimits;
  guardrailPolicy: GuardrailPolicyConfig;
  policyContext?: SafetyContext;
  tokensUsed: number;
  durationMs: number;
  reasoningSummary: string;
}): {
  step: AgentTrajectoryStep;
  blocked: boolean;
  shouldEscalate: boolean;
  injectionFlagged: boolean;
} {
  const decisions: GuardrailDecision[] = [];

  const inputCheck = evaluateInputGuardrail(params.untrustedTexts, params.guardrailPolicy);
  decisions.push(...inputCheck.decisions);
  const injectionFlagged = inputCheck.sanitizedTexts.some((s) => s.flagged);

  const toolCheck = evaluateToolGuardrail(params.tool, params.args, params.guardrailPolicy);
  decisions.push(toolCheck);

  if (params.rawModelOutputJson !== undefined) {
    const outCheck = evaluateOutputGuardrail({
      rawJson: params.rawModelOutputJson,
      validEvidenceIds: params.validEvidenceIds,
    });
    decisions.push(...outCheck.decisions);
  }

  const budgetCheck = evaluateBudgetGuardrail(params.usage, params.limits);
  decisions.push(budgetCheck);

  if (params.policyContext) {
    decisions.push(evaluatePolicyGuardrail(params.policyContext));
  }

  const blocked = decisions.some((d) => !d.allowed && d.layer !== 'Input');
  const shouldEscalate = !budgetCheck.allowed;

  const step: AgentTrajectoryStep = {
    id: `TRAJ-${params.incident.id}-${params.stepNumber}`,
    incidentId: params.incident.id,
    stepNumber: params.stepNumber,
    timestamp: params.nowIso,
    inputDigest: `incident=${params.incident.id};status=${params.incident.status};autonomy=${params.incident.autonomyLevel}`,
    reasoningSummary: params.reasoningSummary,
    tool: params.tool,
    arguments: params.args,
    resultSummary: blocked
      ? `Blocked by guardrail: ${decisions.filter((d) => !d.allowed).map((d) => d.layer).join(', ')}`
      : injectionFlagged
        ? 'Prompt injection flagged and quarantined as untrusted data'
        : 'Step allowed and executed within guardrails',
    guardrailDecisions: decisions,
    durationMs: params.durationMs,
    tokensUsed: params.tokensUsed,
  };

  return { step, blocked, shouldEscalate, injectionFlagged };
}

export function computeCalibrationSummary(records: CalibrationRecord[]): {
  total: number;
  attributionPrecision: number;
  correctAbstentionRate: number;
  evidencePathValidityRate: number;
} {
  if (records.length === 0) {
    return {
      total: 0,
      attributionPrecision: 1,
      correctAbstentionRate: 1,
      evidencePathValidityRate: 1,
    };
  }
  const nonAbstentions = records.filter((r) => !r.wasAbstention);
  const abstentions = records.filter((r) => r.wasAbstention);
  const attributionPrecision =
    nonAbstentions.length > 0
      ? nonAbstentions.filter((r) => r.wasCorrect).length / nonAbstentions.length
      : 1;
  const correctAbstentionRate =
    abstentions.length > 0
      ? abstentions.filter((r) => r.abstentionCorrect).length / abstentions.length
      : 1;
  const evidencePathValidityRate =
    records.filter((r) => r.evidencePathsValid).length / records.length;

  return {
    total: records.length,
    attributionPrecision: Number(attributionPrecision.toFixed(3)),
    correctAbstentionRate: Number(correctAbstentionRate.toFixed(3)),
    evidencePathValidityRate: Number(evidencePathValidityRate.toFixed(3)),
  };
}
