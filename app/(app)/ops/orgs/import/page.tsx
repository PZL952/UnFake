import Link from "next/link";
import { AutoRefresh } from "@/components/app/AutoRefresh";
import { PendingButton } from "@/components/PendingButton";
import { Button, Card, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { serviceDb } from "@/lib/supabase";
import { BULK_IMPORT_MAX_LINES, batchCounts, bulkScanSpacingMinutes, bulkSourceTime, isBulkSource, loadBatchRows, recentBatches } from "@/ops/bulkImport";
import { bulkImportProspects, queueImportScans, retryScan } from "../../actions";

export const metadata = { title: "Import prospects" };
// Creating up to 100 prospects with their brands and scans takes a few seconds per 10 lines.
export const maxDuration = 60;

const PLACEHOLDER = "Example Brand, https://examplebrand.nl\nSecond Label\tsecondlabel.com\nThird Shop thirdshop.be\nfourthbrand.nl";

export default async function ImportProspects({ searchParams }: { searchParams: Promise<{ batch?: string; error?: string; notice?: string }> }) {
  const { batch: rawBatch, error, notice } = await searchParams;
  const { db } = await requireStaff();
  const batches = await recentBatches(db);
  const batch = isBulkSource(rawBatch) ? rawBatch : batches[0];
  const rows = batch ? await loadBatchRows(db, [batch]) : [];
  const counts = batchCounts(rows.filter((r) => r.brandId).map((r) => r.state));
  const active = counts.queued + counts.running;
  const retryable = counts.failed + counts.cancelled;
  // When each waiting scan may start (jobs are service-role only; staff identity was verified above).
  const queuedIds = rows.filter((r) => r.state === "queued" && r.scan).map((r) => r.scan?.id as string);
  const startsAt = new Map<string, string>();
  if (queuedIds.length) {
    const { data: jobs } = await serviceDb().from("jobs").select("payload, run_after").eq("kind", "scan").eq("status", "queued").limit(1000);
    for (const j of jobs ?? []) startsAt.set(String((j.payload as { scanId?: string }).scanId), j.run_after);
  }
  const searchReady = !!(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);
  const here = batch ? `/ops/orgs/import?stage=prospect&batch=${encodeURIComponent(batch)}` : "/ops/orgs/import?stage=prospect";

  return (
    <>
      {active > 0 && <AutoRefresh seconds={20} />}
      <p className="text-sm"><Link className="link" href="/ops/orgs?stage=prospect">Prospects</Link></p>
      <h1>Import prospects</h1>
      {error && <Notice tone="red">{error}</Notice>}
      {notice && <Notice tone="green">{notice}</Notice>}
      <Card title="Paste companies">
        <form action={bulkImportProspects} className="space-y-3">
          <label>
            One company per line: brand name and official website
            <textarea name="lines" rows={10} required placeholder={PLACEHOLDER} className="mono" />
          </label>
          <p className="text-xs text-stone-500">
            Name and website may be separated by a comma, semicolon, tab or space; a line with only a website uses the site&apos;s name. Up to {BULK_IMPORT_MAX_LINES} lines per import. Each new line becomes a prospect with one brand (the website as official domain); product words are suggested by AI at the first scan. Companies whose website, official domain or name already exists are skipped.
          </p>
          <label className="flex items-center gap-2 font-normal">
            <input type="checkbox" name="auto_scan" defaultChecked /> Automatically run discovery scans after import
          </label>
          <p className="text-xs text-stone-500">
            Scans are queued one every {bulkScanSpacingMinutes()} minutes, so customer scans keep running in between. Same scan as &quot;Run a scan&quot; on a brand page: lookalike domains, new-domain feed{searchReady ? ", and paid Google/Shopping/Amazon search (max $1.10 per prospect with default limits)" : " (search is off: no DataForSEO credentials on the server)"}.
          </p>
          <PendingButton pendingText="Importing…">Import prospects</PendingButton>
        </form>
      </Card>

      <Card
        title={batch ? `Import of ${fmtDate(bulkSourceTime(batch))}` : "Import progress"}
        actions={
          batches.length > 1 && (
            <div className="flex flex-wrap gap-2 text-xs">
              {batches.map((b) => (
                <Link key={b} className={b === batch ? "font-semibold" : "link"} href={`/ops/orgs/import?stage=prospect&batch=${encodeURIComponent(b)}`}>{fmtDate(bulkSourceTime(b))}</Link>
              ))}
            </div>
          )
        }
      >
        {!batch ? (
          <p className="text-sm text-stone-500">No imports yet.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">
              {rows.length} prospect{rows.length === 1 ? "" : "s"} · scans: {counts.done} done · {counts.running} running · {counts.queued} waiting · {counts.failed} failed{counts.cancelled ? ` · ${counts.cancelled} cancelled` : ""} · {counts["not scanned"]} not scanned
              {active > 0 && <span className="text-stone-500"> · this page refreshes itself</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              {retryable > 0 && (
                <form action={queueImportScans}>
                  <input type="hidden" name="batch" value={batch} />
                  <input type="hidden" name="mode" value="failed" />
                  <PendingButton variant="secondary" pendingText="Queuing…">Retry failed scans ({retryable})</PendingButton>
                </form>
              )}
              {counts["not scanned"] > 0 && (
                <form action={queueImportScans}>
                  <input type="hidden" name="batch" value={batch} />
                  <input type="hidden" name="mode" value="unscanned" />
                  <PendingButton variant="secondary" pendingText="Queuing…">Scan the {counts["not scanned"]} not scanned</PendingButton>
                </form>
              )}
            </div>
            <table>
              <thead><tr><th>Company</th><th>Website</th><th>Brand</th><th>Scan</th><th>When</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.orgId}-${r.brandId}`}>
                    <td><Link className="link font-medium" href={`/ops/orgs/${r.orgId}`}>{r.name}</Link>{r.stage !== "prospect" && <span className="ml-2"><StatusBadge status={r.stage} /></span>}</td>
                    <td className="mono">{r.website?.replace("https://", "")}</td>
                    <td>{r.brandId ? <Link className="link" href={`/ops/brands/${r.brandId}`}>{r.brandName}</Link> : <span className="text-stone-400">no brand</span>}</td>
                    <td>
                      {r.scan ? <Link href={`/ops/scans/${r.scan.id}`}><StatusBadge status={r.state} /></Link> : <span className="text-xs text-stone-400">not scanned</span>}
                      {r.state === "failed" && r.scan?.error && <div className="text-xs text-red-700">{r.scan.error.slice(0, 120)}</div>}
                    </td>
                    <td className="text-xs tabular-nums">
                      {r.state === "queued" && r.scan ? `starts ${fmtDate(startsAt.get(r.scan.id) ?? r.scan.created_at)} or later` : r.scan ? fmtDate(r.scan.created_at) : ""}
                    </td>
                    <td>
                      {(r.state === "failed" || r.state === "cancelled") && r.scan && (
                        <form action={retryScan}>
                          <input type="hidden" name="scan_id" value={r.scan.id} />
                          <input type="hidden" name="back" value={here} />
                          <Button type="submit" variant="secondary">Retry</Button>
                        </form>
                      )}
                      {r.state === "done" && r.scan && <Link className="link text-xs" href={`/ops/findings?brand=${r.brandId}`}>Findings</Link>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
