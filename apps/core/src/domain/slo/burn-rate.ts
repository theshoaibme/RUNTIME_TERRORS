import type { ServiceDefinition, SloSystemConfig } from '../types/services';
import { EXCLUSION_CANARY, EXCLUSION_RATE_LIMIT } from './exclusion-names';
import { resolveMetricFamilies } from './metric-path';

export function exportOpenSloYaml(service: ServiceDefinition, config: SloSystemConfig): string {
  const tiersYaml = config.burnRateTiers
    .map(
      (t) => `      - name: ${t.name}
        severity: ${t.severity}
        burnRateThreshold: ${t.burnRateThreshold}
        longWindow: ${t.longWindowMinutes}m
        shortWindow: ${t.shortWindowMinutes}m`
    )
    .join('\n');

  return `apiVersion: openslo/v1
kind: SLO
metadata:
  name: ${service.id}-availability
  labels:
    team: ${service.ownerTeam}
spec:
  service: ${service.id}
  budgetingMethod: Occurrences
  timeWindow:
    - duration: ${service.windowDays}d
      isRolling: true
  objectives:
    - displayName: User-Visible Availability
      target: ${service.objective}
  alertPolicies:
    - name: multi-window-burn-rate
      conditions:
${tiersYaml}
`;
}

/** Label matchers that apply the enabled exclusions on the metric path (Appendix A.3). */
function exclusionMatchers(config: SloSystemConfig): string {
  const enabled = new Set(config.exclusions.filter((e) => e.enabled).map((e) => e.name));
  const matchers: string[] = [];
  if (enabled.has(EXCLUSION_CANARY)) matchers.push('rollout!="canary"');
  if (enabled.has(EXCLUSION_RATE_LIMIT)) matchers.push('status!="429"');
  return matchers.map((m) => `,${m}`).join('');
}

export function exportPrometheusRulesYaml(service: ServiceDefinition, config: SloSystemConfig): string {
  const budget = (1 - service.objective).toFixed(6);
  const families = resolveMetricFamilies(config.metricFamilies);
  const selector = `service="${service.id}"${exclusionMatchers(config)}`;
  const errorRate = (window: number) => `(
            sum(rate(${families.edgeErrors[0]}{${selector}}[${window}m]))
            / sum(rate(${families.edgeTotal[0]}{${selector}}[${window}m]))
          )`;
  const rules = config.burnRateTiers
    .map(
      (t) => `      - alert: ${service.id}_burn_rate_tier_${t.tier}
        expr: |
          ${errorRate(t.longWindowMinutes)} > (${t.burnRateThreshold} * ${budget})
          and
          ${errorRate(t.shortWindowMinutes)} > (${t.burnRateThreshold} * ${budget})
        labels:
          severity: ${t.severity}
          service: ${service.id}`
    )
    .join('\n');

  return `groups:
  - name: ${service.id}.slo
    rules:
${rules}
`;
}
