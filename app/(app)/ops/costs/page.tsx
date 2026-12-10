import Link from "next/link";
import { DayColumns, EmptyState, Metric, MetricStrip, PageHeader, Panel, Segmented } from "@/components/app/ui";
import { requireStaff } from "@/lib/auth";
import { costs, usd } from "@/ops/dashboard";

export const metadata = { title: "Costs" };

const RANGES = { "7": 7, "30": 30, "90": 90 } as const;
const UUID = /^[0-9a-f-]{36}$/;

/** Estimated provider spend from each scan's budget report. Provider invoices remain the source of truth. */
export default async function Costs({ searchParams }: { searchParams: Promise<{ days?: string; org?: string; provider?: string }> }) {
  const sp = await searchParams;
  const days = RANGES[(sp.days ?? "30") as keyof typeof RANGES] ?? 30;
  const { db } = await requireStaff();
  const now = new Date();
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  let q = db.from("scans").select("id, created_at, status, usage, org_id, kind, brands(name), organizations(name, stage)").gte("created_at", since).order("created_at", { ascending: false }).limit(3000);
  if (sp.org && UUID.test(sp.org)) q = q.eq("org_id", sp.org);
  const [{ data: scans }, { data: orgs }] = await Promise.all([q, db.from("organizations").select("id, name").in("stage", ["customer", "prospect"]).order("name")]);
  const rows = (scans ?? []).map((s) => ({
    ...s,
    usage: sp.provider ? (Array.isArray(s.usage) ? (s.usage as { provider?: string }[]).filter((u) => u.provider === sp.provider) : []) : s.usage,
  }));
  const spend = costs(rows, days, now);
  const scanUsd = (u: unknown) => (Array.isArray(u) ? (u as { estUsd?: number }[]).reduce((a, x) => a + (Number(x.estUsd) || 0), 0) : 0);
  const perOrg = new Map<string, { name: string; stage: string; usd: number; scans: number }>();
  for (const s of rows) {
    const o = perOrg.get(s.org_id) ?? { name: s.organizations?.name ?? "?", stage: s.organizations?.stage ?? "", usd: 0, scans: 0 };
    o.usd += scanUsd(s.usage);
    o.scans += 1;
    perOrg.set(s.org_id, o);
  }
  const providers = [...new Set((scans ?? []).flatMap((s) => (Array.isArray(s.usage) ? (s.usage as { provider?: string }[]).map((u) => u.provider ?? "") : [])))].filter(Boolean).sort();
  const link = (p: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ days: String(days), org: sp.org, provider: sp.provider, ...p })) if (v) u.set(k, v);
    return `/ops/costs?${u}`;
  };

  return (
    <>
      <PageHeader
        title="Costs"
        description="Estimated from each scan's budget report (search, image and AI calls). These are estimates, not invoiced amounts: check provider invoices for the real figure."
        actions={<Segmented label="Period" active={String(days)} items={Object.keys(RANGES).map((d) => ({ key: d, label: `${d} days`, href: link({ days: d }) }))} />}
      />
      <div className="space-y-6">
        <form className="flex flex-wrap items-end gap-3 text-[12.5px]">
          <input type="hidden" name="days" value={days} />
          <label className="w-56"><span className="text-[11.5px] text-muted">Customer or prospect</span><select name="org" defaultValue={sp.org ?? ""}><option value="">All</option>{(orgs ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          <label className="w-44"><span className="text-[11.5px] text-muted">Provider</span><select name="provider" defaultValue={sp.provider ?? ""}><option value="">All</option>{providers.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
          <button type="submit" className="rounded-lg border border-line-strong px-3 py-1.5 font-[540]">Apply</button>
        </form>
        <MetricStrip cols={4}>
          <Metric label="Estimated spend" value={usd(spend.total)} sub={`last ${days} days`} />
          <Metric label="Scans" value={rows.length} sub={`${rows.filter((s) => s.status === "failed").length} failed`} />
          <Metric label="Per scan (average)" value={rows.length ? usd(spend.total / rows.length) : "–"} />
          <Metric label="Provider errors" value={spend.perProvider.reduce((a, p) => a + p.errors, 0)} attention={spend.perProvider.some((p) => p.errors > 0)} />
        </MetricStrip>
        <Panel title="Estimated spend per day (USD)">
          <DayColumns columns={spend.perDay.map((d) => ({ label: d.label, value: Math.round((d.values[0] ?? 0) * 100) / 100 }))} caption={`Estimated spend per day, last ${days} days`} tableLabels={{ day: "Day", count: "USD", table: "Show as table" }} />
        </Panel>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="By provider" flush>
            {spend.perProvider.length ? (
              <table className="tbl-flush">
                <thead><tr><th>Provider</th><th className="text-right">Requests</th><th className="text-right">Errors</th><th className="text-right">USD</th></tr></thead>
                <tbody>{spend.perProvider.map((p) => <tr key={p.provider}><td>{p.provider}</td><td className="num text-right">{p.requests}</td><td className={`num text-right ${p.errors ? "text-alert-ink" : ""}`}>{p.errors}</td><td className="num text-right">{usd(p.usd)}</td></tr>)}</tbody>
              </table>
            ) : (
              <EmptyState title="No scans in this period" />
            )}
          </Panel>
          <Panel title="By customer or prospect" flush>
            {perOrg.size ? (
              <table className="tbl-flush tbl-hover">
                <thead><tr><th>Organization</th><th>Stage</th><th className="text-right">Scans</th><th className="text-right">USD</th></tr></thead>
                <tbody>{[...perOrg.entries()].sort((a, b) => b[1].usd - a[1].usd).map(([id, o]) => <tr key={id}><td><Link className="hover:underline" href={link({ org: id })}>{o.name}</Link></td><td className="text-muted">{o.stage}</td><td className="num text-right">{o.scans}</td><td className="num text-right">{usd(o.usd)}</td></tr>)}</tbody>
              </table>
            ) : (
              <EmptyState title="No scans in this period" />
            )}
          </Panel>
        </div>
        <Panel title="Most expensive scans" flush>
          <table className="tbl-flush tbl-hover">
            <thead><tr><th>Scan</th><th>Brand</th><th>Kind</th><th>Status</th><th className="text-right">USD</th></tr></thead>
            <tbody>
              {[...rows].sort((a, b) => scanUsd(b.usage) - scanUsd(a.usage)).slice(0, 15).map((s) => (
                <tr key={s.id}><td><Link className="hover:underline" href={`/ops/scans/${s.id}`}>{new Date(s.created_at).toLocaleDateString("nl-NL")}</Link></td><td>{s.brands?.name}</td><td className="text-muted">{s.kind}</td><td className="text-muted">{s.status}</td><td className="num text-right">{usd(scanUsd(s.usage))}</td></tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="text-muted">No scans in this period.</td></tr>}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
