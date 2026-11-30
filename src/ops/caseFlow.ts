/**
 * Case status machine. Enforcement only after customer approval under a valid written authorization;
 * "submitted" never becomes "removed" without an explicit verification step.
 */
export const CASE_STATUSES = ["investigating", "awaiting_approval", "approved", "submitted", "acknowledged", "removed", "not_removed", "closed"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  investigating: ["awaiting_approval", "closed"],
  awaiting_approval: ["investigating", "closed"], // approval itself goes through approve_case()
  approved: ["submitted", "closed"],
  submitted: ["acknowledged", "removed", "not_removed"],
  acknowledged: ["removed", "not_removed"],
  not_removed: ["submitted", "closed"],
  removed: ["closed", "submitted"], // re-submit if it comes back
  closed: ["investigating"],
};

export interface TransitionContext {
  hasValidAuthorization: boolean;
  hasEvidence: boolean;
  hasSubmittedComplaint: boolean;
  verification?: { checkedAt: string; observation: string };
}

/** Returns null when allowed, otherwise the reason it is blocked. */
export function transitionBlocker(from: CaseStatus, to: CaseStatus, ctx: TransitionContext): string | null {
  if (!TRANSITIONS[from].includes(to)) return `cannot go from ${from} to ${to}`;
  if (to === "awaiting_approval") {
    if (!ctx.hasValidAuthorization) return "no valid written authorization recorded for this brand";
    if (!ctx.hasEvidence) return "attach at least one piece of evidence first";
  }
  if (to === "submitted" && !ctx.hasSubmittedComplaint) return "record the manual submission of a complaint first";
  if (to === "removed" && !ctx.verification) return "removal needs a verification check of the target URL";
  return null;
}

export function authorizationValid(a: { valid_from: string; valid_until: string | null; revoked_at: string | null }, on = new Date()): boolean {
  const day = on.toISOString().slice(0, 10);
  return !a.revoked_at && a.valid_from <= day && (!a.valid_until || a.valid_until >= day);
}
