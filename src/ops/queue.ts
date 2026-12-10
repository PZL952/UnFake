/**
 * Review-queue rules (pure): priority bands, analyst decisions and when a reason is mandatory.
 * A priority score orders work; it is never a probability of fraud or infringement.
 */

export const HIGH = 60;
export const REVIEW = 30;
export const WATCHLIST = 20;

export function priorityBand(score: number): { key: "high" | "review" | "low"; label: string } {
  if (score >= HIGH) return { key: "high", label: "high priority" };
  if (score >= REVIEW) return { key: "review", label: "review" };
  return { key: "low", label: "low (not in the queue)" };
}

export const FINDING_DECISIONS = ["confirm", "watch", "request_evidence", "legitimate", "dismiss", "reopen", "reclassify", "merge", "publish", "unpublish"] as const;
export type FindingDecision = (typeof FINDING_DECISIONS)[number];

export interface DecisionInput {
  decision: FindingDecision;
  score: number;
  reviewStatus: string;
  category: string | null;
  reason: string;
  newCategory?: string;
  mergeTarget?: string;
}

export interface DecisionUpdate {
  review_status?: "new" | "watch" | "confirmed_threat" | "dismissed";
  human_category?: string | null;
  merged_into?: string | null;
  visible_to_customer?: boolean;
  review_note?: string;
}

/** Validates one decision and returns the row update, or the reason it is refused. */
export function applyDecision(i: DecisionInput): { update: DecisionUpdate } | { error: string } {
  const reason = i.reason.trim();
  const need = (why: string) => (reason.length < 5 ? { error: `a reason is required: ${why}` } : undefined);
  switch (i.decision) {
    case "confirm":
      if (i.score < REVIEW) {
        const e = need(`confirming a finding with priority ${i.score} (below ${REVIEW}) overrides the rules`);
        if (e) return e;
      }
      return { update: { review_status: "confirmed_threat", ...(reason ? { review_note: reason } : {}) } };
    case "watch":
      return { update: { review_status: "watch", ...(reason ? { review_note: reason } : {}) } };
    case "request_evidence": {
      const e = need("say which evidence is missing");
      if (e) return e;
      return { update: { review_status: "watch", review_note: `More evidence needed: ${reason}` } };
    }
    case "legitimate": {
      const e = need("say why it is legitimate (e.g. authorized retailer)");
      if (e) return e;
      return { update: { review_status: "dismissed", human_category: "potential_legitimate_reseller", review_note: `Legitimate: ${reason}` } };
    }
    case "dismiss":
      if (i.score >= HIGH || i.reviewStatus === "confirmed_threat") {
        const e = need(i.reviewStatus === "confirmed_threat" ? "dismissing a confirmed threat" : `dismissing a high-priority finding (${i.score})`);
        if (e) return e;
      }
      return { update: { review_status: "dismissed", ...(reason ? { review_note: reason } : {}) } };
    case "reopen":
      return { update: { review_status: "new" } };
    case "reclassify": {
      if (!i.newCategory) return { error: "choose a category" };
      if (i.newCategory === (i.category ?? "")) return { error: "that is already the category" };
      const e = need("reclassifying overrides the engine's category");
      if (e) return e;
      return { update: { human_category: i.newCategory, review_note: `Reclassified: ${reason}` } };
    }
    case "merge":
      if (!i.mergeTarget) return { error: "give the finding this duplicates" };
      return { update: { review_status: "dismissed", merged_into: i.mergeTarget, review_note: `Duplicate of ${i.mergeTarget}${reason ? `: ${reason}` : ""}` } };
    case "publish":
      return { update: { visible_to_customer: true } };
    case "unpublish":
      return { update: { visible_to_customer: false } };
  }
}

/** Decisions that may be applied to a whole domain/seller group at once. Confirming is always one by one. */
export const GROUP_DECISIONS: readonly FindingDecision[] = ["watch", "dismiss"];
