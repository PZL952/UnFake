/**
 * Case status machine. Enforcement only after customer approval under a valid written authorization;
 * "submitted" never becomes "removed" without either the recipient's confirmation or our own verification.
 * Customer decisions (approved / rejected / info_requested) go through decide_case() in the database.
 */
export const CASE_STATUSES = [
  "investigating",
  "awaiting_approval",
  "info_requested",
  "rejected",
  "approved",
  "submitted",
  "acknowledged",
  "removed",
  "not_removed",
  "withdrawn",
  "closed",
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  investigating: ["awaiting_approval", "withdrawn", "closed"],
  awaiting_approval: ["investigating", "withdrawn", "closed"],
  info_requested: ["awaiting_approval", "investigating", "withdrawn", "closed"],
  rejected: ["investigating", "closed"],
  approved: ["submitted", "withdrawn", "closed"],
  submitted: ["acknowledged", "removed", "not_removed", "withdrawn"],
  acknowledged: ["removed", "not_removed", "withdrawn"],
  not_removed: ["submitted", "closed"],
  removed: ["closed", "submitted"], // re-submit if it comes back
  withdrawn: ["investigating"],
  closed: ["investigating"], // reopen
};

export interface TransitionContext {
  hasValidAuthorization: boolean;
  hasEvidence: boolean;
  hasSubmittedComplaint: boolean;
  /** The case is visible to the customer (published). Approval requests need it. */
  published?: boolean;
  /** How the removal is known (required for "removed"). */
  removalBasis?: string;
  /** Latest verification check since the last status change (needed for "independently_verified"). */
  verification?: { checkedAt: string; observation: string; outcome?: string };
  /** A response from the recipient was recorded (needed for "recipient_confirmed"). */
  hasRecipientResponse?: boolean;
}

/** Returns null when allowed, otherwise the reason it is blocked. */
export function transitionBlocker(from: CaseStatus, to: CaseStatus, ctx: TransitionContext): string | null {
  if (!TRANSITIONS[from]?.includes(to)) return `cannot go from ${from} to ${to}`;
  if (to === "awaiting_approval") {
    if (!ctx.hasValidAuthorization) return "no valid written authorization recorded for this brand";
    if (!ctx.hasEvidence) return "attach at least one piece of customer-visible evidence first";
    if (ctx.published === false) return "publish the case to the customer first (customer summary, category, risk)";
  }
  if (to === "submitted" && !ctx.hasSubmittedComplaint) return "record the manual submission of a complaint first";
  if (to === "removed") {
    if (ctx.removalBasis === "recipient_confirmed") {
      if (!ctx.hasRecipientResponse) return "record the recipient's response (confirming removal) first";
    } else if (ctx.removalBasis === "independently_verified") {
      if (!ctx.verification) return "removal needs a verification check of the target URL";
    } else return "choose how the removal is known: confirmed by the recipient or independently verified";
  }
  return null;
}

export function authorizationValid(a: { valid_from: string; valid_until: string | null; revoked_at: string | null }, on = new Date()): boolean {
  const day = on.toISOString().slice(0, 10);
  return !a.revoked_at && a.valid_from <= day && (!a.valid_until || a.valid_until >= day);
}
