import { t } from '@cha-bagan/i18n';
import type { Remediation, RemediationResult, SagaStageRecord } from '../../domain/ports';
import type { RemediationAction } from '../../domain/types/incident';

export class GitPrRemediationAdapter implements Remediation {
  public readonly adapterName = 'git-pr-saga';

  async execute(params: {
    action: RemediationAction;
    dryRun?: boolean;
    selfHealEnabled?: boolean;
  }): Promise<RemediationResult> {
    const prNumber = `PR-${params.action.id.slice(-4)}`;
    const branch = `fix/revert-${params.action.id.toLowerCase()}`;
    const field = params.action.parameters['field'] ?? 'unknown';
    const beforeValue =
      params.action.parameters['currentValue'] ??
      params.action.parameters['beforeValue'] ??
      'unknown';
    const revertTo = params.action.parameters['revertTo'] ?? 'unknown';
    const conflictingField = params.action.parameters['mergeConflictField'];
    const silentRegressionMinutes = Number(
      params.action.parameters['silentRegressionMinutes'] ?? 0
    );
    const silentRegressionPredicted = silentRegressionMinutes >= 10;
    const now = () => new Date().toISOString();

    if (params.dryRun) {
      return {
        executed: false,
        revertedBySelfHeal: false,
        prNumber,
        prStatus: 'open',
        message: t('en', 'remediation.gitPr.dryRun', {
          prNumber,
          target: params.action.target,
        }),
      };
    }

    const simulateFailureAt = params.action.parameters['simulateSagaFailure'];
    const plannedStages: Array<{ stage: string; detail: string }> = [
      {
        stage: 'create_branch',
        detail: t('en', 'remediation.gitPr.stageCreateBranch', { branch }),
      },
      {
        stage: 'commit_revert',
        detail: t('en', 'remediation.gitPr.stageCommitRevert', { field, revertTo }),
      },
      {
        stage: 'open_pr',
        detail: t('en', 'remediation.gitPr.stageOpenPr', { prNumber }),
      },
      {
        stage: 'ci_checks',
        detail: t('en', 'remediation.gitPr.stageCiChecks', { prNumber }),
      },
      {
        stage: 'merge_pr',
        detail:
          conflictingField && conflictingField !== field
            ? t('en', 'remediation.gitPr.stageFieldMerged', {
                prNumber,
                field,
                otherField: conflictingField,
              })
            : t('en', 'remediation.gitPr.stageMergePr', { prNumber }),
      },
      {
        stage: 'gitops_sync',
        detail: silentRegressionPredicted
          ? t('en', 'remediation.gitPr.stageSilentRegression', {
              target: params.action.target,
              minutes: silentRegressionMinutes,
            })
          : t('en', 'remediation.gitPr.stageGitopsSync', { target: params.action.target }),
      },
    ];

    const sagaStages: SagaStageRecord[] = [];
    if (conflictingField && conflictingField === field) {
      return {
        executed: false,
        revertedBySelfHeal: false,
        prNumber,
        prStatus: 'conflict',
        conflictResolution: 'unresolved',
        silentRegressionPredicted,
        message: t('en', 'remediation.gitPr.mergeConflictUnresolved', {
          prNumber,
          field,
        }),
        sagaStages,
      };
    }

    for (const step of plannedStages) {
      if (simulateFailureAt === step.stage) {
        sagaStages.push({
          stage: step.stage,
          status: 'failed',
          timestamp: now(),
          detail: t('en', 'remediation.gitPr.sagaFailed', {
            stage: step.stage,
            target: params.action.target,
          }),
        });
        // Compensate completed stages in reverse order (R11)
        const completed = sagaStages.filter((s) => s.status === 'completed').reverse();
        for (const done of completed) {
          sagaStages.push({
            stage: done.stage,
            status: 'compensated',
            timestamp: now(),
            detail: t('en', 'remediation.gitPr.stageCompensated', {
              stage: done.stage,
              target: params.action.target,
            }),
          });
        }
        return {
          executed: false,
          revertedBySelfHeal: false,
          prNumber,
          prStatus: 'closed',
          message: t('en', 'remediation.gitPr.sagaFailed', {
            stage: step.stage,
            target: params.action.target,
          }),
          sagaStages,
        };
      }
      sagaStages.push({
        stage: step.stage,
        status: 'completed',
        timestamp: now(),
        detail: step.detail,
      });
    }

    return {
      executed: true,
      revertedBySelfHeal: false,
      prNumber,
      prStatus: 'merged',
      conflictResolution: conflictingField && conflictingField !== field ? 'field_merged' : 'none',
      silentRegressionPredicted,
      message: t('en', 'remediation.gitPr.merged', {
        prNumber,
        target: params.action.target,
      }),
      beforeValue,
      afterValue: revertTo,
      sagaStages,
    };
  }

  async compensate(params: {
    action: RemediationAction;
    previousResult: RemediationResult;
  }): Promise<{ compensated: boolean; message: string }> {
    return {
      compensated: true,
      message: t('en', 'remediation.gitPr.compensated', {
        prNumber: params.previousResult.prNumber ?? 'PR',
        target: params.action.target,
      }),
    };
  }
}
