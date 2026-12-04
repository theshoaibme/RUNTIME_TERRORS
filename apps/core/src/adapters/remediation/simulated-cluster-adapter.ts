import type { Remediation, RemediationResult } from '../../domain/ports';
import type { RemediationAction } from '../../domain/types/incident';

export class SimulatedClusterRemediationAdapter implements Remediation {
  public readonly adapterName = 'simulated-cluster';

  async execute(params: {
    action: RemediationAction;
    dryRun?: boolean;
    selfHealEnabled?: boolean;
  }): Promise<RemediationResult> {
    if (params.dryRun) {
      return {
        executed: false,
        revertedBySelfHeal: false,
        message: `Dry-run succeeded for ${params.action.action} on ${params.action.target}`,
      };
    }

    if (params.selfHealEnabled && params.action.parameters['via'] !== 'git_pr') {
      return {
        executed: false,
        revertedBySelfHeal: true,
        message: `Out-of-band edit on ${params.action.target} reverted by GitOps self-heal controller`,
      };
    }

    return {
      executed: true,
      revertedBySelfHeal: false,
      message: `Executed ${params.action.action} on ${params.action.target}`,
      beforeValue: params.action.parameters['field'] ? '20' : undefined,
      afterValue: params.action.parameters['revertTo'] ?? 'applied',
    };
  }

  async compensate(params: {
    action: RemediationAction;
    previousResult: RemediationResult;
  }): Promise<{ compensated: boolean; message: string }> {
    return {
      compensated: true,
      message: `Compensated ${params.action.action} on ${params.action.target} (restored ${params.previousResult.beforeValue ?? 'prior state'})`,
    };
  }
}
