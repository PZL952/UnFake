import Link from "next/link";
import { Bars, BtnLink, EmptyState, Metric, MetricStrip, PageHeader, Panel, StatusDot, Tag } from "@/components/app/ui";
import { requireStaff } from "@/lib/auth";
import { caseRef, queueGroupKey } from "@/lib/threats";
import { authorizationValid } from "@/ops/caseFlow";
import { costs, usd } from "@/ops/dashboard";
import { HIGH, REVIEW } from "@/ops/queue";
import { RECHECK_STATUSES } from "@/ops/recheck";

export const metadata = { title: "Overview" };

const DAYS = 30;
const fmt = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "Europe/Amsterdam" }) : "–");

interface Work {
  key: string;
  tone: "alert" | "warn" | "neutral";
  text: string;
  count: number;
  href: string;
}

/** Command center: what needs a human now, in priority order, plus the health of the service. */
export default async function Overview() {
  const { db } = await requireStaff();
  const now = new Date();
  const since = new Date(now.getTime() - DAYS * 86_400_000).toISOString();
  const week = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const today = now.toISOString().slice(0, 10);
  const head = { count: "exact" as const, head: true };
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

  const [requests, prospects, running, failedScans, openFindings, cases, scans, customerOrgs, messages, complaints, removals] = await Promise.all([
    count(db.from("scan_requests").select("id", head).eq("status", "new")),
    count(db.from("organizations").select("id", head).eq("stage", "prospect")),
    count(db.from("scans").select("id", head).in("status", ["queued", "running"])),
    db.from("scans").select("id, created_at, error, brands(name)").eq("status", "failed").gte("created_at", week).order("created_at", { ascending: false }).limit(50),
    db.from("findings").select("id, brand_id, registrable_domain, url, facts, score, org_id").eq("review_status", "new").is("merged_into", null).gte("score", REVIEW).limit(5000),
    db.from("cases").select("id, title, status, priority, org_id, published_at, follow_up_at, updated_at, organizations(name)").not("status", "in", "(removed,closed,withdrawn)").order("updated_at", { ascending: false }).limit(2000),
    db.from("scans").select("created_at, status, usage").gte("created_at", since).limit(2000),
    db.from("organizations").select("id, name, brands(id, name, authorizations(valid_from, valid_until, revoked_at))").eq("stage", "customer").order("name"),
    count(db.from("case_messages").select("id", head).eq("author_kind", "customer").is("handled_at", null)),
    db.from("complaints").select("id, status, outcome, follow_up_at").eq("status", "submitted").limit(2000),
    db.from("cases").select("id, title, removal_basis, removal_verified_at, updated_at, organizations(name)").eq("status", "removed").gte("updated_at", since).order("updated_at", { ascending: false }).limit(50),
  ]);

  const open = openFindings.data ?? [];
  const groups = new Map<string, { score: number; org: string }>();
  for (const f of open) {
    const k = queueGroupKey(f);
    const g = groups.get(k);
    if (!g || f.score > g.score) groups.set(k, { score: f.score, org: f.org_id });
  }
  const highGroups = [...groups.values()].filter((g) => g.score >= HIGH).length;
  const caseRows = cases.data ?? [];
  const by = (s: string) => caseRows.filter((c) => c.status === s);
  const investigating = by("investigating");
  const awaiting = by("awaiting_approval");
  const infoRequested = by("info_requested");
  const approved = by("approved");
  const notPublished = investigating.filter((c) => !c.published_at);
  const overdueFollowUps = (complaints.data ?? []).filter((c) => ["pending", "acknowledged", "more_info"].includes(c.outcome) && c.follow_up_at && c.follow_up_at <= today);

  const recheckIds = caseRows.filter((c) => (RECHECK_STATUSES as readonly string[]).includes(c.status)).map((c) => c.id);
  const { data: checks } = recheckIds.length
    ? await db.from("case_events").select("case_id, data, created_at").eq("kind", "verification").in("case_id", recheckIds).order("created_at", { ascending: false }).limit(2000)
    : { data: [] };
  const latest = new Map<string, string | undefined>();
  for (const e of checks ?? []) if (!latest.has(e.case_id)) latest.set(e.case_id, (e.data as { outcome?: string } | null)?.outcome);
  const looksRemoved = caseRows.filter((c) => latest.get(c.id) === "looks_removed");

  const customers = customerOrgs.data ?? [];
  const noAuth = customers.flatMap((o) => (o.brands ?? []).filter((b) => !(b.authorizations ?? []).some((a) => authorizationValid(a))));
  const spend = costs(scans.data ?? [], DAYS, now);
  const providerErrors = spend.perProvider.reduce((a, p) => a + p.errors, 0);

  const work: Work[] = (
    [
      { key: "info", tone: "alert", text: "customer asked for more information", count: infoRequested.length, href: "/ops/cases?status=info_requested" },
      { key: "msg", tone: "alert", text: "unanswered customer messages", count: messages, href: "/ops/messages" },
      { key: "removed", tone: "alert", text: "submitted cases look removed: verify and record the basis", count: looksRemoved.length, href: "/ops/takedowns" },
      { key: "approved", tone: "alert", text: "approved cases to submit", count: approved.length, href: "/ops/takedowns" },
      { key: "follow", tone: "warn", text: "takedown follow-ups due", count: overdueFollowUps.length, href: "/ops/takedowns" },
      { key: "high", tone: "warn", text: `high-priority groups to review (score ${HIGH}+)`, count: highGroups, href: `/ops/findings?min=${HIGH}` },
      { key: "publish", tone: "warn", text: "cases under investigation not yet published to the customer", count: notPublished.length, href: "/ops/cases?status=investigating" },
      { key: "review", tone: "neutral", text: `groups to review (score ${REVIEW}+)`, count: groups.size, href: "/ops/findings" },
      { key: "requests", tone: "neutral", text: "free scan requests from the website", count: requests, href: "/ops/requests" },
      { key: "auth", tone: "neutral", text: "customer brands without a valid authorization", count: noAuth.length, href: "/ops/orgs?stage=customer" },
      { key: "failed", tone: "neutral", text: "scans failed in the last 7 days", count: (failedScans.data ?? []).length, href: "/ops/scans" },
    ] satisfies Work[]
  ).filter((w) => w.count > 0);

  const perCustomer = customers
    .map((o) => {
      const rows = caseRows.filter((c) => c.org_id === o.id);
      return {
        id: o.id,
        name: o.name,
        review: [...groups.values()].filter((g) => g.org === o.id).length,
        awaiting: rows.filter((c) => c.status === "awaiting_approval").length,
        enforcement: rows.filter((c) => ["approved", "submitted", "acknowledged", "not_removed"].includes(c.status)).length,
        open: rows.length,
        noAuth: (o.brands ?? []).filter((b) => !(b.authorizations ?? []).some((a) => authorizationValid(a))).length,
      };
    })
    .sort((a, b) => b.awaiting + b.review - (a.awaiting + a.review));

  return (
    <>
      <PageHeader
        title="Overview"
        description="What needs a person now, then the state of every customer. Counts are live; scores are review priorities, not probabilities."
        actions={<BtnLink href="/ops/findings" variant="primary">Open review queue</BtnLink>}
      />
      <div className="space-y-6">
        <MetricStrip cols={6}>
          <Metric label="Active customers" value={customers.length} sub={`${prospects} prospects`} href="/ops/orgs?stage=customer" />
          <Metric label="To review" value={groups.size} sub={`${highGroups} high priority`} href="/ops/findings" attention={highGroups > 0} />
          <Metric label="Awaiting approval" value={awaiting.length} sub={`${infoRequested.length} need information`} href="/ops/cases?status=awaiting_approval" attention={infoRequested.length > 0} />
          <Metric label="To submit" value={approved.length} sub={`${overdueFollowUps.length} follow-ups due`} href="/ops/takedowns" attention={approved.length > 0 || overdueFollowUps.length > 0} />
          <Metric label={`Removed, ${DAYS} days`} value={(removals.data ?? []).length} sub="recorded with a removal basis" href="/ops/cases?view=done" />
          <Metric label={`Spend, ${DAYS} days`} value={usd(spend.total)} sub={`${running} scan(s) running · ${providerErrors} provider errors`} href="/ops/costs" attention={providerErrors > 0} />
        </MetricStrip>

        <div className="grid gap-6 lg:grid-cols-5">
          <Panel title="Work queue" description="Most urgent first. Customer-facing work comes before new findings." className="lg:col-span-3" flush>
            {work.length ? (
              <ul className="divide-y divide-line">
                {work.map((w) => (
                  <li key={w.key}>
                    <Link href={w.href} className="flex items-center gap-3 px-4 py-2.5 text-[13px] transition-colors hover:bg-canvas">
                      <span className="num w-10 text-right text-[18px] font-[600]">{w.count}</span>
                      <StatusDot tone={w.tone}>{w.text}</StatusDot>
                      <span className="ml-auto text-subtle" aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nothing waiting">New findings and re-checks arrive with the next scan.</EmptyState>
            )}
          </Panel>

          <Panel title="Service health" className="lg:col-span-2">
            <ul className="space-y-2 text-[13px]">
              <li className="flex justify-between"><span className="text-muted">Scans running</span><span className="num">{running}</span></li>
              <li className="flex justify-between"><span className="text-muted">Scans in last {DAYS} days</span><span className="num">{(scans.data ?? []).length}</span></li>
              <li className="flex justify-between"><span className="text-muted">Failed, last 7 days</span><span className={`num ${(failedScans.data ?? []).length ? "text-alert-ink" : ""}`}>{(failedScans.data ?? []).length}</span></li>
              <li className="flex justify-between"><span className="text-muted">Provider errors, {DAYS} days</span><span className={`num ${providerErrors ? "text-alert-ink" : ""}`}>{providerErrors}</span></li>
            </ul>
            {(failedScans.data ?? []).slice(0, 4).map((s) => (
              <p key={s.id} className="mt-2 truncate text-[12px] text-muted">
                <Link className="hover:underline" href={`/ops/scans/${s.id}`}>{fmt(s.created_at)} · {s.brands?.name}</Link>: {s.error ?? "failed"}
              </p>
            ))}
            <div className="mt-4">
              <p className="mb-2 text-[12px] font-[560] text-muted">Estimated spend by provider (USD)</p>
              <Bars items={spend.perProvider.slice(0, 5).map((p) => ({ key: p.provider, label: p.provider, value: Math.round(p.usd * 100) / 100 }))} empty="No scans in this period." />
            </div>
          </Panel>
        </div>

        <Panel title="Customers" description="Open work per customer. Open the customer for brands, scans, users and authorization." flush>
          {perCustomer.length ? (
            <div className="overflow-x-auto">
              <table className="tbl-hover tbl-flush">
                <thead><tr><th>Customer</th><th className="text-right">To review</th><th className="text-right">Awaiting approval</th><th className="text-right">In enforcement</th><th className="text-right">Open cases</th><th>Authorization</th></tr></thead>
                <tbody>
                  {perCustomer.map((c) => (
                    <tr key={c.id}>
                      <td><Link className="font-[540] hover:underline" href={`/ops/orgs/${c.id}`}>{c.name}</Link></td>
                      <td className="num text-right">{c.review ? <Link className="hover:underline" href={`/ops/findings?org=${c.id}`}>{c.review}</Link> : "–"}</td>
                      <td className="num text-right">{c.awaiting || "–"}</td>
                      <td className="num text-right">{c.enforcement || "–"}</td>
                      <td className="num text-right">{c.open ? <Link className="hover:underline" href={`/ops/cases?org=${c.id}`}>{c.open}</Link> : "–"}</td>
                      <td>{c.noAuth ? <StatusDot tone="warn">{c.noAuth} brand(s) missing</StatusDot> : <StatusDot tone="ok">Valid</StatusDot>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No customers yet">Convert a prospect on its Details tab.</EmptyState>
          )}
        </Panel>

        <Panel title={`Recent removals, last ${DAYS} days`} flush>
          {(removals.data ?? []).length ? (
            <ul className="divide-y divide-line">
              {(removals.data ?? []).slice(0, 8).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
                  <span className="num text-muted">{caseRef(c.id)}</span>
                  <Link className="font-[540] hover:underline" href={`/ops/cases/${c.id}`}>{c.title}</Link>
                  <span className="text-muted">{c.organizations?.name}</span>
                  <Tag>{(c.removal_basis ?? "basis missing").replaceAll("_", " ")}</Tag>
                  <span className="ml-auto text-muted">{fmt(c.removal_verified_at ?? c.updated_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-5 text-[13px] text-muted">No removals recorded in this period.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
