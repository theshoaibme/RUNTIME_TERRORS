import { describe, expect, it } from 'bun:test';
import { buildRecoveryLadderPlan } from '../src/domain/agent/bounded-agent';
import { classifyFailureMode } from '../src/domain/attribution/classifier';
import { correlateEvidenceAndAttribute } from '../src/domain/attribution/correlator';
import type { Incident } from '../src/domain/types/incident';
import { loadAppConfig } from '../src/infrastructure/config/env';
import { createContainer } from '../src/infrastructure/container';
import { createHttpApp } from '../src/infrastructure/http/server';

describe('R1–R6 Audit Gap Closure', () => {
  it('R2: classifies and correlates upstream_load_shedding distinctly from UO/RL', () => {
    const metrics = [
      {
        id: 'M1',
        name: 'upstream_rq_shed',
        value: 42,
        timestamp: '2026-12-05T01:00:00Z',
        window_start: '2026-12-05T00:55:00Z',
        window_end: '2026-12-05T01:00:00Z',
        labels: { service: 'ledger-service' },
      },
    ];
    const logs = [
      {
        id: 'L1',
        timestamp: '2026-12-05T01:00:00Z',
        level: 'ERROR' as const,
        service: 'ledger-service',
        message: '503 upstream load shedding active (x-envoy-overloaded)',
        reporter: 'destination' as const,
      },
    ];
    const spans = [
      {
        id: 'S1',
        trace_id: 'tr-shed-1',
        span_id: 'sp-shed-1',
        parent_span_id: null,
        service: 'ledger-service',
        operation: 'POST /v1/ledger/post',
        span_kind: 'SERVER' as const,
        status_code: 503,
        duration_ms: 12,
        timestamp: '2026-12-05T01:00:00Z',
        attributes: { 'x-envoy-overloaded': true },
      },
    ];

    const classification = classifyFailureMode(logs, spans, metrics);
    expect(classification.failureMode).toBe('upstream_load_shedding');

    const { attribution } = correlateEvidenceAndAttribute({
      serviceId: 'ledger-service',
      metrics,
      logs,
      spans,
      changes: [
        {
          id: 'CHG-SHED-1',
          source: 'k8s_audit',
          object_kind: 'ConfigMap',
          object_name: 'ledger-service-config',
          field: 'adaptive_load_shed_concurrency',
          previous_value: '250',
          current_value: '25',
          committed_at: '2026-12-05T00:55:00Z',
          author: 'platform-bot',
          actor_type: 'bot' as const,
          repository: 'kolapata-gitops',
          commit_sha: 'abc123def',
          message: 'Lower load shed concurrency threshold',
          path: 'services/ledger-service/config.yaml',
          is_emergency: false,
          self_heal_enabled: false,
        },
      ],
      sourcesSearched: ['metrics', 'logs', 'traces', 'changes'],
    });

    expect(attribution).not.toBeNull();
    expect(attribution?.failureMode).toBe('attribution.classifier.loadShedding');
    expect(attribution?.mechanism).toBe('upstream_load_shedding_threshold');
  });

  it('R4: proposes all 7 ordered recovery ladder steps across failure modes', () => {
    const { platformConfig, sloConfig } = loadAppConfig();
    const baseIncident = {
      id: 'INC-LADDER-1',
      scenarioId: 'TEST',
      serviceId: 'payments-api',
      severity: 'SEV-1' as const,
      status: 'PLANNING' as const,
      sliReport: {
        retryAmplificationFactor: 1.0,
      },
      attribution: {
        objectKind: 'ConfigMap',
        objectName: 'payments-api',
        field: 'threshold',
        previousValue: '100',
        currentValue: '10',
        changeEventId: 'NONE',
        failureMode: 'unknown',
      },
    } as unknown as Incident;

    // 1. retry_with_backoff + circuit_break
    const shedPlan = buildRecoveryLadderPlan({
      incident: {
        ...baseIncident,
        sliReport: { ...baseIncident.sliReport, retryAmplificationFactor: 1.2 },
        attribution: { ...baseIncident.attribution!, failureMode: 'upstream_load_shedding' },
      },
      nowIso: '2026-12-05T01:00:00Z',
      platformConfig,
      sloConfig,
    });
    expect(shedPlan.actions.map((a) => a.action)).toEqual(['retry_with_backoff', 'circuit_break']);

    // 2. refresh + quarantine (pod crash without change event)
    const podPlan = buildRecoveryLadderPlan({
      incident: {
        ...baseIncident,
        attribution: { ...baseIncident.attribution!, failureMode: 'pod_crash_subset' },
      },
      nowIso: '2026-12-05T01:00:00Z',
      platformConfig,
      sloConfig,
    });
    expect(podPlan.actions.map((a) => a.action)).toEqual(['refresh', 'quarantine']);

    // 3. fall_back + roll_back (canary failure with change event)
    const canaryPlan = buildRecoveryLadderPlan({
      incident: {
        ...baseIncident,
        attribution: {
          ...baseIncident.attribution!,
          failureMode: 'canary_failure',
          changeEventId: 'CHG-CANARY-1',
        },
      },
      nowIso: '2026-12-05T01:00:00Z',
      platformConfig,
      sloConfig,
    });
    expect(canaryPlan.actions.map((a) => a.action)).toEqual(['fall_back', 'roll_back']);

    // 4. escalate_to_human (no attribution / no change)
    const escPlan = buildRecoveryLadderPlan({
      incident: {
        ...baseIncident,
        attribution: null,
      },
      nowIso: '2026-12-05T01:00:00Z',
      platformConfig,
      sloConfig,
    });
    expect(escPlan.actions.map((a) => a.action)).toEqual(['escalate_to_human']);
  });

  it('R1: GET /slo reports per-service 30-day budgets and off-edge internal metrics', async () => {
    const { env, sloConfig, platformConfig } = loadAppConfig();
    const container = createContainer(
      { ...env, databasePath: ':memory:', databaseUrl: undefined },
      sloConfig,
      platformConfig
    );
    const app = createHttpApp(container);

    const res = await app.request('/slo');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      serviceBudgets: Array<{ serviceId: string; remainingPercent: number }>;
      offEdgeServices: Array<{ serviceId: string; internalErrorRate: number }>;
    };

    expect(body.serviceBudgets.length).toBeGreaterThan(0);
    expect(body.serviceBudgets.some((b) => b.serviceId === 'payments-api')).toBe(true);
    expect(body.offEdgeServices.length).toBeGreaterThan(0);
    expect(body.offEdgeServices.some((s) => s.serviceId === 'settlement-service')).toBe(true);
  });
});
