/**
 * Shared, pure business logic for published threats (cases) used by the customer portal, the ops workspace and
 * reports. One definition per metric so every screen and report counts the same way (docs/DATA_MODEL.md).
 * No node-only imports: bundled for the browser too.
 */

export const CUSTOMER_CATEGORIES = [
  "fraudulent_webshop",
  "brand_impersonation",
  "suspected_counterfeit",
  "unauthorized_content",
  "social_impersonation",
  "suspicious_advertisement",
  "design_infringement",
  "unauthorized_reseller",
] as const;
export type CustomerCategory = (typeof CUSTOMER_CATEGORIES)[number];

export const RISK_LEVELS = ["low", "medium", "high"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** The customer-facing lifecycle. "Detected" is the finding; a published case starts at "Investigated". */
export const STAGES = ["detected", "investigated", "awaiting_approval", "approved", "submitted", "in_progress", "removed", "verified"] as const;
export type Stage = (typeof STAGES)[number];

/** Side states that leave the main path. */
export type SideState = "info_requested" | "rejected" | "not_removed" | "withdrawn" | "closed";

export const REMOVAL_BASES = ["recipient_confirmed", "independently_verified", "inaccessible", "already_inactive", "not_attributable"] as const;
export type RemovalBasis = (typeof REMOVAL_BASES)[number];
/** Bases that count as a successful removal by Unfake; the others never do. */
export const SUCCESS_BASES: readonly string[] = ["recipient_confirmed", "independently_verified"];

export interface StageInfo {
  /** Index into STAGES of the furthest step reached (for the stepper). */
  step: number;
  stage: Stage;
  side?: SideState;
}

export function caseStage(status: string, removalBasis?: string | null): StageInfo {
  const at = (stage: Stage, side?: SideState): StageInfo => ({ step: STAGES.indexOf(stage), stage, side });
  switch (status) {
    case "investigating":
      return at("investigated");
    case "awaiting_approval":
      return at("awaiting_approval");
    case "info_requested":
      return at("awaiting_approval", "info_requested");
    case "rejected":
      return at("awaiting_approval", "rejected");
    case "approved":
      return at("approved");
    case "submitted":
      return at("submitted");
    case "acknowledged":
      return at("in_progress");
    case "removed":
      return removalBasis === "independently_verified" ? at("verified") : at("removed");
    case "not_removed":
      return at("in_progress", "not_removed");
    case "withdrawn":
      return at("investigated", "withdrawn");
    default:
      return at("investigated", "closed");
  }
}

/** Status groups (counting is per case, never per URL). */
export const OPEN_STATUSES = ["investigating", "awaiting_approval", "info_requested", "approved", "submitted", "acknowledged", "not_removed"] as const;
export const ENFORCEMENT_STATUSES = ["approved", "submitted", "acknowledged"] as const;
export const NEEDS_CUSTOMER = ["awaiting_approval"] as const;

export const isRemovalSuccess = (c: { status: string; removal_basis?: string | null }) => c.status === "removed" && SUCCESS_BASES.includes(c.removal_basis ?? "");

export interface MetricCase {
  id: string;
  status: string;
  category: string | null;
  target_url: string;
  removal_basis: string | null;
  published_at: string | null;
  submitted_at: string | null;
  removed_at: string | null;
}

export interface CustomerMetrics {
  activeThreats: number;
  newThreats: number;
  pendingApprovals: number;
  takedownsInProgress: number;
  removed: number;
  removedVerified: number;
  historical: number;
  /** Median days from submission to removal; undefined below MIN_FOR_AVERAGE removals (not enough data). */
  medianRemovalDays?: number;
  removalSample: number;
}

export const MIN_FOR_AVERAGE = 3;

/**
 * Customer metrics from published cases. `since` bounds "new" and "removed in range"; other counts are current
 * state. Each case counts once, however many URLs or findings it contains.
 */
export function customerMetrics(cases: MetricCase[], since: Date): CustomerMetrics {
  const t = since.getTime();
  const open = cases.filter((c) => (OPEN_STATUSES as readonly string[]).includes(c.status));
  const removedCases = cases.filter((c) => isRemovalSuccess(c));
  const durations = removedCases
    .filter((c) => c.submitted_at && c.removed_at)
    .map((c) => (Date.parse(c.removed_at as string) - Date.parse(c.submitted_at as string)) / 86_400_000)
    .filter((d) => d >= 0)
    .sort((a, b) => a - b);
  const mid = Math.floor(durations.length / 2);
  const median = durations.length % 2 ? durations[mid] : ((durations[mid - 1] ?? 0) + (durations[mid] ?? 0)) / 2;
  return {
    activeThreats: open.length,
    newThreats: cases.filter((c) => c.published_at && Date.parse(c.published_at) >= t).length,
    pendingApprovals: cases.filter((c) => c.status === "awaiting_approval").length,
    takedownsInProgress: cases.filter((c) => (ENFORCEMENT_STATUSES as readonly string[]).includes(c.status)).length,
    removed: removedCases.filter((c) => !c.removed_at || Date.parse(c.removed_at) >= t).length,
    removedVerified: removedCases.filter((c) => c.removal_basis === "independently_verified" && (!c.removed_at || Date.parse(c.removed_at) >= t)).length,
    historical: cases.length - open.length,
    medianRemovalDays: durations.length >= MIN_FOR_AVERAGE ? Math.round((median ?? 0) * 10) / 10 : undefined,
    removalSample: durations.length,
  };
}

const TZ = "Europe/Amsterdam";
export const dayKey = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });

