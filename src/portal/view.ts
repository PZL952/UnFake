import type { Tone } from "@/components/app/ui";
import type { RiskLevel } from "@/lib/threats";

/** Status → dot tone, shared by portal and ops: red = needs someone, amber = waiting/in progress, green = resolved. */
export function statusTone(status: string | null | undefined): Tone {
  switch (status) {
    case "awaiting_approval":
    case "info_requested":
      return "alert";
    case "approved":
    case "submitted":
    case "acknowledged":
      return "warn";
    case "removed":
      return "ok";
    case "investigating":
      return "info";
    default:
      return "neutral";
  }
}

export const riskLevel = (r: string | null | undefined): 0 | 1 | 2 | 3 => (r === "high" ? 3 : r === "medium" ? 2 : r === "low" ? 1 : 0);
export const isRisk = (r: string | null | undefined): r is RiskLevel => r === "low" || r === "medium" || r === "high";

/** Status filter groups used by the threats list and overview drill-downs. */
export const STATUS_GROUPS: Record<string, string[]> = {
  open: ["investigating", "awaiting_approval", "info_requested", "approved", "submitted", "acknowledged", "not_removed"],
  needs: ["awaiting_approval"],
  enforcement: ["approved", "submitted", "acknowledged"],
  done: ["removed", "rejected", "withdrawn", "closed"],
};
