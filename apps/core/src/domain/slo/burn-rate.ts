import type { ServiceDefinition, SloSystemConfig } from '../types/services';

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

export function exportPrometheusRulesYaml(service: ServiceDefinition, config: SloSystemConfig): string {
  const budget = (1 - service.objective).toFixed(6);
  const rules = config.burnRateTiers
    .map(
      (t) => `      - alert: ${service.id}_burn_rate_tier_${t.tier}
        expr: |
          (
            sum(rate(edge_requests_failed{service="${service.id}"}[${t.longWindowMinutes}m]))
            / sum(rate(edge_requests_total{service="${service.id}"}[${t.longWindowMinutes}m]))
          ) > (${t.burnRateThreshold} * ${budget})
          and
          (
            sum(rate(edge_requests_failed{service="${service.id}"}[${t.shortWindowMinutes}m]))
            / sum(rate(edge_requests_total{service="${service.id}"}[${t.shortWindowMinutes}m]))
          ) > (${t.burnRateThreshold} * ${budget})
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
