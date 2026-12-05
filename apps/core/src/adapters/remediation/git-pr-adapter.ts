import { t } from '@cha-bagan/i18n';
import type { Remediation, RemediationResult, SagaStageRecord } from '../../domain/ports';
import type { RemediationAction } from '../../domain/types/incident';

export type GitProvider = 'github' | 'gitlab' | 'gitea' | 'bitbucket' | 'custom';

export interface GitHubIntegrationConfig {
  provider: GitProvider;
  baseUrl: string;
  enabled: boolean;
  owner: string;
  repo: string;
  baseBranch: string;
  token: string;
}

const DEFAULT_GIT_API_BASES: Record<GitProvider, string> = {
  github: 'https://api.github.com',
  gitlab: 'https://gitlab.com/api/v4',
  gitea: 'https://gitea.com/api/v1',
  bitbucket: 'https://api.bitbucket.org/2.0',
  custom: '',
};

export class GitPrRemediationAdapter implements Remediation {
  public readonly adapterName = 'git-pr-saga';
  private githubConfig: GitHubIntegrationConfig = {
    provider: 'github',
    baseUrl: '',
    enabled: false,
    owner: '',
    repo: '',
    baseBranch: 'main',
    token: '',
  };

  private resolveApiBase(provider: GitProvider, customBase?: string): string {
    const trimmed = (customBase ?? '').trim().replace(/\/$/, '');
    if (trimmed) return trimmed;
    return DEFAULT_GIT_API_BASES[provider] || DEFAULT_GIT_API_BASES.github;
  }

  private authHeaders(provider: GitProvider, token: string): Record<string, string> {
    if (provider === 'gitlab') {
      return { 'PRIVATE-TOKEN': token, 'Content-Type': 'application/json' };
    }
    if (provider === 'gitea') {
      return { Authorization: `token ${token}`, 'Content-Type': 'application/json' };
    }
    return {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'cha-bagan-ops-ai',
      'Content-Type': 'application/json',
    };
  }

  public getPublicConfig(): {
    provider: GitProvider;
    baseUrl: string;
    enabled: boolean;
    owner: string;
    repo: string;
    baseBranch: string;
    hasToken: boolean;
    tokenMasked: string;
  } {
    const hasToken = Boolean(this.githubConfig.token);
    const tok = this.githubConfig.token;
    const tokenMasked =
      hasToken && tok.length >= 10 ? `${tok.slice(0, 6)}...${tok.slice(-4)}` : hasToken ? '****' : '';
    return {
      provider: this.githubConfig.provider,
      baseUrl: this.githubConfig.baseUrl,
      enabled: this.githubConfig.enabled,
      owner: this.githubConfig.owner,
      repo: this.githubConfig.repo,
      baseBranch: this.githubConfig.baseBranch || 'main',
      hasToken,
      tokenMasked,
    };
  }

  public getInternalConfig(): GitHubIntegrationConfig {
    return { ...this.githubConfig };
  }

  public updateConfig(patch: Partial<GitHubIntegrationConfig>): void {
    if (patch.provider) this.githubConfig.provider = patch.provider;
    if (typeof patch.baseUrl === 'string') this.githubConfig.baseUrl = patch.baseUrl.trim();
    if (typeof patch.enabled === 'boolean') this.githubConfig.enabled = patch.enabled;
    if (typeof patch.owner === 'string') this.githubConfig.owner = patch.owner.trim();
    if (typeof patch.repo === 'string') this.githubConfig.repo = patch.repo.trim();
    if (typeof patch.baseBranch === 'string' && patch.baseBranch.trim()) {
      this.githubConfig.baseBranch = patch.baseBranch.trim();
    }
    if (typeof patch.token === 'string' && patch.token.trim()) {
      this.githubConfig.token = patch.token.trim();
    }
  }

