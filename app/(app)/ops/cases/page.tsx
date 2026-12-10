import Link from "next/link";
import { IconCase } from "@/components/app/icons";
import { Btn, BtnLink, DefangedUrl, EmptyState, hostOf, PageHeader, Panel, StatusDot, Tag } from "@/components/app/ui";
import { requireStaff } from "@/lib/auth";
import { caseRef, PRIORITIES } from "@/lib/threats";
import { CASE_STATUSES } from "@/ops/caseFlow";
import { RECHECK_STATUSES } from "@/ops/recheck";
import { statusTone } from "@/portal/view";

export const metadata = { title: "Cases" };

const GROUPS: Record<string, readonly string[]> = {
  open: ["investigating", "awaiting_approval", "info_requested", "approved", "submitted", "acknowledged", "not_removed"],
  mine: ["investigating", "awaiting_approval", "info_requested", "approved", "submitted", "acknowledged", "not_removed"],
  customer: ["awaiting_approval", "info_requested"],
  enforcement: ["approved", "submitted", "acknowledged", "not_removed"],
  done: ["removed", "rejected", "withdrawn", "closed"],
};
const PRIO_ORDER: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

type SP = { status?: string; view?: string; org?: string; priority?: string; published?: string };

export default async function Cases({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { db, user } = await requireStaff();
  const view = sp.view && GROUPS[sp.view] ? sp.view : sp.status ? "" : "open";
  let q = db
    .from("cases")
    .select("id, title, status, target_url, priority, assigned_to, published_at, follow_up_at, updated_at, organizations(id, name), brands(name)")
    .order("updated_at", { ascending: false })
    .limit(500);
  if (sp.status && (CASE_STATUSES as readonly string[]).includes(sp.status)) q = q.eq("status", sp.status as (typeof CASE_STATUSES)[number]);
  else if (view) q = q.in("status", GROUPS[view] as (typeof CASE_STATUSES)[number][]);
  if (view === "mine") q = q.eq("assigned_to", user.id);
  if (sp.org && /^[0-9a-f-]{36}$/.test(sp.org)) q = q.eq("org_id", sp.org);
  if (sp.priority && (PRIORITIES as readonly string[]).includes(sp.priority)) q = q.eq("priority", sp.priority as (typeof PRIORITIES)[number]);
  if (sp.published === "yes") q = q.not("published_at", "is", null);
  if (sp.published === "no") q = q.is("published_at", null);
  const [{ data: rows }, { data: staff }, { data: orgs }] = await Promise.all([q, db.from("staff").select("user_id, display_name"), db.from("organizations").select("id, name").eq("stage", "customer").order("name")]);
  const sorted = [...(rows ?? [])].sort((a, b) => (PRIO_ORDER[a.priority] ?? 9) - (PRIO_ORDER[b.priority] ?? 9));
  const open = sorted.filter((c) => (RECHECK_STATUSES as readonly string[]).includes(c.status)).map((c) => c.id);
  const { data: checks } = open.length
    ? await db.from("case_events").select("case_id, data").eq("kind", "verification").in("case_id", open).order("created_at", { ascending: false }).limit(2000)
    : { data: [] };
  const looksRemoved = new Set<string>();
  const seen = new Set<string>();
  for (const e of checks ?? []) {
    if (seen.has(e.case_id)) continue;
    seen.add(e.case_id);
    if ((e.data as { outcome?: string } | null)?.outcome === "looks_removed") looksRemoved.add(e.case_id);
  }
  const name = (uid: string | null) => (uid ? (staff ?? []).find((x) => x.user_id === uid)?.display_name ?? "staff" : "–");
  const today = new Date().toISOString().slice(0, 10);
  const tab = (key: string, label: string) => (
    <Link key={key} href={`/ops/cases?view=${key}`} aria-current={view === key ? "page" : undefined} className={`border-b-2 py-2.5 ${view === key ? "border-ink font-[560]" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>
  );
  return (
    <>
      <PageHeader title="Cases" description="One case per underlying threat. Internal until published; customer-facing fields are edited on the case." />
      <nav className="mb-4 flex gap-5 overflow-x-auto border-b border-line text-[13px]">
        {tab("open", "Open")}{tab("mine", "Assigned to me")}{tab("customer", "Waiting on customer")}{tab("enforcement", "Enforcement")}{tab("done", "Closed")}
      </nav>
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <input type="hidden" name="view" value={view} />
        <label className="w-52"><span className="text-[11.5px] text-muted">Customer</span><select name="org" defaultValue={sp.org ?? ""} className="!mt-0.5 !py-1.5 text-[12.5px]"><option value="">All</option>{(orgs ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        <label className="w-36"><span className="text-[11.5px] text-muted">Priority</span><select name="priority" defaultValue={sp.priority ?? ""} className="!mt-0.5 !py-1.5 text-[12.5px]"><option value="">Any</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="w-36"><span className="text-[11.5px] text-muted">Customer view</span><select name="published" defaultValue={sp.published ?? ""} className="!mt-0.5 !py-1.5 text-[12.5px]"><option value="">Any</option><option value="yes">Published</option><option value="no">Internal only</option></select></label>
        <label className="w-44"><span className="text-[11.5px] text-muted">Exact status</span><select name="status" defaultValue={sp.status ?? ""} className="!mt-0.5 !py-1.5 text-[12.5px]"><option value="">–</option>{CASE_STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}</select></label>
        <Btn size="sm">Filter</Btn>
        <BtnLink size="sm" variant="ghost" href="/ops/cases">Reset</BtnLink>
      </form>
      <Panel flush>
        {sorted.length ? (
          <table className="tbl-hover tbl-flush">
            <thead><tr><th>Case</th><th className="hidden md:table-cell">Customer</th><th>Status</th><th className="hidden lg:table-cell">Priority</th><th className="hidden lg:table-cell">Owner</th><th className="hidden xl:table-cell">Follow-up</th><th className="hidden md:table-cell">Updated</th></tr></thead>
            <tbody>
              {sorted.map((c) => (
                <tr key={c.id}>
                  <td className="max-w-[26rem]">
                    <Link className="font-[560] hover:underline" href={`/ops/cases/${c.id}`}>{c.title}</Link>
                    <div className="flex flex-wrap gap-x-2 text-[12px] text-muted"><span className="num">{caseRef(c.id)}</span><DefangedUrl url={hostOf(c.target_url)} />{!c.published_at && <span>internal</span>}</div>
                  </td>
                  <td className="hidden md:table-cell">{c.organizations?.name}<div className="text-[12px] text-muted">{c.brands?.name}</div></td>
                  <td><StatusDot tone={statusTone(c.status)}>{c.status.replaceAll("_", " ")}</StatusDot>{looksRemoved.has(c.id) && <div><Tag className="mt-1">looks removed</Tag></div>}</td>
                  <td className="hidden lg:table-cell">{c.priority === "urgent" || c.priority === "high" ? <span className="font-[560]">{c.priority}</span> : <span className="text-muted">{c.priority}</span>}</td>
                  <td className="hidden text-muted lg:table-cell">{name(c.assigned_to)}</td>
                  <td className={`num hidden xl:table-cell ${c.follow_up_at && c.follow_up_at <= today ? "font-[560] text-alert-ink" : "text-muted"}`}>{c.follow_up_at ?? "–"}</td>
                  <td className="num hidden text-[12px] text-muted md:table-cell">{new Date(c.updated_at).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState icon={<IconCase />} title="No cases here">Open a case from a finding in the review queue.</EmptyState>
        )}
      </Panel>
    </>
  );
}
