import type { LocalizedMessage, RemediationAction } from '../types/incident';
import type { AutonomyLevel, OperatorRole } from '../types/services';
import type { ChangeEventRecord } from '../types/telemetry';

export interface SafetyContext {
  action: RemediationAction;
  autonomyLevel: AutonomyLevel;
  actor: string;
  actorRole?: OperatorRole;
  approvalRole?: OperatorRole;
  isHumanApproved: boolean;
  alreadyAppliedIdempotencyKey: boolean;
  recentChange?: ChangeEventRecord;
  now: Date;
  humanRecencyMinutes: number;
  gitopsSyncWindowSeconds: number;
  emergencyPatterns: string[];
  killSwitchActive: boolean;
}

export interface SafetyDecision {
  allowed: boolean;
  isIdempotentReplay?: boolean;
  guardName: string;
  reason?: LocalizedMessage;
}

export interface SafetyGuard {
  readonly name: string;
  evaluate(ctx: SafetyContext): SafetyDecision | null; // null = pass to next guard
}

export const HumanRecencyGuard: SafetyGuard = {
  name: 'human-recency',
  evaluate(ctx) {
    if (ctx.isHumanApproved) return null;
    if (!ctx.recentChange) return null;
    const isHuman = (ctx.recentChange.actor_type ?? 'human') === 'human';
    if (!isHuman) return null;

    const committedMs = new Date(ctx.recentChange.committed_at).getTime();
    const minutesAgo = Math.max(0, Math.round((ctx.now.getTime() - committedMs) / 60000));
    if (minutesAgo < ctx.humanRecencyMinutes) {
      return {
        allowed: false,
        guardName: 'human-recency',
        reason: {
          key: 'guard.humanRecency',
          params: {
            principal: ctx.recentChange.author,
            minutesAgo,
            threshold: ctx.humanRecencyMinutes,
          },
        },
      };
    }
    return null;
  },
};

export const EmergencyPatternGuard: SafetyGuard = {
  name: 'emergency',
  evaluate(ctx) {
    if (ctx.isHumanApproved) return null;
    if (!ctx.recentChange) return null;
    const msgLower = ctx.recentChange.message.toLowerCase();
    const matchedPattern = ctx.emergencyPatterns.find((p) => msgLower.includes(p.toLowerCase()));
    if (ctx.recentChange.is_emergency || matchedPattern) {
      return {
        allowed: false,
        guardName: 'emergency',
        reason: {
          key: 'guard.emergency',
          params: {
            pattern: matchedPattern ?? 'emergency',
          },
        },
      };
    }
    return null;
  },
};

export const SelfHealOwnershipGuard: SafetyGuard = {
  name: 'self-heal-ownership',
  evaluate(ctx) {
    // Out-of-band direct cluster mutations against a self-heal-owned object are ALWAYS refused
    // (must go through Git PR Saga, not direct cluster edit)
    if (ctx.recentChange?.self_heal_enabled && ctx.action.action === 'roll_back' && ctx.action.parameters['via'] !== 'git_pr') {
      return {
        allowed: false,
        guardName: 'self-heal-ownership',
        reason: {
          key: 'guard.selfHeal',
          params: {
            target: ctx.action.target,
            windowSec: ctx.gitopsSyncWindowSeconds,
          },
        },
      };
    }
    return null;
  },
};

export const SyncWindowGuard: SafetyGuard = {
  name: 'sync-window',
  evaluate(ctx) {
    if (ctx.recentChange?.sync_window_active && !ctx.isHumanApproved) {
      return {
        allowed: false,
        guardName: 'sync-window',
        reason: {
          key: 'guard.syncWindow',
          params: {
            target: ctx.action.target,
          },
        },
      };
    }
    return null;
  },
};

export const IdempotencyGuard: SafetyGuard = {
  name: 'idempotency',
  evaluate(ctx) {
    if (ctx.alreadyAppliedIdempotencyKey) {
      return {
        allowed: true,
        isIdempotentReplay: true,
        guardName: 'idempotency',
        reason: {
          key: 'guard.idempotency',
          params: { key: ctx.action.idempotencyKey },
        },
      };
    }
    return null;
  },
};

export const BlastRadiusGuard: SafetyGuard = {
  name: 'blast-radius',
  evaluate(ctx) {
    if (ctx.isHumanApproved) return null;
    if (ctx.action.blastRadiusScope === 'mesh_wide' || ctx.action.blastRadiusScope === 'service') {
      if (ctx.action.idempotencyClass !== 'idempotent' || ctx.action.action === 'quarantine') {
        return {
          allowed: false,
          guardName: 'blast-radius',
          reason: {
            key: 'guard.blastRadius',
            params: { target: ctx.action.target },
          },
        };
      }
    }
    return null;
  },
};

export const AutonomyLevelGuard: SafetyGuard = {
  name: 'autonomy-level',
  evaluate(ctx) {
    if (ctx.killSwitchActive || ctx.autonomyLevel === 'L0') {
      return {
        allowed: false,
        guardName: 'autonomy-level',
        reason: {
          key: 'guard.autonomy',
          params: {
            level: ctx.killSwitchActive ? 'L0' : ctx.autonomyLevel,
            action: ctx.action.action,
          },
        },
      };
    }
    if ((ctx.autonomyLevel === 'L1' || ctx.autonomyLevel === 'L2') && !ctx.isHumanApproved) {
      return {
        allowed: false,
        guardName: 'autonomy-level',
        reason: {
          key: 'guard.autonomy',
          params: {
            level: ctx.autonomyLevel,
            action: ctx.action.action,
          },
        },
      };
    }
    // L3: only idempotent + reversible + non-broad actions can run without approval
    if (
      ctx.autonomyLevel === 'L3' &&
      !ctx.isHumanApproved &&
      (ctx.action.idempotencyClass !== 'idempotent' || ctx.action.reversibility !== 'reversible')
    ) {
      return {
        allowed: false,
        guardName: 'autonomy-level',
        reason: {
          key: 'guard.autonomy',
          params: {
            level: 'L3',
            action: ctx.action.action,
          },
        },
      };
    }
    return null;
  },
};

export const ApprovalGuard: SafetyGuard = {
  name: 'approval',
  evaluate(ctx) {
    if (ctx.action.requiresApproval && !ctx.isHumanApproved) {
      return {
        allowed: false,
        guardName: 'approval',
        reason: {
          key: 'guard.approval',
          params: {
            role: ctx.approvalRole ?? '',
            action: ctx.action.action,
          },
        },
      };
    }
    return null;
  },
};

export class SafetyChain {
  private readonly guards: SafetyGuard[];

  constructor(guards?: SafetyGuard[]) {
    this.guards = guards ?? [
      IdempotencyGuard,
      HumanRecencyGuard,
      EmergencyPatternGuard,
      SelfHealOwnershipGuard,
      SyncWindowGuard,
      BlastRadiusGuard,
      AutonomyLevelGuard,
      ApprovalGuard,
    ];
  }

  evaluate(ctx: SafetyContext): SafetyDecision {
    for (const guard of this.guards) {
      const decision = guard.evaluate(ctx);
      if (decision !== null) {
        return decision;
      }
    }
    return {
      allowed: true,
      guardName: 'all-passed',
    };
  }
}
