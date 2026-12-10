import Link from "next/link";
import { PrintButton } from "@/components/app/PrintButton";
import { Bars, BtnLink, Metric, MetricStrip, PageHeader, Panel, StatusDot } from "@/components/app/ui";
import { breakdown, type CustomerCategory, caseRef, OPEN_STATUSES, type RemovalBasis } from "@/lib/threats";
import { buildMonthlyReport, monthRange } from "@/ops/monthlyReport";
import { portal } from "@/portal/context";
import { statusTone } from "@/portal/view";

export const metadata = { title: "Rapport" };

const currentMonth = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" }).slice(0, 7);
const shift = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Monthly report from stored rows only (published cases, their events, completed scans). Print = PDF. */
export default async function PortalReport({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: param } = await searchParams;
  const month = param && /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : currentMonth();
  const { db, current, t, day, locale } = await portal();
  const { from, to } = monthRange(month);
  const [{ data: cases }, { data: events }, { data: scans }, { data: brands }] = await Promise.all([
    db.from("portal_cases").select("id, title, status, category, removal_basis, published_at, target_url").eq("org_id", current.orgId).limit(5000),
    db.from("portal_case_events").select("case_id, kind, to_status, created_at").eq("org_id", current.orgId).gte("created_at", from).lt("created_at", to).limit(5000),
    db.from("portal_scans").select("finished_at").eq("org_id", current.orgId).gte("finished_at", from).lt("finished_at", to).limit(5000),
    db.from("portal_brands").select("name").eq("org_id", current.orgId).order("name"),
  ]);
  const caseRows = (cases ?? []).map((c) => ({ id: c.id ?? "", title: c.title ?? "", status: c.status ?? "", created_at: c.published_at ?? "", category: c.category, removal_basis: c.removal_basis }));
  // A "finding shared" in this report is a published case (one per threat), by its publication date.
  const r = buildMonthlyReport({
    month,
    cases: caseRows,
    events: (events ?? []).map((e) => ({ case_id: e.case_id ?? "", kind: e.kind ?? "", to_status: e.to_status, created_at: e.created_at ?? "" })),
    findings: caseRows.map((c) => ({ first_seen: c.created_at, category: c.category })),
    scans: (scans ?? []).map((s) => ({ finished_at: s.finished_at, status: "done" })),
  });
  const basis = new Map(caseRows.map((c) => [c.id, c.removal_basis]));
  const outstanding = caseRows.filter((c) => (OPEN_STATUSES as readonly string[]).includes(c.status));
  const isCurrent = month === currentMonth();
  const monthName = new Date(`${month}-15T12:00:00Z`).toLocaleDateString(locale === "nl" ? "nl-NL" : "en-GB", { month: "long", year: "numeric", timeZone: "Europe/Amsterdam" });
  const opened = caseRows.filter((c) => c.created_at && c.created_at >= from && c.created_at < to);
  return (
    <>
      <PageHeader
        title={t.reports.monthly(monthName)}
        meta={<><span>{current.orgName}{brands?.length ? ` · ${brands.map((b) => b.name).join(", ")}` : ""}</span>{isCurrent && <StatusDot tone="warn">{t.reports.running}</StatusDot>}</>}
        actions={
          <span className="no-print flex gap-2">
            <BtnLink href={`/portal/report?month=${shift(month, -1)}`}>← {t.reports.prev}</BtnLink>
            {!isCurrent && <BtnLink href={`/portal/report?month=${shift(month, 1)}`}>{t.reports.next} →</BtnLink>}
            <PrintButton label={t.reports.pdf} />
          </span>
        }
      />
      <div className="space-y-6">
        <Panel title={t.reports.summary}>
          <p className="max-w-3xl text-[14px] leading-relaxed">{t.reports.summaryText({ opened: r.casesOpened, approvals: r.approvals, submissions: r.submissions, removed: r.removedVerified.length, open: r.openNow })}</p>
        </Panel>
        <MetricStrip cols={4}>
          <Metric label={t.reports.stats.shared} value={r.casesOpened} />
          <Metric label={t.reports.stats.approvals} value={r.approvals} />
          <Metric label={t.reports.stats.submissions} value={r.submissions} />
          <Metric label={t.reports.stats.removed} value={r.removedVerified.length} />
        </MetricStrip>
        <MetricStrip cols={3}>
          <Metric label={t.reports.stats.notRemoved} value={r.notRemoved} />
          <Metric label={t.reports.stats.open} value={r.openNow} />
          <Metric label={t.reports.stats.scans} value={r.scansCompleted} />
        </MetricStrip>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t.reports.removedList} flush>
            {r.removedVerified.length ? (
              <ul className="divide-y divide-line">
                {r.removedVerified.map((x) => (
                  <li key={`${x.caseId}-${x.at}`} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 text-[13px]">
                    <span><Link className="link" href={`/portal/threats/${x.caseId}`}>{x.title}</Link>{basis.get(x.caseId) && <span className="block text-[12px] text-muted">{t.removal[basis.get(x.caseId) as RemovalBasis]}</span>}</span>
                    <span className="num text-muted">{day(x.at)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="px-4 py-5 text-[13px] text-muted">{t.reports.removedEmpty}</p>}
          </Panel>
          <Panel title={t.reports.byCategory}>
            <Bars empty={t.overview.noData} items={breakdown(opened, (c) => c.category).map((b) => ({ key: b.key, value: b.value, label: t.category[b.key as CustomerCategory] ?? t.common.unknown }))} />
          </Panel>
        </div>
        <Panel title={t.reports.outstanding} flush>
          {outstanding.length ? (
            <table className="tbl-flush tbl-dense">
              <tbody>
                {outstanding.slice(0, 100).map((c) => (
                  <tr key={c.id}>
                    <td><Link className="link" href={`/portal/threats/${c.id}`}>{c.title}</Link> <span className="num ml-1 text-[12px] text-subtle">{caseRef(c.id)}</span></td>
                    <td className="text-right"><StatusDot tone={statusTone(c.status)}>{t.status[c.status] ?? c.status}</StatusDot></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="px-4 py-5 text-[13px] text-muted">{t.reports.outstandingEmpty}</p>}
        </Panel>
        <Panel title={t.reports.coverage}><p className="max-w-3xl text-[13px] text-muted">{t.reports.coverageText}</p></Panel>
      </div>
    </>
  );
}
