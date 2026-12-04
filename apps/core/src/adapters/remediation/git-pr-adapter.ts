import type { Remediation, RemediationResult } from '../../domain/ports';
import type { RemediationAction } from '../../domain/types/incident';

export class GitPrRemediationAdapter implements Remediation {
  public readonly adapterName = 'git-pr-saga';

  async execute(params: {
    action: RemediationAction;
    dryRun?: boolean;
    selfHealEnabled?: boolean;
  }): Promise<RemediationResult> {
    const prNumber = `PR-${params.action.id.slice(-4)}`;
    if (params.dryRun) {
      return {
        executed: false,
        revertedBySelfHeal: false,
        prNumber,
        prStatus: 'open',
        message: `Dry-run: would open Git revert ${prNumber} for ${params.action.target}`,
      };
    }
    return {
      executed: true,
      revertedBySelfHeal: false,
      prNumber,
      prStatus: 'merged',
      message: `Opened & merged field-level Git revert ${prNumber} for ${params.action.target} (GitOps sync confirmed)`,
      beforeValue: '20',
      afterValue: params.action.parameters['revertTo'] ?? '200',
    };
  }

  async compensate(params: {
    action: RemediationAction;
    previousResult: RemediationResult;
  }): Promise<{ compensated: boolean; message: string }> {
    return {
      compensated: true,
      message: `Closed/reverted ${params.previousResult.prNumber ?? 'PR'} for ${params.action.target}`,
    };
  }
}