/** Counts per day (Amsterdam) over the last `days` days for the given timestamps. */
export function perDay(timestamps: (string | null | undefined)[], days: number, now: Date, locale: "nl" | "en" = "nl") {
  const out: { key: string; label: string; value: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    out.push({ key: dayKey(d), label: d.toLocaleDateString(locale === "nl" ? "nl-NL" : "en-GB", { timeZone: TZ, day: "numeric", month: "short" }).replace(".", ""), value: 0 });
  }
  const idx = new Map(out.map((b, i) => [b.key, i]));
  for (const ts of timestamps) {
    if (!ts) continue;
    const i = idx.get(dayKey(new Date(ts)));
    if (i !== undefined) (out[i] as { value: number }).value++;
  }
  return out;
}

/** Counts per key, largest first. */
export function breakdown<T>(rows: T[], key: (r: T) => string | null | undefined): { key: string; value: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r) || "other";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([k, value]) => ({ key: k, value })).sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
}

const PLATFORM_NAMES: [RegExp, string][] = [
  [/(^|\.)amazon\./, "Amazon"],
  [/(^|\.)bol\.com$/, "bol"],
  [/(^|\.)ebay\./, "eBay"],
  [/(^|\.)marktplaats\.nl$/, "Marktplaats"],
  [/(^|\.)2dehands\.be$/, "2dehands"],
  [/(^|\.)aliexpress\./, "AliExpress"],
  [/(^|\.)alibaba\./, "Alibaba"],
  [/(^|\.)temu\./, "Temu"],
  [/(^|\.)etsy\./, "Etsy"],
  [/(^|\.)vinted\./, "Vinted"],
  [/(^|\.)dhgate\./, "DHgate"],
  [/(^|\.)shein\./, "Shein"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)facebook\.com$/, "Facebook"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)adstransparency\.google\.com$/, "Google Ads"],
  [/(^|\.)google\./, "Google"],
  [/(^|\.)pinterest\./, "Pinterest"],
  [/(^|\.)youtube\.com$/, "YouTube"],
];

/** Platform name for a URL: a marketplace or social network, a Meta ad, or "website" for a standalone site. */
export function platformOf(url: string): { kind: "marketplace" | "social" | "ads" | "website"; name: string } {
  let host = "";
  try {
    const u = new URL(url);
    host = u.hostname.replace(/^www\./, "");
    if (host.endsWith("facebook.com") && u.pathname.startsWith("/ads/library")) return { kind: "ads", name: "Meta Ads" };
  } catch {
    return { kind: "website", name: url };
  }
  for (const [re, name] of PLATFORM_NAMES) {
    if (re.test(host)) {
      const kind = ["Instagram", "Facebook", "TikTok", "Pinterest", "YouTube"].includes(name) ? "social" : name === "Google Ads" ? "ads" : "marketplace";
      return { kind, name };
    }
  }
  return { kind: "website", name: host };
}

/** Default customer category for an internal (deterministic or analyst) finding category. The analyst confirms it. */
export function suggestCustomerCategory(internal: string | null | undefined, url: string): CustomerCategory {
  const p = platformOf(url);
  if (p.kind === "ads") return "suspicious_advertisement";
  if (p.kind === "social") return "social_impersonation";
  switch (internal) {
    case "suspected_fake_webshop":
      return "fraudulent_webshop";
    case "suspected_impersonation":
      return "brand_impersonation";
    case "suspected_counterfeit_listing":
      return "suspected_counterfeit";
    case "suspected_copied_content":
      return "unauthorized_content";
    default:
      return p.kind === "marketplace" ? "suspected_counterfeit" : "brand_impersonation";
  }
}

/** Stable sha-like short reference for a case shown to customers (UF-XXXXXX), derived from its id. */
export const caseRef = (id: string) => `UF-${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

/** Grouping key for the review queue: standalone sites by domain; marketplace and social items by seller or listing. */
export function queueGroupKey(f: { brand_id: string; registrable_domain: string; url: string; facts?: unknown }): string {
  const p = platformOf(f.url);
  if (p.kind === "website") return `${f.brand_id}|site|${f.registrable_domain}`;
  const seller = ((f.facts ?? {}) as { seller?: string }).seller?.trim().toLowerCase();
  return seller ? `${f.brand_id}|seller|${f.registrable_domain}|${seller}` : `${f.brand_id}|listing|${f.url}`;
}
