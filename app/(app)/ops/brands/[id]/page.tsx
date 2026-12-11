import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Button, Card, DeleteForm, fmtDate, Notice, StatusBadge } from "@/components/ui";
import type { SweepPlan } from "@/discovery/marketSweep";
import { requireStaff } from "@/lib/auth";
import { authorizationValid } from "@/ops/caseFlow";
import { addAuthorization, deleteBrand, evidenceLink, revokeAuthorization, runMarketSweepNow, startScan, suggestBrandTerms, updateBrand, updateMarketSweep } from "../../actions";

// Suggesting product words reads the official site and calls the AI provider.
export const maxDuration = 60;

const join = (a: string[]) => a.join(", ");

export default async function BrandPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; terms?: string }> }) {
  const { id } = await params;
  const { error, terms } = await searchParams;
  const { db } = await requireStaff();
  const { data: b } = await db.from("brands").select("*, organizations(id, name, stage)").eq("id", id).maybeSingle();
  if (!b) notFound();
  const [{ data: auths }, { data: scans }, { data: stats }] = await Promise.all([
    db.from("authorizations").select("*").eq("brand_id", id).order("created_at", { ascending: false }),
    db.from("scans").select("id, status, kind, created_at, metrics").eq("brand_id", id).order("created_at", { ascending: false }).limit(5),
    db.from("findings").select("review_status, score").eq("brand_id", id),
  ]);
  // The latest marketplace sweep plan and the official photos the latest scan read (both from scan metrics).
  const { data: history } = await db.from("scans").select("metrics").eq("brand_id", id).eq("status", "done").order("finished_at", { ascending: false }).limit(20);
  const metricJson = <T,>(key: string): T | undefined => {
    for (const row of history ?? []) {
      const v = (row.metrics as Record<string, unknown> | null)?.[key];
      if (typeof v === "string")
        try {
          return JSON.parse(v) as T;
        } catch {}
    }
    return undefined;
  };
  const sweepPlan = metricJson<SweepPlan>("marketPlan");
  // Health of the latest sweep (AI provider, searches), so a failing provider is visible here and not only in the scan.
  const lastSweep = (history ?? []).map((r) => r.metrics as Record<string, string | number> | null).find((m) => m && "marketPlan" in m);
  const sweepAi = lastSweep?.marketAiStatus === undefined ? undefined : String(lastSweep.marketAiStatus);
  const scanRefs = metricJson<{ image: string; page: string }[]>("referencePhotos") ?? [];
  const confirmed = (stats ?? []).filter((f) => f.review_status === "confirmed_threat").length;
  const toReview = (stats ?? []).filter((f) => f.review_status === "new" && f.score >= 30).length;
  const products = Array.isArray(b.products) ? (b.products as { name: string; gtin?: string; price?: number; image?: string }[]) : [];
  const searchReady = !!(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);
  return (
    <>
      <p className="text-sm"><Link className="link" href={`/ops/orgs/${b.organizations?.id}`}>{b.organizations?.name}</Link></p>
      <div className="flex items-center gap-3">
        <h1>{b.name}</h1>
        {b.monitoring_enabled && <Badge tone="blue">monitoring every {b.monitoring_interval_hours} h</Badge>}
        {confirmed > 0 ? (
          <a className="ml-auto inline-flex items-center rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white shadow-xs hover:bg-brand-dark" href={`/ops/brands/${id}/sales-report`} target="_blank" rel="noreferrer">Sales report ({confirmed})</a>
        ) : (
          <span className="ml-auto text-sm text-stone-500" title="Confirm findings in the review queue first">Sales report: confirm findings first</span>
        )}
      </div>
      {error && <Notice tone="red">{error}</Notice>}
      {terms === "ai" && <Notice tone="amber">Product words suggested by AI from the official site: {join(b.category_terms)}. Check them under Brand profile; remove words that also fit other things the brand name can mean.</Notice>}
      <div className="grid gap-6 md:grid-cols-3">
        <Card title="Run a scan">
          <form action={startScan} className="space-y-2 text-sm">
            <input type="hidden" name="brand_id" value={id} />
            <label className="flex items-center gap-2 font-normal"><input type="checkbox" name="typos" defaultChecked /> Lookalike domains incl. typos (free)</label>
            <label className="flex items-center gap-2 font-normal"><input type="checkbox" name="search" defaultChecked={searchReady} disabled={!searchReady} /> Google, Shopping, Amazon search (paid, max ${String(b.max_usd_per_run)})</label>
            {!searchReady && <p className="text-xs text-amber-700">Search needs DataForSEO credentials on the server.</p>}
            <label className="font-normal">New-domain feed days<input name="nrd_days" type="number" min={0} max={7} defaultValue={2} /></label>
            <Button type="submit">Queue scan</Button>
          </form>
          <ul className="mt-4 space-y-1 text-sm">
            {(scans ?? []).map((s) => (
              <li key={s.id}><Link className="link" href={`/ops/scans/${s.id}`}>{fmtDate(s.created_at)}</Link> <StatusBadge status={s.status} /></li>
            ))}
          </ul>
        </Card>
        <Card title="Findings">
          <p className="text-3xl font-semibold tabular-nums">{toReview}</p>
          <p className="text-sm text-stone-500">to review (score ≥ 30) of {stats?.length ?? 0} total</p>
          <p className="mt-3 text-sm"><Link className="link" href={`/ops/findings?brand=${id}`}>Open review queue</Link> · <Link className="link" href={`/ops/findings?brand=${id}&status=all&min=0`}>All findings</Link></p>
          <div className="mt-4 border-t border-stone-100 pt-3">
            {confirmed > 0 ? (
<>
              <a className="inline-flex items-center rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white shadow-xs hover:bg-brand-dark" href={`/ops/brands/${id}/sales-report`} target="_blank" rel="noreferrer">Sales report ({confirmed} confirmed)</a>
              <a className="ml-3 text-sm link" href={`/ops/brands/${id}/sales-report/pdf`}>PDF</a>
              <a className="ml-3 text-sm link" href={`/ops/brands/${id}/sales-report/pdf?lang=en`}>PDF (English)</a>
              </>
            ) : (
              <span className="inline-flex items-center rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white opacity-50" aria-disabled="true">Sales report</span>
            )}
            <p className="mt-1 text-xs text-stone-500">For a prospect: the 2–4 strongest confirmed findings in detail (screenshot, reasons, facts, action), the rest as a list, and counts of watched and unreviewed findings. Run urlscan on featured websites first for screenshots. The report page also offers HTML, English and a version without links.{confirmed === 0 && " Confirm findings in the review queue first."}</p>
            {confirmed > 0 && <p className="mt-1 text-xs text-stone-500">Websites are rechecked before the report is made. Offline, parked, suspended and unrelated redirected sites are left out of the active findings (the report page can list them as historical). Sites that could not be verified are flagged on the report page, so check there before sending a PDF.</p>}
          </div>
        </Card>
        <Card title="Authorization">
          {(auths ?? []).map((a) => (
            <div key={a.id} className="mb-3 text-sm">
              <div className="flex items-center gap-2">
                {authorizationValid(a) ? <Badge tone="green">valid</Badge> : <Badge tone="red">{a.revoked_at ? "revoked" : "not valid now"}</Badge>}
                <span className="font-medium">{a.signatory_name}</span>
              </div>
              <p className="text-stone-600">{a.valid_from} – {a.valid_until ?? "open-ended"} · {a.scope}</p>
              {a.ip_rights && <p className="text-stone-600">Rights: {a.ip_rights}</p>}
              {a.document_path && (
                <form action={evidenceLink}><input type="hidden" name="path" value={a.document_path} /><button type="submit" className="link text-xs">{a.document_path.includes("machtiging-") ? "Signed in portal: view document" : "View document"}</button></form>
              )}
              {!a.revoked_at && (
                <form action={revokeAuthorization}><input type="hidden" name="id" value={a.id} /><button type="submit" className="text-xs text-red-700">Revoke</button></form>
              )}
            </div>
          ))}
          {!auths?.length && <Notice tone="amber">No written authorization yet. Cases can&apos;t go to enforcement without one.</Notice>}
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-brand">Record authorization</summary>
            <form action={addAuthorization} className="mt-2 space-y-2">
              <input type="hidden" name="brand_id" value={id} />
              <label>Signed by<input name="signatory_name" required /></label>
              <label>Role<input name="signatory_role" placeholder="Director" /></label>
              <label>Scope<input name="scope" required placeholder="Fake webshops, marketplaces, social" /></label>
              <label>IP rights<input name="ip_rights" placeholder="EUTM 012345678, Benelux 1234567" /></label>
              <label>Valid from<input name="valid_from" type="date" required /></label>
              <label>Valid until<input name="valid_until" type="date" /></label>
              <label>Signed document (PDF)<input name="document" type="file" accept="application/pdf" /></label>
              <Button type="submit">Save</Button>
            </form>
          </details>
        </Card>
      </div>
      <Card title="Marketplace sweep">
        {"market_sweep" in b ? (
          <>
            <p className="mb-3 text-sm text-stone-600">
              Searches AliExpress, Alibaba, DHgate, Temu, SHEIN, Amazon, eBay, Etsy, TikTok and bol through Google Images (the marketplaces themselves are never visited): the brand name on every marketplace, and brandless design phrases per core product family on AliExpress, Alibaba, DHgate and Temu. An AI model compares each result with the family&apos;s official photos: &quot;same design&quot; is advice, never proof. Everything is automatic; the fields below only override it. About $0.05–0.20 per run.
            </p>
            <div className="mb-3 rounded border border-stone-200 p-3 text-sm">
              <p className="font-medium">Current plan {sweepPlan ? <span className="font-normal text-stone-500">(from the last sweep, {fmtDate(sweepPlan.createdAt)})</span> : <span className="font-normal text-stone-500">(made by the first sweep)</span>}</p>
              <p className="mt-1 text-xs text-stone-500">
                Photos: {products.some((p) => p.image) ? "the product photos entered above (override)" : scanRefs.length ? `${scanRefs.length} official photos read by the last scan` : "read from the official site by the first sweep"}.
                {" "}Phrases: {b.market_query?.trim() ? "your override lines below" : "written by AI per product family, once per set of photos (renewed after 30 days)"}.
              </p>
              {lastSweep ? (
                <p className={`mt-2 rounded px-2 py-1 text-xs ${sweepAi?.startsWith("FAILED") ? "bg-red-50 text-red-800" : sweepAi?.startsWith("DEGRADED") || lastSweep.marketQueryErrors ? "bg-amber-50 text-amber-800" : "bg-stone-50 text-stone-600"}`}>
                  Last sweep: AI {sweepAi ?? "not used"}
                  {lastSweep.marketAiErrors ? ` · errors: ${String(lastSweep.marketAiErrors)}` : ""}
                  {lastSweep.marketQueryErrors ? ` · searches: ${String(lastSweep.marketQueryErrorKinds ?? `${lastSweep.marketQueryErrors} failed`)}` : ""}
                  {lastSweep.marketJudged !== undefined ? ` · judged ${lastSweep.marketJudged} of ${lastSweep.marketListings ?? "?"} listings` : ""}
                </p>
              ) : null}
              {sweepPlan?.families.length ? (
                <ul className="mt-2 space-y-2">
                  {sweepPlan.families.map((f) => (
                    <li key={f.key} className="flex items-start gap-3">
                      <div className="flex gap-1">{f.refs.map((r) => (
                        // biome-ignore lint/performance/noImgElement: remote official photo, not optimised through next/image
                        <img key={r} src={r} alt="" className="h-12 w-12 rounded border border-stone-200 object-cover" referrerPolicy="no-referrer" />
                      ))}</div>
                      <div>
                        <p className="font-medium">{f.key}</p>
                        <p className="text-xs text-stone-600">{f.phrases.length ? f.phrases.join(" · ") : `no phrases${f.phraseError ? ` (${f.phraseError}; tried again next sweep)` : ""}`} <span className="text-stone-400">({f.phraseSource})</span></p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <form action={updateMarketSweep} className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input type="hidden" name="brand_id" value={id} />
              <label className="flex items-center gap-2"><input type="checkbox" name="market_sweep" defaultChecked={Boolean(b.market_sweep)} /> Weekly (customers only)</label>
              <label className="md:col-span-2">
                Override design phrases <span className="font-normal text-stone-400">(optional, one per line, without the brand name; replaces the AI phrases)</span>
                <textarea name="market_query" rows={3} defaultValue={b.market_query ?? ""} placeholder={"ring earplugs noise reduction silicone\nreusable concert earplugs ring shape"} />
              </label>
              <div className="flex items-center gap-3 md:col-span-3">
                <Button type="submit" variant="secondary">Save</Button>
                <span className="text-xs text-stone-500">Last sweep: {b.market_sweep_at ? fmtDate(b.market_sweep_at) : "never"}. Product photos entered under Products override the official photos.</span>
              </div>
            </form>
            <form action={runMarketSweepNow} className="mt-3 border-t border-stone-100 pt-3">
              <input type="hidden" name="brand_id" value={id} />
              <Button type="submit" disabled={!searchReady}>Run marketplace sweep now</Button>
            </form>
          </>
        ) : (
          <p className="text-sm text-stone-500">Not available yet: apply supabase/migrations/20261210150000_market_sweep.sql.</p>
        )}
      </Card>
      <Card title="Brand profile and monitoring">
        <form action={updateBrand} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input type="hidden" name="id" value={id} />
          <label>Name<input name="name" defaultValue={b.name} required /></label>
          <label>Official domains<input name="official_domains" defaultValue={join(b.official_domains)} /></label>
          <label>Authorized resellers (domains)<input name="authorized_domains" defaultValue={join(b.authorized_domains)} /></label>
          <label>Domain tokens<input name="domain_tokens" defaultValue={join(b.domain_tokens)} /></label>
          <label>Aliases<input name="aliases" defaultValue={join(b.aliases)} /></label>
          <label>Countries<input name="countries" defaultValue={join(b.countries)} /></label>
          <label className="md:col-span-3">
            Product words <span className="font-normal text-stone-400">(category terms)</span>
            <input name="category_terms" defaultValue={join(b.category_terms)} placeholder="empty: the next scan asks the AI" />
            <span className="mt-1 block text-xs font-normal text-stone-500">
              A search result about the brand name without any of these words is treated as another meaning of the name (Harley &quot;Fat Boy&quot;, a sheep called Dopper). Short nouns for the product types in NL, EN, DE and FR, matched inside words (&quot;fles&quot; also matches &quot;waterflessen&quot;). No brand names, colours or shop words.
            </span>
          </label>
          <label className="md:col-span-3">Extra search keywords<input name="keywords" defaultValue={join(b.keywords)} /></label>
          <label className="md:col-span-3">
            Products (one per line, optional <code>| GTIN</code>, <code>| price</code> and <code>| photo URL</code>, e.g. <code>Boxkleed Baby Bunny | 8712345678906 | 49,95 | https://brand.example/bunny.jpg</code>)
            <textarea name="products" rows={5} defaultValue={products.map((p) => [p.name, p.gtin, p.price?.toFixed(2).replace(".", ","), p.image].filter(Boolean).join(" | ")).join("\n")} />
            <span className="mt-1 block text-xs font-normal text-stone-500">Prices come from the brand (its own price list) and are used as the official price on findings. The first 10 products are also used as search queries. Photo URLs are optional: each scan reads product photos from the official site by itself and searches them with Google image search (5 per scan). Photos you enter here go first.</span>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" name="monitoring_enabled" defaultChecked={b.monitoring_enabled} /> Scheduled monitoring (customers only)</label>
          <label>Interval (hours)<input name="monitoring_interval_hours" type="number" min={6} defaultValue={b.monitoring_interval_hours} /></label>
          <label>Max paid searches per run<input name="max_paid_requests_per_run" type="number" min={0} max={200} defaultValue={b.max_paid_requests_per_run} /></label>
          <label>Max AI calls per run<input name="max_ai_calls_per_run" type="number" min={0} max={100} defaultValue={b.max_ai_calls_per_run} /></label>
          <label>Max USD per run<input name="max_usd_per_run" type="number" step="0.01" min={0} max={20} defaultValue={String(b.max_usd_per_run)} /></label>
          <div className="md:col-span-3"><Button type="submit" variant="secondary">Save</Button></div>
        </form>
        <div className="mt-3 border-t border-stone-100 pt-3">
          <DeleteForm action={deleteBrand} id={id} name={b.name} what="brand" warning="Deletes this brand with all its findings, scans and evidence files. Not possible while the brand has cases." />
        </div>
        <form action={suggestBrandTerms} className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 text-xs text-stone-500">
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="secondary">Suggest product words with AI</Button>
          <span>Reads the official site and replaces the words above (one small AI call). Unsaved edits above are lost.</span>
        </form>
      </Card>
    </>
  );
}
