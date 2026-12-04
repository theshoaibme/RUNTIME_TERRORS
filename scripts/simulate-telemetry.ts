#!/usr/bin/env bun

interface ServiceItem {
  id: string;
  name: string;
  objective: number;
}

interface EmulatedCase {
  label: string;
  serviceId?: string;
  errorRatePct: number;
  latencyP99Ms: number;
  canaryRequests: number;
  rateLimitedRequests: number;
  retryRequests: number;
  changeField: string;
  summary: string;
}

const DEFAULT_CASES: EmulatedCase[] = [
  {
    label: 'edge-pool-exhaustion',
    errorRatePct: 14.2,
    latencyP99Ms: 920,
    canaryRequests: 0,
    rateLimitedRequests: 0,
    retryRequests: 12,
    changeField: 'spec.connectionPool.maxConnections',
    summary: 'Simulated connection pool exhaustion with elevated 503s',
  },
  {
    label: 'canary-plus-ratelimit-noise',
    errorRatePct: 3.5,
    latencyP99Ms: 410,
    canaryRequests: 30,
    rateLimitedRequests: 25,
    retryRequests: 15,
    changeField: 'spec.trafficPolicy.canaryWeight',
    summary: 'Simulated canary noise + mesh rate-limit exclusions',
  },
  {
    label: 'retry-amplification-storm',
    errorRatePct: 9.8,
    latencyP99Ms: 1250,
    canaryRequests: 0,
    rateLimitedRequests: 10,
    retryRequests: 45,
    changeField: 'spec.retries.attempts',
    summary: 'Simulated upstream timeout causing retry amplification',
  },
  {
    label: 'emergency-replica-scale-down',
    errorRatePct: 18.0,
    latencyP99Ms: 1600,
    canaryRequests: 5,
    rateLimitedRequests: 5,
    retryRequests: 20,
    changeField: 'spec.replicas',
    summary: 'Simulated emergency replica drop triggering burn alert',
  },
];

function parseArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

const baseUrl = (parseArg('url') ?? process.env.API_BASE_URL ?? 'http://localhost:4001').replace(/\/+$/, '');
const loopMode = process.argv.includes('--loop');
const intervalMs = Math.max(1000, Number(parseArg('interval') ?? 10000));
const includeScenarios = process.argv.includes('--scenarios');

async function requestJson<T>(
  path: string,
  options: RequestInit & { role?: string } = {}
): Promise<{ status: number; data: T; ms: number }> {
  const t0 = performance.now();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.role ? { 'X-Actor-Role': options.role } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data, ms: Number((performance.now() - t0).toFixed(2)) };
}

