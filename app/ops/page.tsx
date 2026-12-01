import Link from "next/link";
import { BarList, ColumnChart, Stat, Tabs } from "@/components/charts";
import { CATEGORY_LABEL, Card, fmtDate, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { authorizationValid } from "@/ops/caseFlow";
import { CASE_PIPELINE, costs, findingsPerDay, REVIEW_SCORE, todoItems, usd } from "@/ops/dashboard";
import { RECHECK_STATUSES } from "@/ops/recheck";

export const metadata = { title: "Overview" };

const TABS = ["today", "findings", "cases", "costs"] as const;
type Tab = (typeof TABS)[number];
const DAYS = 30;

export default async function Overview({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "today";
  const { db } = await requireStaff();
  const now = new Date();
  const since = new Date(now.getTime() - DAYS * 86_400_000).toISOString();
  const week = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const head = { count: "exact" as const, head: true };
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

  const [requests, customers, prospects, running, failedScans, drafts, openFindings, recentFindings, cases, scans, customerBrands] = await Promise.all([
    count(db.from("scan_requests").select("id", head).eq("status", "new")),
    count(db.from("organizations").select("id", head).eq("stage", "customer")),
    count(db.from("organizations").select("id", head).eq("stage", "prospect")),
    count(db.from("scans").select("id", head).in("status", ["queued", "running"])),
    count(db.from("scans").select("id", head).eq("status", "failed").gte("created_at", week)),
    count(db.from("complaints").select("id", head).eq("status", "draft")),
    db.from("findings").select("id, registrable_domain, score, category, url, last_seen, brands(id, name)").eq("review_status", "new").gte("score", REVIEW_SCORE).order("score", { ascending: false }).limit(5000),
    db.from("findings").select("first_seen, score").gte("first_seen", since).gte("score", REVIEW_SCORE).limit(10000),
    db.from("cases").select("id, title, status, updated_at, organizations(name)").order("updated_at", { ascending: false }).limit(2000),
    db.from("scans").select("created_at, status, usage").gte("created_at", since).limit(2000),
    db.from("brands").select("id, name, org_id, organizations!inner(name, stage), authorizations(valid_from, valid_until, revoked_at)").eq("organizations.stage", "customer"),
  ]);

  const open = openFindings.data ?? [];
  const caseRows = cases.data ?? [];
  // Latest automatic re-check per open submitted case: "looks removed" waits for the operator.
  const recheckIds = caseRows.filter((c) => (RECHECK_STATUSES as readonly string[]).includes(c.status)).map((c) => c.id);
  const { data: checks } = recheckIds.length
    ? await db.from("case_events").select("case_id, data, created_at").eq("kind", "verification").in("case_id", recheckIds).order("created_at", { ascending: false }).limit(2000)
    : { data: [] };
  const latest = new Map<string, string | undefined>();
  for (const e of checks ?? []) if (!latest.has(e.case_id)) latest.set(e.case_id, (e.data as { outcome?: string } | null)?.outcome);
  const looksRemoved = caseRows.filter((c) => latest.get(c.id) === "looks_removed");
  const noAuth = (customerBrands.data ?? []).filter((b) => !(b.authorizations ?? []).some((a) => authorizationValid(a)));
  const domains = new Set(open.map((f) => `${f.brands?.id}|${f.registrable_domain}`));

  const todo = todoItems({
    scanRequests: requests,
    toReview: domains.size,
    awaitingApproval: caseRows.filter((c) => c.status === "awaiting_approval").length,
    looksRemoved: looksRemoved.length,
    draftComplaints: drafts,
    failedScans,
    customersWithoutAuthorization: noAuth.length,
  });
  const openCases = caseRows.filter((c) => !["removed", "closed"].includes(c.status));
  const spend = costs(scans.data ?? [], DAYS, now);
  const perDay = findingsPerDay(recentFindings.data ?? [], DAYS, now);

  const tabs = [
    { key: "today", label: "Today", href: "/ops", count: todo.length },
    { key: "findings", label: "Findings", href: "/ops?tab=findings", count: domains.size },
    { key: "cases", label: "Cases", href: "/ops?tab=cases", count: openCases.length },
    { key: "costs", label: "Costs", href: "/ops?tab=costs" },
  ];

  return (
    <>
      <h1>Overview</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="To review" value={domains.size} hint="domains, score 30+" href="/ops/findings" tone={domains.size ? "attention" : undefined} />
        <Stat label="Open cases" value={openCases.length} hint={`${looksRemoved.length} look removed`} href="/ops/cases" />
        <Stat label="Customers" value={customers} hint={`${prospects} prospects`} href="/ops/orgs?stage=customer" />
        <Stat label={`Spend, last ${DAYS} days`} value={usd(spend.total)} hint={`${running} scan(s) running`} href="/ops?tab=costs" />
      </div>
      <Tabs tabs={tabs} active={tab} />

      {tab === "today" && (
        <div className="grid gap-6 md:grid-cols-5">
          <Card title="To do" className="md:col-span-3">
            {todo.length ? (
              <ul className="divide-y divide-stone-100">
                {todo.map((t) => (
                  <li key={t.key}>
                    <Link href={t.href} className="flex items-center gap-3 py-2.5 hover:bg-stone-50">
                      <span className="w-10 text-right text-xl font-semibold tabular-nums">{t.count}</span>
                      <span className="flex-1 text-sm text-stone-700">{t.text}</span>
                      <span className="text-stone-400" aria-hidden>›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-stone-500">Nothing waiting. New findings and re-checks arrive with the next scan.</p>
            )}
          </Card>
          <Card title="Highest scores to review" className="md:col-span-2" actions={<Link className="link text-sm" href="/ops/findings">All</Link>}>
            <ul className="space-y-2 text-sm">
              {[...new Map(open.map((f) => [`${f.brands?.id}|${f.registrable_domain}`, f])).values()].slice(0, 6).map((f) => (
                <li key={f.id} className="flex items-center gap-2">
                  <span className="w-7 font-semibold tabular-nums">{f.score}</span>
                  <Link className="link flex-1 truncate" href={`/ops/findings/${f.id}`}>{f.registrable_domain}</Link>
                  <span className="hidden text-xs text-stone-500 sm:inline">{f.brands?.name}</span>
                </li>
              ))}
              {!open.length && <li className="text-stone-500">Nothing to review.</li>}
            </ul>
          </Card>
          {looksRemoved.length > 0 && (
            <Card title="Look removed: confirm" className="md:col-span-5">
              <ul className="space-y-1 text-sm">
                {looksRemoved.slice(0, 10).map((c) => (
                  <li key={c.id}><Link className="link" href={`/ops/cases/${c.id}`}>{c.title}</Link> <span className="text-stone-500">· {c.organizations?.name}</span></li>
                ))}
              </ul>
            </Card>
          )}
          {noAuth.length > 0 && (
            <Card title="Customer brands without authorization" className="md:col-span-5">
              <ul className="space-y-1 text-sm">
                {noAuth.slice(0, 8).map((b) => (
                  <li key={b.id}><Link className="link" href={`/ops/brands/${b.id}`}>{b.name}</Link> <span className="text-stone-500">· {b.organizations?.name}: ask them to sign in the portal (Machtiging)</span></li>
                ))}
              </ul>
              {noAuth.length > 8 && <Link className="link mt-2 inline-block text-sm" href="/ops/orgs?stage=customer">and {noAuth.length - 8} more on the customers list</Link>}
            </Card>
          )}
        </div>
      )}

      {tab === "findings" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title={`New findings per day, last ${DAYS} days`} className="md:col-span-2">
            <ColumnChart columns={perDay} series={["Score 60+", "Score 30–59"]} caption="New findings per day by score band" />
          </Card>
          <Card title="To review by category">
            <BarList
              items={Object.entries(
                open.reduce<Record<string, number>>((m, f) => {
                  const k = f.category ?? "unassessed";
                  m[k] = (m[k] ?? 0) + 1;
                  return m;
                }, {}),
              )
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => ({ key: k, label: CATEGORY_LABEL[k] ?? k, value: v, href: `/ops/findings?category=${k}` }))}
              empty="Nothing to review."
            />
            <p className="mt-2 text-xs text-stone-500">Counted per URL (a domain can have several).</p>
          </Card>
          <Card title="To review by brand">
            <BarList
              items={Object.values(open.reduce<Record<string, { key: string; label: string; value: number; href: string }>>((m, f) => {
                const id = f.brands?.id ?? "?";
                m[id] = { key: id, label: f.brands?.name ?? "?", value: (m[id]?.value ?? 0) + 1, href: `/ops/findings?brand=${id}` };
                return m;
              }, {})).sort((a, b) => b.value - a.value).slice(0, 10)}
              empty="Nothing to review."
            />
          </Card>
        </div>
      )}

      {tab === "cases" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Cases by status">
            <BarList items={CASE_PIPELINE.map((s) => ({ key: s, label: s.replaceAll("_", " "), value: caseRows.filter((c) => c.status === s).length, href: `/ops/cases?status=${s}` })).filter((i) => i.value > 0)} empty="No cases yet." />
            {caseRows.length > 0 && (
              <p className="mt-3 text-sm text-stone-600">
                Removed: <span className="font-semibold">{caseRows.filter((c) => c.status === "removed").length}</span> of {caseRows.filter((c) => ["removed", "not_removed", "closed"].includes(c.status)).length} finished cases.
              </p>
            )}
          </Card>
          <Card title="Recently updated" actions={<Link className="link text-sm" href="/ops/cases">All cases</Link>}>
            <table>
              <tbody>
                {caseRows.slice(0, 8).map((c) => (
                  <tr key={c.id}>
                    <td><Link className="link" href={`/ops/cases/${c.id}`}>{c.title}</Link><div className="text-xs text-stone-500">{c.organizations?.name}</div></td>
                    <td><StatusBadge status={c.status} /></td>
                    <td className="text-xs text-stone-500">{fmtDate(c.updated_at)}</td>
                  </tr>
                ))}
                {!caseRows.length && <tr><td className="text-stone-500">No cases yet.</td></tr>}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === "costs" && (
        <div className="grid gap-6 md:grid-cols-3">
          <Card title={`Estimated spend per day, last ${DAYS} days`} className="md:col-span-2">
            <ColumnChart columns={spend.perDay} series={["Estimated USD"]} format={usd} caption="Estimated spend per day in USD" />
            <p className="mt-2 text-xs text-stone-500">Estimates from each scan&apos;s budget report (search and AI calls); provider invoices are the source of truth.</p>
          </Card>
          <Card title="By provider">
            <table>
              <thead><tr><th>Provider</th><th>Requests</th><th>Errors</th><th>USD</th></tr></thead>
              <tbody>
                {spend.perProvider.map((p) => (
                  <tr key={p.provider}><td>{p.provider}</td><td className="tabular-nums">{p.requests}</td><td className={`tabular-nums ${p.errors ? "text-red-700" : ""}`}>{p.errors}</td><td className="tabular-nums">{usd(p.usd)}</td></tr>
                ))}
                {!spend.perProvider.length && <tr><td colSpan={4} className="text-stone-500">No scans in this period.</td></tr>}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-stone-500">{(scans.data ?? []).length} scans, {(scans.data ?? []).filter((s) => s.status === "failed").length} failed.</p>
          </Card>
        </div>
      )}
    </>
  );
}
