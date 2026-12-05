import type { RequestObservation, RequestOutcome } from '../types/telemetry';

const RATE_LIMITED_STATUS = '429';

/** True when the outcome is a success, in either the coarse (`success`) or HTTP-status (2xx) form. */
export function isSuccessOutcome(outcome: RequestOutcome | string): boolean {
  if (outcome === 'success') return true;
  return /^2\d\d$/.test(outcome);
}

/** True when the mesh shed the request before the application saw it (Appendix B: x-envoy-ratelimited). */
export function isMeshRateLimited(request: Pick<RequestObservation, 'mesh_rejected' | 'outcome'>): boolean {
  return request.mesh_rejected || request.outcome === RATE_LIMITED_STATUS;
}
