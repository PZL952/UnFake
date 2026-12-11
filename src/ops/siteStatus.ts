/**
 * Website availability statuses and the stored check record. Pure (no I/O), so reports and UI can import it; the
 * checker itself is in siteAvailability.ts.
 */
import type { Json } from "../lib/database.types";

export const SITE_STATUSES = ["live_webshop", "live_website", "offline", "blocked", "parked", "suspended", "redirected", "unknown"] as const;
export type SiteStatus = (typeof SITE_STATUSES)[number];

export const SITE_STATUS_LABEL: Record<SiteStatus, string> = {
  live_webshop: "Live webshop",
  live_website: "Live website (not a webshop)",
  offline: "Offline / DNS not resolving",
  blocked: "Access blocked / bot protection",
  parked: "Parked domain",
  suspended: "Suspended website",
  redirected: "Redirected",
  unknown: "Unknown",
};

/** Statuses that are not an active threat right now: left out of a report's active section by default. */
export function inactiveForReport(c: Pick<SiteCheck, "status" | "redirect"> | undefined | null): boolean {
  if (!c) return false;
  if (c.status === "offline" || c.status === "parked" || c.status === "suspended") return true;
  return c.status === "redirected" && c.redirect?.related !== true;
}

/** What is stored in findings.site_check (and shown in ops). */
export interface SiteCheck {
  status: SiteStatus;
  /** When this check ran (also findings.site_checked_at). */
  checkedAt: string;
  /** When the current status was last actually established (differs from checkedAt when a check was inconclusive). */
  verifiedAt?: string;
  httpStatus?: number;
  finalUrl?: string;
  checkedUrl: string;
  title?: string;
  reasons: string[];
  /** Shown as a warning: the status could not be (fully) verified in this check. */
  warning?: string;
  redirect?: { to: string; related: boolean; official: boolean };
  attempts: number;
  /** First failed check of a possible outage, kept until the site answers again or the outage is confirmed. */
  unreachableSince?: string;
  automatic?: boolean;
  /** Short history of earlier results (newest first), so changes over time stay visible. */
  history?: { at: string; status: SiteStatus; httpStatus?: number }[];
}

/** A finding whose availability could not be verified (never checked, unknown, blocked, or last check inconclusive). */
export function unverified(c: SiteCheck | null | undefined): boolean {
  return !c || c.status === "unknown" || c.status === "blocked" || Boolean(c.warning);
}

/** The stored check from findings.site_check, or null. */
export const siteCheckOf = (v: Json | null | undefined): SiteCheck | null => (v && typeof v === "object" && !Array.isArray(v) && "status" in v ? (v as unknown as SiteCheck) : null);
