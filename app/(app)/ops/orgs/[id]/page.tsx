import Link from "next/link";
import { notFound } from "next/navigation";
import { BarList, ColumnChart, Stat, Tabs } from "@/components/charts";
import { Badge, Button, Card, DeleteForm, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { serviceDb } from "@/lib/supabase";
import { authorizationValid } from "@/ops/caseFlow";
import { CASE_PIPELINE, findingsPerDay, REVIEW_SCORE } from "@/ops/dashboard";
import { createBrand, deleteOrganization, inviteMember, removeMember, setAccountManager, setStage, updateOrg } from "../../actions";

/** Emails live in auth.users, which only the service role can read. */
async function memberEmails(ids: string[]) {
  const admin = serviceDb();
  const out = new Map<string, string>();
  await Promise.all(ids.map(async (id) => out.set(id, (await admin.auth.admin.getUserById(id)).data.user?.email ?? id)));
  return out;
}

const TABS = ["overview", "brands", "cases", "users", "details"] as const;
type Tab = (typeof TABS)[number];

// Creating a brand asks the AI for product words (reads the official site).
export const maxDuration = 60;

export default async function OrgPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string; tab?: string }> }) {
  const { id } = await params;
  const { error, notice, tab: rawTab } = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as Tab) : "overview";
  const { db } = await requireStaff();
  const { data: org } = await db.from("organizations").select("*").eq("id", id).maybeSingle();
  if (!org) notFound();
  const [{ data: brands }, { data: scans }, { data: members }, { data: findings }, { data: cases }, { data: confirmedRows }] = await Promise.all([
    db.from("brands").select("id, name, official_domains, monitoring_enabled, monitoring_interval_hours, authorizations(valid_from, valid_until, revoked_at)").eq("org_id", id).order("created_at"),
    db.from("scans").select("id, status, kind, created_at, brand_id, brands(name)").eq("org_id", id).order("created_at", { ascending: false }).limit(50),
    db.from("org_members").select("user_id, role").eq("org_id", id),
    db.from("findings").select("brand_id, registrable_domain, score, review_status, first_seen").eq("org_id", id).gte("score", REVIEW_SCORE).limit(10000),
    db.from("cases").select("id, title, status, brand_id, updated_at").eq("org_id", id).order("updated_at", { ascending: false }).limit(1000),
    db.from("findings").select("brand_id").eq("org_id", id).eq("review_status", "confirmed_threat").limit(10000),
  ]);
  const { data: staffRows } = await db.from("staff").select("user_id, display_name, title");
  const emails = await memberEmails((members ?? []).map((m) => m.user_id));
  const f = findings ?? [];
  const confirmed = (brandId: string) => (confirmedRows ?? []).filter((x) => x.brand_id === brandId).length;
  const caseRows = cases ?? [];
  const toReview = (brandId?: string) => new Set(f.filter((x) => x.review_status === "new" && (!brandId || x.brand_id === brandId)).map((x) => x.registrable_domain)).size;
  const openCases = caseRows.filter((c) => !["removed", "closed"].includes(c.status));
  const removed = caseRows.filter((c) => c.status === "removed").length;
  const lastScan = (brandId: string) => (scans ?? []).find((s) => s.brand_id === brandId);
  const authorized = (b: NonNullable<typeof brands>[number]) => (b.authorizations ?? []).some((a) => authorizationValid(a));
  const isCustomer = org.stage === "customer";
  // Onboarding: what a new customer needs before Unfake can act for them.
  const steps = [
    { done: (brands ?? []).length > 0, text: "Add the brand(s) with official domains", tab: "brands" },
    { done: (brands ?? []).some((b) => lastScan(b.id)?.status === "done"), text: "Run a first scan and review the findings", tab: "brands" },
    { done: (members ?? []).length > 0, text: "Invite a portal user (approver)", tab: "users" },
    { done: (brands ?? []).length > 0 && (brands ?? []).every(authorized), text: "Authorization signed for every brand (customer signs in the portal)", tab: "brands" },
    { done: (brands ?? []).length > 0 && (brands ?? []).every((b) => b.monitoring_enabled), text: "Scheduled monitoring on for every brand", tab: "brands" },
  ];
  const tabs = [
    { key: "overview", label: "Overview", href: `/ops/orgs/${id}` },
    { key: "brands", label: "Brands", href: `/ops/orgs/${id}?tab=brands`, count: brands?.length },
    { key: "cases", label: "Cases", href: `/ops/orgs/${id}?tab=cases`, count: openCases.length },
    { key: "users", label: "Portal users", href: `/ops/orgs/${id}?tab=users`, count: members?.length },
    { key: "details", label: "Details & stage", href: `/ops/orgs/${id}?tab=details` },
  ];
  const perDay = findingsPerDay(f, 30, new Date());
  const tabField = (t: Tab) => <input type="hidden" name="tab" value={t} />;
  const done = steps.filter((st) => st.done).length;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1>{org.name}</h1>
        <StatusBadge status={org.stage} />
        {org.plan && <span className="text-sm text-stone-500">{org.plan} · €{org.monthly_fee_eur}/month</span>}
        {org.website && <a className="link text-sm" href={org.website} target="_blank" rel="noreferrer">{org.website.replace(/^https?:\/\//, "")}</a>}
      </div>
      {error && <Notice tone="red">{error}</Notice>}
      {notice && <Notice tone="green">{notice}</Notice>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="To review" value={toReview()} hint="domains, score 30+" href={`/ops/findings?org=${id}`} tone={toReview() ? "attention" : undefined} />
        <Stat label="Open cases" value={openCases.length} href={`/ops/orgs/${id}?tab=cases`} />
        <Stat label="Removed" value={removed} hint={`of ${caseRows.filter((c) => ["removed", "not_removed", "closed"].includes(c.status)).length} finished cases`} />
        <Stat label="Brands" value={(brands ?? []).length} hint={`${(brands ?? []).filter(authorized).length} with authorization`} href={`/ops/orgs/${id}?tab=brands`} />
      </div>
      <Tabs tabs={tabs} active={tab} />

      {tab === "overview" && (
        <div className="grid gap-6 md:grid-cols-5">
          {(isCustomer || done < steps.length) && (
            <Card title={`Onboarding ${done}/${steps.length}`} className="md:col-span-2">
              <ul className="space-y-2 text-sm">
                {steps.map((st) => (
                  <li key={st.text} className="flex items-start gap-2">
                    <span aria-hidden className={st.done ? "text-emerald-600" : "text-stone-300"}>{st.done ? "✓" : "○"}</span>
                    {st.done ? <span className="text-stone-500">{st.text}</span> : <Link className="link" href={`/ops/orgs/${id}?tab=${st.tab}`}>{st.text}</Link>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="Brands at a glance" className={isCustomer || done < steps.length ? "md:col-span-3" : "md:col-span-5"}>
            <table>
              <thead><tr><th>Brand</th><th>Authorization</th><th>Monitoring</th><th>To review</th><th>Last scan</th><th>Sales report</th></tr></thead>
              <tbody>
                {(brands ?? []).map((b) => {
                  const ls = lastScan(b.id);
                  return (
                    <tr key={b.id}>
                      <td><Link className="link font-medium" href={`/ops/brands/${b.id}`}>{b.name}</Link></td>
                      <td>{authorized(b) ? <Badge tone="green">valid</Badge> : <Badge tone={isCustomer ? "red" : "gray"}>none</Badge>}</td>
                      <td className="text-xs">{b.monitoring_enabled ? `every ${b.monitoring_interval_hours}h` : <span className="text-stone-400">off</span>}</td>
                      <td className="tabular-nums">{toReview(b.id) ? <Link className="link" href={`/ops/findings?brand=${b.id}`}>{toReview(b.id)}</Link> : 0}</td>
                      <td className="text-xs">{ls ? <Link className="link" href={`/ops/scans/${ls.id}`}>{fmtDate(ls.created_at)}</Link> : <span className="text-stone-400">never</span>} {ls && ls.status !== "done" && <StatusBadge status={ls.status} />}</td>
                      <td className="text-xs">{confirmed(b.id) ? <a className="link" href={`/ops/brands/${b.id}/sales-report`} target="_blank" rel="noreferrer">Open ({confirmed(b.id)} confirmed)</a> : <span className="text-stone-400">confirm findings first</span>}</td>
                    </tr>
                  );
                })}
                {!brands?.length && <tr><td colSpan={6} className="text-stone-500"><Link className="link" href={`/ops/orgs/${id}?tab=brands`}>Add a brand</Link> to start scanning.</td></tr>}
              </tbody>
            </table>
          </Card>
          <Card title="New findings per day, last 30 days" className="md:col-span-3">
            <ColumnChart columns={perDay} series={["Score 60+", "Score 30–59"]} caption={`New findings per day for ${org.name} by score band`} />
          </Card>
          <Card title="Cases by status" className="md:col-span-2">
            <BarList items={CASE_PIPELINE.map((st) => ({ key: st, label: st.replaceAll("_", " "), value: caseRows.filter((c) => c.status === st).length })).filter((i) => i.value > 0)} empty="No cases yet." />
          </Card>
        </div>
      )}

      {tab === "brands" && (
        <Card title="Brands">
          <ul className="space-y-2 text-sm">
            {(brands ?? []).map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3">
                <Link className="link font-medium" href={`/ops/brands/${b.id}`}>{b.name}</Link>
                <span className="mono text-stone-500">{b.official_domains.join(", ")}</span>
                {b.monitoring_enabled && <StatusBadge status="monitoring" />}
                {!authorized(b) && <Badge tone={isCustomer ? "red" : "gray"}>no authorization</Badge>}
              </li>
            ))}
            {!brands?.length && <li className="text-stone-500">No brands yet. Add one below to run a scan.</li>}
          </ul>
          <details className="mt-4" open={!brands?.length}>
            <summary className="cursor-pointer text-sm font-medium text-brand">Add brand</summary>
            <form action={createBrand} className="mt-3 grid grid-cols-2 gap-3">
              <input type="hidden" name="org_id" value={id} />
              {tabField("brands")}
              <label>Brand name<input name="name" required /></label>
              <label>Official domains<input name="official_domains" required placeholder="brand.com, brand.nl" defaultValue={org.website?.replace("https://", "") ?? ""} /></label>
              <label>Domain tokens <span className="font-normal text-stone-400">(optional, derived from name)</span><input name="domain_tokens" placeholder="brandname, brand-name" /></label>
              <label>Countries<input name="countries" defaultValue="NL, BE" /></label>
              <label className="col-span-2">Product words <span className="font-normal text-stone-400">(optional: left empty, the AI suggests them from the official site)</span><input name="category_terms" placeholder="speelgoed, toys, spielzeug, jouet" /></label>
              <div><Button type="submit">Add brand</Button></div>
            </form>
          </details>
        </Card>
      )}

      {tab === "cases" && (
        <Card title="Cases">
          <table>
            <thead><tr><th>Case</th><th>Brand</th><th>Status</th><th>Updated</th></tr></thead>
            <tbody>
              {caseRows.map((c) => (
                <tr key={c.id}>
                  <td><Link className="link" href={`/ops/cases/${c.id}`}>{c.title}</Link></td>
                  <td className="text-stone-600">{(brands ?? []).find((b) => b.id === c.brand_id)?.name}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td className="text-xs text-stone-500">{fmtDate(c.updated_at)}</td>
                </tr>
              ))}
              {!caseRows.length && <tr><td colSpan={4} className="text-stone-500">No cases yet. Cases start from a finding.</td></tr>}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "users" && (
        <Card title="Portal users">
          <table>
            <tbody>
              {(members ?? []).map((m) => (
                <tr key={m.user_id}>
                  <td>{emails.get(m.user_id)}</td>
                  <td>{m.role}</td>
                  <td className="text-right">
                    <form action={removeMember}>
                      <input type="hidden" name="org_id" value={id} />
                      {tabField("users")}
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <Button type="submit" variant="secondary">Remove</Button>
                    </form>
                  </td>
                </tr>
              ))}
              {!members?.length && <tr><td className="text-stone-500">No portal users yet.</td></tr>}
            </tbody>
          </table>
          <form action={inviteMember} className="mt-4 flex flex-wrap items-end gap-3">
            <input type="hidden" name="org_id" value={id} />
            {tabField("users")}
            <label className="min-w-64 flex-1">Email<input name="email" type="email" required /></label>
            <label>
              Role
              <select name="role" defaultValue="approver">
                <option value="admin">admin (approves, manages team)</option>
                <option value="approver">approver (can approve cases)</option>
                <option value="viewer">viewer (read only)</option>
              </select>
            </label>
            <Button type="submit">Invite</Button>
          </form>
          <p className="mt-2 text-xs text-stone-500">New users get an invite email from Supabase Auth with a link to set a password. Existing users are added directly.</p>
        </Card>
      )}

      {tab === "details" && (
        <div className="grid gap-6 md:grid-cols-3">
          <Card title="Details" className="md:col-span-2">
            <form action={updateOrg} className="grid grid-cols-2 gap-3">
              <input type="hidden" name="id" value={id} />
              {tabField("details")}
              <label>Name<input name="name" defaultValue={org.name} required /></label>
              <label>Website<input name="website" defaultValue={org.website ?? ""} /></label>
              <label>Country<input name="country" defaultValue={org.country ?? ""} maxLength={2} /></label>
              <label>Contact name<input name="contact_name" defaultValue={org.contact_name ?? ""} /></label>
              <label>Contact email<input name="contact_email" type="email" defaultValue={org.contact_email ?? ""} /></label>
              <label>Source<input disabled defaultValue={org.source ?? ""} /></label>
              <label className="col-span-2">Notes<textarea name="notes" rows={3} defaultValue={org.notes ?? ""} /></label>
              <div><Button type="submit" variant="secondary">Save</Button></div>
            </form>
            <div className="mt-4 border-t border-stone-100 pt-3">
              <DeleteForm action={deleteOrganization} id={id} name={org.name} what={org.stage === "customer" ? "customer" : "prospect"} warning="Deletes this organization with its brands, findings, scans, portal members and evidence files. Not possible while it has cases." />
            </div>
          </Card>
          <Card title="Stage">
            {org.stage !== "customer" ? (
              <form action={setStage} className="space-y-3">
                <input type="hidden" name="id" value={id} />
                {tabField("details")}
                <input type="hidden" name="stage" value="customer" />
                <label>Plan
                  <select name="plan" defaultValue="protect">
                    <option value="protect">Protect</option>
                    <option value="growth">Growth</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>
                <label>Monthly fee (EUR)<input name="monthly_fee_eur" type="number" min="1" step="1" defaultValue={399} /></label>
                <Button type="submit">Convert to customer</Button>
              </form>
            ) : (
              <p className="text-sm text-stone-600">Customer since {fmtDate(org.converted_at)}.</p>
            )}
            <form action={setAccountManager} className="mt-4 space-y-2 border-t border-line pt-3">
              <input type="hidden" name="org_id" value={id} />
              {tabField("details")}
              <label>Account manager (shown in the portal)
                <select name="account_manager" defaultValue={org.account_manager ?? ""}>
                  <option value="">None</option>
                  {(staffRows ?? []).map((st) => (
                    <option key={st.user_id} value={st.user_id} disabled={!st.display_name}>{st.display_name ?? "(no profile name: fill in Settings)"}{st.title ? ` · ${st.title}` : ""}</option>
                  ))}
                </select>
              </label>
              <Button variant="secondary" type="submit">Save</Button>
            </form>
            <form action={setStage} className="mt-4 flex gap-2">
              <input type="hidden" name="id" value={id} />
              {tabField("details")}
              <select name="stage" defaultValue={org.stage}>
                <option value="prospect">prospect</option>
                <option value="disqualified">disqualified</option>
                <option value="churned">churned</option>
              </select>
              <Button variant="secondary" type="submit">Set</Button>
            </form>
          </Card>
          <Card title="Recent scans" className="md:col-span-3">
            <table>
              <tbody>
                {(scans ?? []).slice(0, 20).map((s) => (
                  <tr key={s.id}>
                    <td><Link className="link" href={`/ops/scans/${s.id}`}>{fmtDate(s.created_at)}</Link></td>
                    <td>{s.brands?.name}</td>
                    <td>{s.kind}</td>
                    <td><StatusBadge status={s.status} /></td>
                  </tr>
                ))}
                {!scans?.length && <tr><td className="text-stone-500">No scans yet.</td></tr>}
              </tbody>
            </table>
          </Card>
        </div>
      )}
    </>
  );
}
