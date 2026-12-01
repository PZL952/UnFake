import Link from "next/link";
import { notFound } from "next/navigation";
import { Button, Card, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { serviceDb } from "@/lib/supabase";
import { createBrand, inviteMember, removeMember, setStage, updateOrg } from "../../actions";

/** Emails live in auth.users, which only the service role can read. */
async function memberEmails(ids: string[]) {
  const admin = serviceDb();
  const out = new Map<string, string>();
  await Promise.all(ids.map(async (id) => out.set(id, (await admin.auth.admin.getUserById(id)).data.user?.email ?? id)));
  return out;
}

export default async function OrgPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const { id } = await params;
  const { error, notice } = await searchParams;
  const { db } = await requireStaff();
  const { data: org } = await db.from("organizations").select("*").eq("id", id).maybeSingle();
  if (!org) notFound();
  const [{ data: brands }, { data: scans }, { data: members }] = await Promise.all([
    db.from("brands").select("id, name, official_domains, monitoring_enabled").eq("org_id", id).order("created_at"),
    db.from("scans").select("id, status, kind, created_at, brands(name)").eq("org_id", id).order("created_at", { ascending: false }).limit(10),
    db.from("org_members").select("user_id, role").eq("org_id", id),
  ]);
  const emails = await memberEmails((members ?? []).map((m) => m.user_id));
  return (
    <>
      <div className="flex items-center gap-3">
        <h1>{org.name}</h1>
        <StatusBadge status={org.stage} />
        {org.plan && <span className="text-sm text-stone-500">{org.plan} · €{org.monthly_fee_eur}/month</span>}
      </div>
      {error && <Notice tone="red">{error}</Notice>}
      {notice && <Notice tone="green">{notice}</Notice>}
      <div className="grid gap-6 md:grid-cols-3">
        <Card title="Brands" className="md:col-span-2">
          <ul className="space-y-2 text-sm">
            {(brands ?? []).map((b) => (
              <li key={b.id} className="flex items-center gap-3">
                <Link className="link font-medium" href={`/ops/brands/${b.id}`}>{b.name}</Link>
                <span className="mono text-stone-500">{b.official_domains.join(", ")}</span>
                {b.monitoring_enabled && <StatusBadge status="monitoring" />}
              </li>
            ))}
            {!brands?.length && <li className="text-stone-500">No brands yet. Add one below to run a scan.</li>}
          </ul>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-brand">Add brand</summary>
            <form action={createBrand} className="mt-3 grid grid-cols-2 gap-3">
              <input type="hidden" name="org_id" value={id} />
              <label>Brand name<input name="name" required /></label>
              <label>Official domains<input name="official_domains" required placeholder="brand.com, brand.nl" defaultValue={org.website?.replace("https://", "") ?? ""} /></label>
              <label>Domain tokens <span className="font-normal text-stone-400">(optional, derived from name)</span><input name="domain_tokens" placeholder="brandname, brand-name" /></label>
              <label>Countries<input name="countries" defaultValue="NL, BE" /></label>
              <label className="col-span-2">Category terms <span className="font-normal text-stone-400">(words that show a site sells this kind of product)</span><input name="category_terms" placeholder="speelgoed, toys, baby" /></label>
              <div><Button type="submit">Add brand</Button></div>
            </form>
          </details>
        </Card>
        <Card title="Stage">
          {org.stage !== "customer" ? (
            <form action={setStage} className="space-y-3">
              <input type="hidden" name="id" value={id} />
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
          <form action={setStage} className="mt-4 flex gap-2">
            <input type="hidden" name="id" value={id} />
            <select name="stage" defaultValue={org.stage}>
              <option value="prospect">prospect</option>
              <option value="disqualified">disqualified</option>
              <option value="churned">churned</option>
            </select>
            <Button variant="secondary" type="submit">Set</Button>
          </form>
        </Card>
      </div>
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
          <label className="min-w-64 flex-1">Email<input name="email" type="email" required /></label>
          <label>
            Role
            <select name="role" defaultValue="approver">
              <option value="approver">approver (can approve cases)</option>
              <option value="viewer">viewer (read only)</option>
            </select>
          </label>
          <Button type="submit">Invite</Button>
        </form>
        <p className="mt-2 text-xs text-stone-500">New users get an invite email from Supabase Auth with a link to set a password. Existing users are added directly.</p>
      </Card>
      <Card title="Recent scans">
        <table>
          <tbody>
            {(scans ?? []).map((s) => (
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
      <Card title="Details">
        <form action={updateOrg} className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <input type="hidden" name="id" value={id} />
          <label>Name<input name="name" defaultValue={org.name} required /></label>
          <label>Website<input name="website" defaultValue={org.website ?? ""} /></label>
          <label>Country<input name="country" defaultValue={org.country ?? ""} maxLength={2} /></label>
          <label>Contact name<input name="contact_name" defaultValue={org.contact_name ?? ""} /></label>
          <label>Contact email<input name="contact_email" type="email" defaultValue={org.contact_email ?? ""} /></label>
          <label>Source<input disabled defaultValue={org.source ?? ""} /></label>
          <label className="col-span-2 md:col-span-3">Notes<textarea name="notes" rows={3} defaultValue={org.notes ?? ""} /></label>
          <div><Button type="submit" variant="secondary">Save</Button></div>
        </form>
      </Card>
    </>
  );
}