  public async verifyUserToken(params: {
    provider?: GitProvider;
    baseUrl?: string;
    token?: string;
  }): Promise<{
    ok: boolean;
    provider: GitProvider;
    username: string;
    name: string;
    email: string;
    message: string;
  }> {
    const provider = params.provider ?? 'github';
    const token = (params.token ?? '').trim();
    const apiBase = this.resolveApiBase(provider, params.baseUrl);
    if (!token || !apiBase) {
      return {
        ok: false,
        provider,
        username: '',
        name: '',
        email: '',
        message: 'Provider base URL and access token are required.',
      };
    }
    try {
      const userEndpoint = `${apiBase}/user`;
      const res = await fetch(userEndpoint, {
        headers: this.authHeaders(provider, token),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        return {
          ok: false,
          provider,
          username: '',
          name: '',
          email: '',
          message: `Authentication failed (HTTP ${res.status})`,
        };
      }
      const data = (await res.json()) as {
        login?: string;
        username?: string;
        name?: string;
        email?: string;
      };
      const username = data.login || data.username || 'git-operator';
      return {
        ok: true,
        provider,
        username,
        name: data.name || username,
        email: data.email || `${username}@${provider}.local`,
        message: `Verified via ${provider}`,
      };
    } catch (err) {
      return {
        ok: false,
        provider,
        username: '',
        name: '',
        email: '',
        message: err instanceof Error ? err.message : 'Git authentication failed',
      };
    }
  }

  public async testConnection(override?: Partial<GitHubIntegrationConfig>): Promise<{
    ok: boolean;
    status: number;
    provider: GitProvider;
    repoFullName: string;
    defaultBranch: string;
    latencyMs: number;
    message: string;
  }> {
    const provider = override?.provider ?? this.githubConfig.provider;
    const apiBase = this.resolveApiBase(provider, override?.baseUrl ?? this.githubConfig.baseUrl);
    const owner = (override?.owner?.trim() || this.githubConfig.owner).trim();
    const repo = (override?.repo?.trim() || this.githubConfig.repo).trim();
    const token = (override?.token?.trim() || this.githubConfig.token).trim();
    if (!owner || !repo || !token || !apiBase) {
      return {
        ok: false,
        status: 400,
        provider,
        repoFullName: owner && repo ? `${owner}/${repo}` : '',
        defaultBranch: '',
        latencyMs: 0,
        message: 'Provider, owner/namespace, repo, and token are required.',
      };
    }
    const start = Date.now();
    try {
      const repoUrl =
        provider === 'gitlab'
          ? `${apiBase}/projects/${encodeURIComponent(`${owner}/${repo}`)}`
          : provider === 'bitbucket'
            ? `${apiBase}/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
            : `${apiBase}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
      const res = await fetch(repoUrl, {
        headers: this.authHeaders(provider, token),
        signal: AbortSignal.timeout(5000),
      });
      const latencyMs = Math.max(1, Date.now() - start);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return {
          ok: false,
          status: res.status,
          provider,
          repoFullName: `${owner}/${repo}`,
          defaultBranch: '',
          latencyMs,
          message: text.slice(0, 180) || `${provider} HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        full_name?: string;
        path_with_namespace?: string;
        default_branch?: string;
        mainbranch?: { name?: string };
        permissions?: { push?: boolean };
      };
      return {
        ok: true,
        status: res.status,
        provider,
        repoFullName: data.full_name || data.path_with_namespace || `${owner}/${repo}`,
        defaultBranch: data.default_branch || data.mainbranch?.name || 'main',
        latencyMs,
        message: data.permissions?.push
          ? `Connected to ${provider} (write access verified)`
          : `Connected to ${provider}`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        provider,
        repoFullName: `${owner}/${repo}`,
        defaultBranch: '',
        latencyMs: Math.max(1, Date.now() - start),
        message: err instanceof Error ? err.message : `${provider} connection failed`,
      };
    }
  }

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

    // If live Git integration is enabled & configured, open a real Pull/Merge Request
    if (
      this.githubConfig.enabled &&
      this.githubConfig.owner &&
      this.githubConfig.repo &&
      this.githubConfig.token
    ) {
      const { provider, baseUrl, owner, repo, baseBranch, token } = this.githubConfig;
      const apiBase = this.resolveApiBase(provider, baseUrl);
      const headers = this.authHeaders(provider, token);
      const filePath = `remediations/${params.action.id.toLowerCase()}.json`;
      const payloadJson = JSON.stringify(
        {
          actionId: params.action.id,
          target: params.action.target,
          field,
          beforeValue,
          revertTo,
          timestamp: now(),
        },
        null,
        2
      );
      const prTitle = `[CHA-BAGAN OPS AI] ${params.action.action} ${params.action.target}`;
      const prBody = `Automated remediation PR for \`${params.action.target}\` (\`${field}\`: \`${beforeValue}\` → \`${revertTo}\`).`;

      try {
        if (provider === 'gitlab') {
          const projectId = encodeURIComponent(`${owner}/${repo}`);
          const brRes = await fetch(`${apiBase}/projects/${projectId}/repository/branches`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ branch, ref: baseBranch }),
            signal: AbortSignal.timeout(5000),
          });
          if (!brRes.ok && brRes.status !== 400) {
            return {
              executed: false,
              revertedBySelfHeal: false,
              prStatus: 'failed',
              message: `GitLab branch creation failed (${brRes.status})`,
              beforeValue,
              afterValue: revertTo,
              sagaStages,
            };
          }
          const commitRes = await fetch(`${apiBase}/projects/${projectId}/repository/commits`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              branch,
              commit_message: `chore(ops): ${params.action.action} ${params.action.target}`,
              actions: [{ action: 'upsert', file_path: filePath, content: payloadJson }],
            }),
            signal: AbortSignal.timeout(5000),
          });
          if (!commitRes.ok) {
            return {
              executed: false,
              revertedBySelfHeal: false,
              prStatus: 'failed',
              message: `GitLab commit failed (${commitRes.status})`,
              beforeValue,
              afterValue: revertTo,
              sagaStages,
            };
          }
          const mrRes = await fetch(`${apiBase}/projects/${projectId}/merge_requests`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              source_branch: branch,
              target_branch: baseBranch,
              title: prTitle,
              description: prBody,
            }),
            signal: AbortSignal.timeout(5000),
          });
          if (!mrRes.ok) {
            return {
              executed: false,
              revertedBySelfHeal: false,
              prStatus: 'failed',
              message: `GitLab MR creation failed (${mrRes.status})`,
              beforeValue,
              afterValue: revertTo,
              sagaStages,
            };
          }
          const mrData = (await mrRes.json()) as { iid?: number; web_url?: string };
          const livePrNumber = mrData.iid ? `!${mrData.iid}` : prNumber;
          return {
            executed: true,
            revertedBySelfHeal: false,
            prNumber: livePrNumber,
            prStatus: 'open',
            prUrl: mrData.web_url,
            conflictResolution: conflictingField && conflictingField !== field ? 'field_merged' : 'none',
            silentRegressionPredicted,
            message: mrData.web_url
              ? `Opened GitLab MR ${livePrNumber}: ${mrData.web_url}`
              : t('en', 'remediation.gitPr.merged', { prNumber: livePrNumber, target: params.action.target }),
            beforeValue,
            afterValue: revertTo,
            sagaStages,
          };
        }

        // GitHub, GitHub Enterprise (custom), and Gitea/Forgejo compatible REST flow
        const repoPrefix =
          provider === 'gitea'
            ? `${apiBase}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
            : `${apiBase}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
        const refRes = await fetch(
          `${repoPrefix}/git/ref/heads/${encodeURIComponent(baseBranch)}`,
          { headers, signal: AbortSignal.timeout(5000) }
        );
        if (!refRes.ok) {
          return {
            executed: false,
            revertedBySelfHeal: false,
            prStatus: 'failed',
            message: `Git ref lookup failed (${refRes.status})`,
            beforeValue,
            afterValue: revertTo,
            sagaStages,
          };
        }
        const refData = (await refRes.json()) as { object?: { sha?: string } };
        const baseSha = refData.object?.sha;
        if (!baseSha) {
          return {
            executed: false,
            revertedBySelfHeal: false,
            prStatus: 'failed',
            message: 'Git base branch SHA missing',
            beforeValue,
            afterValue: revertTo,
            sagaStages,
          };
        }

        const createRefRes = await fetch(`${repoPrefix}/git/refs`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: baseSha }),
          signal: AbortSignal.timeout(5000),
        });
        if (!createRefRes.ok && createRefRes.status !== 422) {
          return {
            executed: false,
            revertedBySelfHeal: false,
            prStatus: 'failed',
            message: `Git branch creation failed (${createRefRes.status})`,
            beforeValue,
            afterValue: revertTo,
            sagaStages,
          };
        }

        const contentB64 = Buffer.from(payloadJson).toString('base64');
        const putRes = await fetch(`${repoPrefix}/contents/${filePath}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            message: `chore(ops): ${params.action.action} ${params.action.target}`,
            content: contentB64,
            branch,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (!putRes.ok) {
          return {
            executed: false,
            revertedBySelfHeal: false,
            prStatus: 'failed',
            message: `Git file commit failed (${putRes.status})`,
            beforeValue,
            afterValue: revertTo,
            sagaStages,
          };
        }

        const prRes = await fetch(`${repoPrefix}/pulls`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: prTitle,
            head: branch,
            base: baseBranch,
            body: prBody,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (!prRes.ok) {
          return {
            executed: false,
            revertedBySelfHeal: false,
            prStatus: 'failed',
            message: `Git PR creation failed (${prRes.status})`,
            beforeValue,
            afterValue: revertTo,
            sagaStages,
          };
        }
        const prData = (await prRes.json()) as { number?: number; html_url?: string };
        const livePrNumber = prData.number ? `#${prData.number}` : prNumber;
        return {
          executed: true,
          revertedBySelfHeal: false,
          prNumber: livePrNumber,
          prStatus: 'open',
          prUrl: prData.html_url,
          conflictResolution: conflictingField && conflictingField !== field ? 'field_merged' : 'none',
          silentRegressionPredicted,
          message: prData.html_url
            ? `Opened ${provider} PR ${livePrNumber}: ${prData.html_url}`
            : t('en', 'remediation.gitPr.merged', { prNumber: livePrNumber, target: params.action.target }),
          beforeValue,
          afterValue: revertTo,
          sagaStages,
        };
      } catch (err) {
        return {
          executed: false,
          revertedBySelfHeal: false,
          prStatus: 'failed',
          message: err instanceof Error ? err.message : 'Git API request failed',
          beforeValue,
          afterValue: revertTo,
          sagaStages,
        };
      }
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
    const prRef = params.previousResult.prNumber ?? 'PR';
    if (
      this.githubConfig.enabled &&
      this.githubConfig.owner &&
      this.githubConfig.repo &&
      this.githubConfig.token &&
      (prRef.startsWith('#') || prRef.startsWith('!'))
    ) {
      const { provider, baseUrl, owner, repo, token } = this.githubConfig;
      const apiBase = this.resolveApiBase(provider, baseUrl);
      const headers = this.authHeaders(provider, token);
      const num = prRef.slice(1);
      try {
        if (provider === 'gitlab' && prRef.startsWith('!')) {
          const projectId = encodeURIComponent(`${owner}/${repo}`);
          await fetch(`${apiBase}/projects/${projectId}/merge_requests/${num}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ state_event: 'close' }),
            signal: AbortSignal.timeout(5000),
          });
        } else if (prRef.startsWith('#')) {
          await fetch(
            `${apiBase}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${num}`,
            {
              method: 'PATCH',
              headers,
              body: JSON.stringify({ state: 'closed' }),
              signal: AbortSignal.timeout(5000),
            }
          );
        }
      } catch {
        // Best-effort live PR close during Saga compensation
      }
    }
    return {
      compensated: true,
      message: t('en', 'remediation.gitPr.compensated', {
        prNumber: prRef,
        target: params.action.target,
      }),
    };
  }
}
