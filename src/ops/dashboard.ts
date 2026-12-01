/** Pure helpers for the ops dashboard: day buckets in Amsterdam time, finding and cost series, the to-do list. */

const TZ = "Europe/Amsterdam";
const dayKey = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ }); // YYYY-MM-DD
const dayLabel = (d: Date) => d.toLocaleDateString("nl-NL", { timeZone: TZ, day: "numeric", month: "short" }).replace(".", "");

/** The last `days` calendar days (Amsterdam), oldest first. */
export function lastDays(days: number, now: Date): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    out.push({ key: dayKey(d), label: dayLabel(d) });
  }
  return out;
}

export const HIGH_SCORE = 60;
export const REVIEW_SCORE = 30;

/** New findings per day (by first seen), split into score >= 60 and 30–59. Lower scores are left out. */
export function findingsPerDay(rows: { first_seen: string; score: number }[], days: number, now: Date) {
  const buckets = lastDays(days, now);
  const idx = new Map(buckets.map((b, i) => [b.key, i]));
  const high = buckets.map(() => 0);
  const review = buckets.map(() => 0);
  for (const r of rows) {
    const i = idx.get(dayKey(new Date(r.first_seen)));
    if (i === undefined) continue;
    if (r.score >= HIGH_SCORE) high[i] = (high[i] ?? 0) + 1;
    else if (r.score >= REVIEW_SCORE) review[i] = (review[i] ?? 0) + 1;
  }
  return buckets.map((b, i) => ({ label: b.label, values: [high[i] ?? 0, review[i] ?? 0] }));
}

export interface UsageRow {
  provider: string;
  kind: string;
  requests: number;
  errors: number;
  estUsd: number;
}

/** Estimated spend per day (scan start date) and per provider, from the scans' usage reports. */
export function costs(scans: { created_at: string; usage: unknown }[], days: number, now: Date) {
  const buckets = lastDays(days, now);
  const idx = new Map(buckets.map((b, i) => [b.key, i]));
  const perDay = buckets.map(() => 0);
  const perProvider = new Map<string, { usd: number; requests: number; errors: number }>();
  for (const s of scans) {
    const i = idx.get(dayKey(new Date(s.created_at)));
    if (i === undefined) continue;
    for (const u of Array.isArray(s.usage) ? (s.usage as UsageRow[]) : []) {
      const usd = Number(u.estUsd) || 0;
      perDay[i] = (perDay[i] ?? 0) + usd;
      const p = perProvider.get(u.provider) ?? { usd: 0, requests: 0, errors: 0 };
      p.usd += usd;
      p.requests += Number(u.requests) || 0;
      p.errors += Number(u.errors) || 0;
      perProvider.set(u.provider, p);
    }
  }
  return {
    perDay: buckets.map((b, i) => ({ label: b.label, values: [perDay[i] ?? 0] })),
    perProvider: [...perProvider.entries()].map(([provider, v]) => ({ provider, ...v })).sort((a, b) => b.usd - a.usd || b.requests - a.requests),
    total: perDay.reduce((a, b) => a + b, 0),
  };
}

export interface TodoCounts {
  scanRequests: number;
  toReview: number;
  awaitingApproval: number;
  looksRemoved: number;
  draftComplaints: number;
  failedScans: number;
  customersWithoutAuthorization: number;
}

/** What needs a human today, most urgent first; only items with something to do. */
export function todoItems(c: TodoCounts): { key: keyof TodoCounts; text: string; href: string; count: number }[] {
  const items: { key: keyof TodoCounts; text: string; href: string; count: number }[] = [
    { key: "looksRemoved", count: c.looksRemoved, text: "submitted cases look removed: confirm and tell the customer", href: "/ops/cases?status=submitted" },
    { key: "draftComplaints", count: c.draftComplaints, text: "complaint drafts not sent yet", href: "/ops/cases?status=approved" },
    { key: "toReview", count: c.toReview, text: "new findings to review (score 30+)", href: "/ops/findings" },
    { key: "scanRequests", count: c.scanRequests, text: "free scan requests from the website", href: "/ops/requests" },
    { key: "customersWithoutAuthorization", count: c.customersWithoutAuthorization, text: "customer brands without a valid authorization", href: "/ops/orgs?stage=customer" },
    { key: "awaitingApproval", count: c.awaitingApproval, text: "cases waiting for customer approval (follow up if old)", href: "/ops/cases?status=awaiting_approval" },
    { key: "failedScans", count: c.failedScans, text: "scans failed in the last 7 days", href: "/ops/scans" },
  ];
  return items.filter((i) => i.count > 0);
}

export const CASE_PIPELINE = ["investigating", "awaiting_approval", "approved", "submitted", "acknowledged", "not_removed", "removed", "closed"] as const;

export const usd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