async function runSinglePass(passNum: number): Promise<{ passed: number; failed: number }> {
  const svcRes = await requestJson<{ services: ServiceItem[] }>('/services');
  if (svcRes.status !== 200 || !svcRes.data.services?.length) {
    throw new Error(`Backend not ready at ${baseUrl}/services (status=${svcRes.status})`);
  }

  const services = svcRes.data.services;
  let passed = 0;
  let failed = 0;

  console.log(`\n[sim] Pass #${passNum} against ${baseUrl} (${services.length} services)`);

  for (let idx = 0; idx < DEFAULT_CASES.length; idx++) {
    const spec = DEFAULT_CASES[idx]!;
    const targetSvc = spec.serviceId ?? services[idx % services.length]!.id;
    const tStart = performance.now();

    try {
      const emu = await requestJson<{
        incidents?: Array<{
          id: string;
          scenarioId: string;
          plan?: {
            id: string;
            actions: Array<{ id: string; action: string; target: string; requiresApproval: boolean }>;
          };
        }>;
      }>('/emulate', {
        method: 'POST',
        body: JSON.stringify({
          serviceId: targetSvc,
          errorRatePct: spec.errorRatePct,
          latencyP99Ms: spec.latencyP99Ms,
          canaryRequests: spec.canaryRequests,
          rateLimitedRequests: spec.rateLimitedRequests,
          retryRequests: spec.retryRequests,
          changeObject: targetSvc,
          changeField: spec.changeField,
          summary: `${spec.summary} (#${passNum})`,
        }),
      });

      const inc = emu.data.incidents?.[0];
      if (emu.status !== 201 || !inc) {
        throw new Error(`POST /emulate failed (${emu.status})`);
      }

      const agent = await requestJson(`/incidents/${inc.id}/agent/run`, {
        method: 'POST',
        role: 'sre-on-call',
      });
      if (agent.status !== 200) {
        throw new Error(`Agent run failed (${agent.status})`);
      }

      const planId = inc.plan?.id;
      const action = inc.plan?.actions?.[0];
      if (planId && action) {
        if (action.requiresApproval) {
          await requestJson(`/incidents/${inc.id}/approvals`, {
            method: 'POST',
            role: 'platform-engineer',
            body: JSON.stringify({
              plan_id: planId,
              action_id: action.id,
              decision: 'approve',
              actor: 'sim-approver',
            }),
          });
        }
        await requestJson(`/incidents/${inc.id}/actions`, {
          method: 'POST',
          role: 'sre-on-call',
          body: JSON.stringify({
            plan_id: planId,
            action_id: action.id,
            action: action.action,
            target: action.target,
            idempotency_key: `sim-${inc.id}-${action.id}`,
            actor: 'sim-runner',
          }),
        });
        await requestJson('/workers/tick', { method: 'POST', role: 'platform-engineer' });
      }

      await requestJson(`/incidents/${inc.id}/verification`, {
        method: 'POST',
        role: 'sre-on-call',
        body: JSON.stringify({
          actor: 'sim-runner',
          cause_removed: true,
          symptom_resolved: true,
          hold_period_seconds: 600,
          note: `Auto-verified by telemetry simulator (${spec.label})`,
        }),
      });

      await requestJson(`/incidents/${inc.id}/closure`, {
        method: 'POST',
        role: 'sre-on-call',
        body: JSON.stringify({
          actor: 'sim-runner',
          recovery_summary: `Closed simulated case ${spec.label}`,
        }),
      });

      const [ctr, logs] = await Promise.all([
        requestJson<{ nativeMetrics?: { engine?: string } }>(
          `/slo/counters?scenario=${encodeURIComponent(inc.scenarioId)}&service=${encodeURIComponent(targetSvc)}`
        ),
        requestJson<{ total?: number }>(`/logs?incidentId=${encodeURIComponent(inc.id)}`),
      ]);

      const totalMs = (performance.now() - tStart).toFixed(1);
      console.log(
        `  PASS  ${spec.label.padEnd(28)} svc=${targetSvc.padEnd(16)} id=${inc.id} engine=${ctr.data.nativeMetrics?.engine ?? 'ts'} logs=${logs.data.total ?? 0} (${totalMs}ms)`
      );
      passed++;
    } catch (err) {
      failed++;
      console.error(`  FAIL  ${spec.label}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (includeScenarios) {
    const scRes = await requestJson<{ scenarios: Array<{ id: string }> }>('/scenarios');
    for (const sc of scRes.data.scenarios ?? []) {
      const rep = await requestJson(`/scenarios/${sc.id}/replay`, { method: 'POST', body: '{}' });
      if (rep.status === 200) {
        passed++;
        console.log(`  PASS  scenario-${sc.id.padEnd(20)} (${rep.ms}ms)`);
      } else {
        failed++;
        console.error(`  FAIL  scenario-${sc.id} status=${rep.status}`);
      }
    }
  }

  console.log(`[sim] Pass #${passNum} finished: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

async function main() {
  let pass = 1;
  do {
    const res = await runSinglePass(pass);
    if (!loopMode && res.failed > 0) {
      process.exit(1);
    }
    if (loopMode) {
      pass++;
      await Bun.sleep(intervalMs);
    }
  } while (loopMode);
}

void main();
