import type { IncidentStatus } from '../types/incident';

const ALLOWED_TRANSITIONS: Record<IncidentStatus, readonly IncidentStatus[]> = {
  DETECTED: ['ATTRIBUTING', 'ESCALATED'],
  ATTRIBUTING: ['ATTRIBUTED', 'NEEDS_REVIEW', 'ESCALATED'],
  ATTRIBUTED: ['PLANNING', 'NEEDS_REVIEW', 'ESCALATED'],
  NEEDS_REVIEW: ['ATTRIBUTING', 'ESCALATED'],
  PLANNING: ['AWAITING_APPROVAL', 'EXECUTING', 'ESCALATED', 'NEEDS_REVIEW'],
  AWAITING_APPROVAL: ['EXECUTING', 'NEEDS_REVIEW', 'ESCALATED'],
  EXECUTING: ['VERIFYING', 'ESCALATED'],
  VERIFYING: ['RESOLVED', 'PLANNING', 'ESCALATED'],
  RESOLVED: ['ATTRIBUTING'], // Only via explicit reopen
  ESCALATED: ['PLANNING', 'ATTRIBUTING'], // When human resumes ownership
};

export class InvalidStateTransitionError extends Error {
  public readonly currentStatus: IncidentStatus;
  public readonly targetStatus: IncidentStatus;

  constructor(currentStatus: IncidentStatus, targetStatus: IncidentStatus, reason?: string) {
    super(
      reason ??
        `Invalid transition from ${currentStatus} to ${targetStatus}`
    );
    this.name = 'InvalidStateTransitionError';
    this.currentStatus = currentStatus;
    this.targetStatus = targetStatus;
  }
}

export function canTransition(from: IncidentStatus, to: IncidentStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(
  from: IncidentStatus,
  to: IncidentStatus,
  context?: { hasVerification?: boolean; hasClosure?: boolean; isReopen?: boolean }
): void {
  if (!canTransition(from, to)) {
    throw new InvalidStateTransitionError(from, to);
  }
  if (to === 'RESOLVED') {
    if (!context?.hasVerification) {
      throw new InvalidStateTransitionError(
        from,
        to,
        'Cannot transition to RESOLVED without a recorded verification'
      );
    }
    if (!context?.hasClosure) {
      throw new InvalidStateTransitionError(
        from,
        to,
        'Cannot transition to RESOLVED without a recorded closure'
      );
    }
  }
  if (from === 'RESOLVED' && to === 'ATTRIBUTING' && !context?.isReopen) {
    throw new InvalidStateTransitionError(
      from,
      to,
      'RESOLVED incident can only return to ATTRIBUTING via explicit reopen'
    );
  }
}
