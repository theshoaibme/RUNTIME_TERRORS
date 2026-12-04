import { t } from '@cha-bagan/i18n';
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
        message: t('en', 'remediation.simulated.dryRun', {
          action: params.action.action,
          target: params.action.target,
        }),
      };
    }

    if (params.selfHealEnabled && params.action.parameters['via'] !== 'git_pr') {
      return {
        executed: false,
        revertedBySelfHeal: true,
        message: t('en', 'remediation.simulated.selfHealReverted', {
          target: params.action.target,
        }),
      };
    }

    return {
      executed: true,
      revertedBySelfHeal: false,
      message: t('en', 'remediation.simulated.executed', {
        action: params.action.action,
        target: params.action.target,
      }),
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
      message: t('en', 'remediation.simulated.compensated', {
        action: params.action.action,
        target: params.action.target,
        priorState: params.previousResult.beforeValue ?? 'prior state',
      }),
    };
  }
}
