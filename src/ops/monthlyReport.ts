/**
 * Monthly customer report, computed only from stored rows (no estimates, no extrapolation).
 * Counts are based on event timestamps within the month in Europe/Amsterdam.
 */

export interface ReportInput {
  month: string; // "YYYY-MM"
  cases: { id: string; title: string; status: string; created_at: string }[];
  events: { case_id: string; kind: string; to_status: string | null; created_at: string }[];
  findings: { first_seen: string; category: string | null }[];
  scans: { finished_at: string | null; status: string }[];
}

export interface MonthlyReport {
  month: string;
  from: string;
  to: string;
  scansCompleted: number;
  findingsShared: number;
  findingsByCategory: Record<string, number>;
  casesOpened: number;
  approvals: number;
  submissions: number;
  removedVerified: { caseId: string; title: string; at: string }[];
  notRemoved: number;
  openNow: number;
}

const CLOSED = new Set(["removed", "not_removed", "closed"]);

/** Month boundaries in Europe/Amsterdam as UTC ISO strings. */
export function monthRange(month: string): { from: string; to: string } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error(`invalid month ${month}`);
  const [y, m] = month.split("-").map(Number) as [number, number];
  const local = (year: number, mon: number) => {
    // Offset of Amsterdam at the start of that month (CET +1 or CEST +2).
    const probe = new Date(Date.UTC(year, mon - 1, 1, 12));
    const name = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Amsterdam", timeZoneName: "shortOffset" }).formatToParts(probe).find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
    const offsetH = Number(name.replace("GMT", "") || 0);
    return new Date(Date.UTC(year, mon - 1, 1, -offsetH)).toISOString();
  };
  return { from: local(y, m), to: m === 12 ? local(y + 1, 1) : local(y, m + 1) };
}

export function buildMonthlyReport(input: ReportInput): MonthlyReport {
  const { from, to } = monthRange(input.month);
  // Compare instants, not strings: the database returns "+00:00" offsets, which sort differently from "Z".
  const [f, t] = [Date.parse(from), Date.parse(to)];
  const inMonth = (iso: string | null) => {
    const at = iso === null ? NaN : Date.parse(iso);
    return at >= f && at < t;
  };
  const title = new Map(input.cases.map((c) => [c.id, c.title]));
  const changes = input.events.filter((e) => inMonth(e.created_at));
  const findings = input.findings.filter((f) => inMonth(f.first_seen));
  const byCat: Record<string, number> = {};
  for (const f of findings) byCat[f.category ?? "unassessed"] = (byCat[f.category ?? "unassessed"] ?? 0) + 1;
  return {
    month: input.month,
    from,
    to,
    scansCompleted: input.scans.filter((s) => s.status === "done" && inMonth(s.finished_at)).length,
    findingsShared: findings.length,
    findingsByCategory: byCat,
    casesOpened: input.cases.filter((c) => inMonth(c.created_at)).length,
    approvals: changes.filter((e) => e.kind === "status_change" && e.to_status === "approved").length,
    submissions: changes.filter((e) => e.kind === "submission_recorded").length,
    removedVerified: changes
      .filter((e) => e.kind === "status_change" && e.to_status === "removed")
      .map((e) => ({ caseId: e.case_id, title: title.get(e.case_id) ?? "", at: e.created_at })),
    notRemoved: changes.filter((e) => e.kind === "status_change" && e.to_status === "not_removed").length,
    openNow: input.cases.filter((c) => !CLOSED.has(c.status)).length,
  };
}
