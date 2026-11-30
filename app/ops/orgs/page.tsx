import Link from "next/link";
import { Button, Card, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createOrg, importProspects } from "../actions";

export const metadata = { title: "Organizations" };

export default async function Orgs({ searchParams }: { searchParams: Promise<{ stage?: string; q?: string; error?: string; notice?: string }> }) {
  const { stage = "prospect", q, error, notice } = await searchParams;
  const { db } = await requireStaff();
  let query = db.from("organizations").select("id, name, website, stage, contact_email, source, created_at, brands(count)").eq("stage", stage).order("created_at", { ascending: false }).limit(500);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,website.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data: orgs } = await query;
  return (
    <>
      <div className="flex items-center justify-between">
        <h1>{stage === "customer" ? "Customers" : stage === "prospect" ? "Prospects" : stage}</h1>
        <form className="flex gap-2">
          <input type="hidden" name="stage" value={stage} />
          <input name="q" defaultValue={q} placeholder="Search name or website" className="w-64" />
        </form>
      </div>
      {error && <Notice tone="red">{error}</Notice>}
      {notice && <Notice tone="green">{notice}</Notice>}
      <Card>
        <table>
          <thead>
            <tr><th>Name</th><th>Website</th><th>Brands</th><th>Contact</th><th>Source</th><th>Stage</th></tr>
          </thead>
          <tbody>
            {(orgs ?? []).map((o) => (
              <tr key={o.id}>
                <td><Link className="link font-medium" href={`/ops/orgs/${o.id}`}>{o.name}</Link></td>
                <td className="mono">{o.website?.replace("https://", "")}</td>
                <td>{(o.brands as unknown as { count: number }[])[0]?.count ?? 0}</td>
                <td>{o.contact_email}</td>
                <td className="text-xs text-stone-500">{o.source}</td>
                <td><StatusBadge status={o.stage} /></td>
              </tr>
            ))}
            {!orgs?.length && <tr><td colSpan={6} className="text-stone-500">Nothing here yet.</td></tr>}
          </tbody>
        </table>
      </Card>
      {stage === "prospect" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Add prospect">
            <form action={createOrg} className="grid grid-cols-2 gap-3">
              <label className="col-span-2">Company name<input name="name" required /></label>
              <label>Website<input name="website" placeholder="example.nl" /></label>
              <label>Country<input name="country" placeholder="NL" maxLength={2} /></label>
              <label>Contact name<input name="contact_name" /></label>
              <label>Contact email<input name="contact_email" type="email" /></label>
              <label className="col-span-2">Notes<textarea name="notes" rows={2} /></label>
              <div><Button type="submit">Add prospect</Button></div>
            </form>
          </Card>
          <Card title="Import prospects (CSV)">
            <form action={importProspects} className="space-y-3">
              <p className="text-sm text-stone-600">
                Header row required. Columns: <code>name</code> (required), <code>website</code>, <code>contact_name</code>, <code>contact_email</code>, <code>country</code>, <code>notes</code>. Comma or semicolon separated, max 2,000 rows. Existing websites are skipped.
              </p>
              <input type="file" name="file" accept=".csv,text/csv" required />
              <Button type="submit">Import</Button>
            </form>
          </Card>
        </div>
      )}
    </>
  );
}
