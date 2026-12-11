import Link from "next/link";
import { BtnLink, btnClass } from "@/components/app/ui";
import { Badge, Button, Card, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { batchCounts, bulkSourceTime, loadBatchRows, recentBatches } from "@/ops/bulkImport";
import { authorizationValid } from "@/ops/caseFlow";
import { REVIEW_SCORE } from "@/ops/dashboard";
import { latestScanPerOrg } from "@/ops/scanReportFile";
import { createOrg, importProspects } from "../actions";

export const metadata = { title: "Organizations" };

export default async function Orgs({ searchParams }: { searchParams: Promise<{ stage?: string; q?: string; error?: string; notice?: string }> }) {
  const { stage = "prospect", q, error, notice } = await searchParams;
  const { db } = await requireStaff();
  let query = db.from("organizations").select("id, name, website, stage, contact_email, source, created_at, brands(count)").eq("stage", stage).order("created_at", { ascending: false }).limit(500);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,website.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data: orgs } = await query;
  // Customers: what needs attention per customer (findings to review, open cases, brands without authorization).
  const ids = stage === "customer" ? (orgs ?? []).map((o) => o.id) : [];
  const [findings, cases, brands] = ids.length
    ? await Promise.all([
        db.from("findings").select("org_id, brand_id, registrable_domain").in("org_id", ids).eq("review_status", "new").gte("score", REVIEW_SCORE).limit(10000),
        db.from("cases").select("org_id, status").in("org_id", ids).not("status", "in", "(removed,closed)").limit(5000),
        db.from("brands").select("org_id, authorizations(valid_from, valid_until, revoked_at)").in("org_id", ids),
      ])
    : [];
  const status = new Map<string, { review: Set<string>; open: number; noAuth: number }>(ids.map((i) => [i, { review: new Set(), open: 0, noAuth: 0 }]));
  for (const f of findings?.data ?? []) status.get(f.org_id)?.review.add(`${f.brand_id}|${f.registrable_domain}`);
  for (const c of cases?.data ?? []) {
    const st = status.get(c.org_id);
    if (st) st.open++;
  }
  for (const b of brands?.data ?? []) {
    const st = status.get(b.org_id);
    if (st && !(b.authorizations ?? []).some((a) => authorizationValid(a))) st.noAuth++;
  }
  const customers = stage === "customer";
  // Latest finished scan per organization, for the "download report" button.
  const orgIds = (orgs ?? []).map((o) => o.id);
  const { data: doneScans } = orgIds.length
    ? await db.from("scans").select("id, org_id, finished_at, created_at").in("org_id", orgIds).eq("status", "done").order("finished_at", { ascending: false, nullsFirst: false }).limit(5000)
    : { data: [] };
  const latestScan = latestScanPerOrg(doneScans ?? []);
  // Progress of the latest bulk import while its scans are waiting or running.
  const latestBatch = stage === "prospect" ? (await recentBatches(db, 1))[0] : undefined;
  const batchRows = latestBatch ? await loadBatchRows(db, [latestBatch]) : [];
  const bc = batchCounts(batchRows.filter((r) => r.brandId).map((r) => r.state));
  return (
    <>
      <div className="flex items-center justify-between">
        <h1>{stage === "customer" ? "Customers" : stage === "prospect" ? "Prospects" : stage}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex gap-2">
            <input type="hidden" name="stage" value={stage} />
            <input name="q" defaultValue={q} placeholder="Search name or website" className="w-64" />
          </form>
          {stage === "prospect" && <BtnLink variant="primary" href="/ops/orgs/import?stage=prospect">Import prospects</BtnLink>}
        </div>
      </div>
      {error && <Notice tone="red">{error}</Notice>}
      {notice && <Notice tone="green">{notice}</Notice>}
      {latestBatch && bc.queued + bc.running + bc.failed > 0 && (
        <Notice tone={bc.failed ? "amber" : "gray"}>
          Import of {fmtDate(bulkSourceTime(latestBatch))}: {bc.done} of {batchRows.length} scans done, {bc.running} running, {bc.queued} waiting{bc.failed ? `, ${bc.failed} failed` : ""}.{" "}
          <Link className="link" href={`/ops/orgs/import?stage=prospect&batch=${encodeURIComponent(latestBatch)}`}>View progress</Link>
        </Notice>
      )}
      <Card>
        <table>
          <thead>
            <tr><th>Name</th><th>Website</th><th>Brands</th>{customers ? <><th>To review</th><th>Open cases</th><th>Authorization</th></> : <><th>Contact</th><th>Source</th></>}<th>Latest scan</th><th>Stage</th></tr>
          </thead>
          <tbody>
            {(orgs ?? []).map((o) => (
              <tr key={o.id}>
                <td><Link className="link font-medium" href={`/ops/orgs/${o.id}`}>{o.name}</Link></td>
                <td className="mono">{o.website?.replace("https://", "")}</td>
                <td>{(o.brands as unknown as { count: number }[])[0]?.count ?? 0}</td>
                {customers ? (
                  <>
                    <td className="tabular-nums">{status.get(o.id)?.review.size ? <Link className="link font-semibold" href={`/ops/findings?org=${o.id}`}>{status.get(o.id)?.review.size}</Link> : 0}</td>
                    <td className="tabular-nums">{status.get(o.id)?.open ? <Link className="link" href={`/ops/orgs/${o.id}?tab=cases`}>{status.get(o.id)?.open}</Link> : 0}</td>
                    <td>{status.get(o.id)?.noAuth ? <Badge tone="red">{status.get(o.id)?.noAuth} brand(s) missing</Badge> : <Badge tone="green">ok</Badge>}</td>
                  </>
                ) : (
                  <>
                    <td>{o.contact_email}</td>
                    <td className="text-xs text-stone-500">{o.source}</td>
                  </>
                )}
                <td className="whitespace-nowrap">
                  {latestScan.get(o.id) ? (
                    <span className="flex items-center gap-2">
                      <a className={btnClass("secondary", "sm")} href={`/ops/orgs/${o.id}/latest-report`} download>
                        Download HTML
                      </a>
                      <span className="text-xs text-stone-500">{fmtDate(latestScan.get(o.id)?.finished_at ?? latestScan.get(o.id)?.created_at)}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-stone-500">No scan yet</span>
                  )}
                </td>
                <td><StatusBadge status={o.stage} /></td>
              </tr>
            ))}
            {!orgs?.length && <tr><td colSpan={customers ? 8 : 7} className="text-stone-500">Nothing here yet.</td></tr>}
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
