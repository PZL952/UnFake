import Link from "next/link";
import { notFound } from "next/navigation";
import { PendingButton } from "@/components/PendingButton";
import { Button, Card, CategoryBadge, Defanged, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { isWithinDomains } from "@/discovery/normalize";
import { FAR_BELOW_PCT } from "@/discovery/priceCheck";
import { PLATFORM_DOMAINS, SOCIAL_DOMAINS, socialHandle } from "@/discovery/score";
import { type Candidate, isPhotoSource } from "@/discovery/types";
import { requireStaff } from "@/lib/auth";
import { adLibraryPageUrl } from "@/lib/portal";
import { fetchReportImage } from "@/ops/reportImage";
import { checkFindingViaUrlscan, createCase, evidenceLink, reviewFinding } from "../../actions";

const PHOTO_VERDICT: Record<string, string> = {
  exact_file: "identical file (copy of the official photo)",
  near_duplicate: "same photo, resized or recompressed",
  modified_copy: "same photo, edited (mirrored, cropped, zoomed, new background or borders added)",
  no_copy: "not the official photo (similar picture only)",
  unverifiable: "could not be checked (page or images unreadable)",
};

// The urlscan check waits for the scan (up to ~2 minutes).
export const maxDuration = 180;

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-1 text-sm">
      {rows.filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-stone-500">{k}</dt><dd className="break-words">{v}</dd></div>
      ))}
    </dl>
  );
}

export default async function FindingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; note?: string }> }) {
  const { id } = await params;
  const { error, note } = await searchParams;
  const { db } = await requireStaff();
  const { data: f } = await db.from("findings").select("*, brands(id, name), cases(id, status)").eq("id", id).maybeSingle();
  if (!f) notFound();
  const { data: shots } = await db.from("evidence").select("id, storage_path, file_name, description, captured_at").eq("finding_id", id).is("case_id", null).order("created_at", { ascending: false });
  const c = f.facts as Partial<Candidate>;
  const a = f.assessment as Candidate["assessment"] | null;
  const d = c.domain;
  const p = c.page;
  const photoQueries = [...new Set((c.provenance ?? []).filter((pr) => isPhotoSource(pr.source)).map((pr) => pr.query))].filter((u) => u.startsWith("https://"));
  const PROVIDER_NAME: Record<string, string> = { dataforseo_search_by_image: "Google image search", gcv_web_detection: "Cloud Vision web detection", serpapi_lens: "Google Lens (exact matches)" };
  const photoProviders = [...new Set((c.provenance ?? []).filter((pr) => isPhotoSource(pr.source)).map((pr) => PROVIDER_NAME[pr.source] ?? pr.source))].join(" and ");
  const handle = isWithinDomains(f.registrable_domain, SOCIAL_DOMAINS) ? socialHandle(f.url, c.title) : undefined;
  const check = c.photoCheck;
  const officialSrc = check?.officialImage ?? photoQueries[0];
  const [officialImg, pageImg] = photoQueries.length
    ? await Promise.all([officialSrc ? fetchReportImage([officialSrc]) : undefined, check?.bestImage ? fetchReportImage([check.bestImage]) : undefined])
    : [undefined, undefined];
  return (
    <>
      <p className="text-sm"><Link className="link" href={`/ops/brands/${f.brands?.id}`}>{f.brands?.name}</Link> · <Link className="link" href="/ops/findings">Review queue</Link></p>
      <div className="flex flex-wrap items-center gap-3">
        <h1>{f.registrable_domain}</h1>
        <CategoryBadge category={f.category} />
        <span className="text-sm text-stone-500">priority {f.score}/100 (not a probability of infringement)</span>
      </div>
      <Defanged url={f.url} />
      {error && <Notice tone="red">{error}</Notice>}
      {note && <Notice tone="green">{note}</Notice>}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-6">
        <Card title="Observed facts">
          <Facts rows={[
            ["Found via", (c.provenance ?? []).map((pr) => `${pr.source}${pr.query ? `: ${pr.query}` : ""}`).join("; ")],
            ["First / last seen", `${fmtDate(f.first_seen)} / ${fmtDate(f.last_seen)}`],
            ["Retrieval", `${f.retrieval}${p?.error ? ` (${p.error})` : ""}`],
            ["Availability now", c.availability],
            ["Inspected", fmtDate(f.inspected_at)],
            ["Registered", d?.registeredAt?.slice(0, 10)],
            ["Registrar", d?.registrar ? `${d.registrar}${d.registrarAbuseEmail ? ` · abuse: ${d.registrarAbuseEmail}` : ""}` : undefined],
            ["IP / network", d ? `${d.a.join(", ")}${d.ipNetwork ? ` · ${d.ipNetwork}` : ""}${d.ipCountry ? ` (${d.ipCountry})` : ""}` : undefined],
            ["Host abuse contact", [d?.hostAbuseForm, d?.hostAbuseEmail].filter(Boolean).join(" · ") || undefined],
            ["Mail (MX)", d ? (d.mx ? "yes" : "no") : undefined],
            ["Archived since", d?.archivedSnapshot?.timestamp?.slice(0, 8)],
            ["Page title", p?.title ?? c.title],
            ["HTTP", p?.httpStatus ? `${p.httpStatus} → ${p.finalUrl}` : undefined],
            ["Redirects", p?.redirectChain?.length ? p.redirectChain.join(" → ") : undefined],
            ["Brand mentions", p?.brandMentions],
            ["Shop markers", p?.shopSignals?.join(", ")],
            ["Discount words", p?.discountSignals?.join(", ")],
            ["Parked / inactive", [...(p?.parkedSignals ?? []), ...(p?.inactiveSignals ?? [])].join(", ")],
            ["Seller", c.seller],
            ["Price", c.price !== undefined ? `${c.price} ${c.currency ?? ""}` : undefined],
            ["Cluster", c.clusterHints?.join("; ")],
          ]} />
        </Card>
        {(c.lastGoodPage || c.urlscanSeen?.length) && (
          <Card title="Earlier evidence (kept when the site is unreachable now)">
            {c.lastGoodPage && (
              <Facts rows={[
                ["Seen", `${fmtDate(c.lastGoodPage.seenAt)} · ${c.lastGoodPage.via === "archive" ? "public archive copy (web.archive.org)" : "read by Unfake"}`],
                ["Page title", c.lastGoodPage.title],
                ["Brand mentions", c.lastGoodPage.brandMentions],
                ["Shop markers", c.lastGoodPage.shopSignals.join(", ")],
                ["Discount words", c.lastGoodPage.discountSignals.join(", ")],
              ]} />
            )}
            {(c.urlscanSeen ?? []).map((u) => (
              <p key={u.resultUrl} className="mt-2 text-sm">
                urlscan.io public scan {fmtDate(u.at)}: “{u.title ?? "no title"}”{u.status ? ` · HTTP ${u.status}` : ""}{u.ip ? ` · ${u.ip}` : ""} ·{" "}
                <a className="link" href={u.resultUrl} rel="noreferrer noopener" target="_blank">result</a>
                {u.screenshot ? <> · <a className="link" href={u.screenshot} rel="noreferrer noopener" target="_blank">screenshot</a></> : null}
              </p>
            ))}
            <p className="mt-2 text-xs text-stone-500">Dated observations, not proof of current activity. Re-check the site before any complaint.</p>
          </Card>
        )}
        {c.ad && (
          <Card title="Ad in the Meta Ad Library">
            <Facts rows={[
              ["Advertiser", c.ad.pageId ? <a key="adv" className="link" href={adLibraryPageUrl(c.ad.pageId)} rel="noreferrer noopener" target="_blank">{c.ad.advertiser || c.ad.pageId}</a> : c.ad.advertiser],
              ["Running since", c.ad.startedAt?.slice(0, 10)],
              ["Shown on", c.ad.platforms.join(", ")],
              ["Links to", c.ad.linkDomains.length ? c.ad.linkDomains.map((d) => <div key={d}><Defanged url={d} /></div>) : "no link shown"],
              ["Last seen active", fmtDate(c.ad.lastSeen)],
            ]} />
            {[...c.ad.linkTitles, ...c.ad.bodies].map((t, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: texts can repeat; order is fixed
              <blockquote key={i} className="mt-3 whitespace-pre-line border-l-2 border-stone-300 pl-3 text-sm text-stone-700">{t}</blockquote>
            ))}
            <p className="mt-3 text-sm"><a className="link" href={f.url} rel="noreferrer noopener" target="_blank">Open this ad in the Ad Library</a></p>
            <p className="mt-1 text-xs text-stone-500">Text as shown in the Ad Library. For a screenshot of the ad as evidence, use the urlscan.io button.</p>
          </Card>
        )}
        {c.googleAds && (
          <Card title="Google Ads Transparency Center">
            <Facts rows={[
              ["Advertiser", c.googleAds.advertisers.length ? c.googleAds.advertisers.map((a) => <div key={a.id}><a className="link" href={`https://adstransparency.google.com/advertiser/${encodeURIComponent(a.id)}`} rel="noreferrer noopener" target="_blank">{a.name || a.id}</a>{a.verified === true ? " · verified by Google" : a.verified === false ? " · not verified" : ""}{a.approxAds !== undefined ? ` · ~${a.approxAds} ads` : ""}</div>) : "no ads found"],
              ["Ads", c.googleAds.creatives.length ? c.googleAds.creatives.map((x) => <div key={x.creativeId}>{x.url ? <a className="link" href={x.url} rel="noreferrer noopener" target="_blank">{x.format ?? "ad"}</a> : x.format ?? "ad"} · {x.firstShown?.slice(0, 10) ?? "?"} – {x.lastShown?.slice(0, 10) ?? "?"}{x.previewImage ? <> · <a className="link" href={x.previewImage} rel="noreferrer noopener" target="_blank">preview</a></> : null}</div>) : "none"],
              ["Checked", fmtDate(c.googleAds.checkedAt)],
            ]} />
          </Card>
        )}
        {photoQueries.length > 0 && (
          <Card title="Photo comparison (image search)">
            <p className="text-sm">
              {photoProviders} returned this page for an official photo. Image search also returns merely similar pictures, so{" "}
              {check?.source === "provider_image" ? "the copy of the page's image that the search provider returned" : "the page's own images"} were compared with the official photo:{" "}
              <span className={check?.matched ? "font-semibold text-red-700" : "font-semibold"}>{PHOTO_VERDICT[check?.verdict ?? "unverifiable"]}</span>
              {check?.compared ? ` (${check.compared} images compared)` : ""}.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <figure>
                {officialImg ? (
                  // biome-ignore lint/performance/noImgElement: a re-encoded data URI, not a remote image
                  <img src={officialImg} alt="Official product reference" className="h-48 w-full rounded border border-stone-200 object-contain" />
                ) : (
                  <div className="flex h-48 items-center justify-center rounded border border-stone-200 text-xs text-stone-500">official photo unavailable</div>
                )}
                <figcaption className="mt-1 text-xs text-stone-500">
                  Official · <a className="link" href={officialSrc} rel="noreferrer noopener" target="_blank">open</a>
                </figcaption>
              </figure>
              <figure>
                {pageImg ? (
                  // biome-ignore lint/performance/noImgElement: a re-encoded data URI, not a remote image
                  <img src={pageImg} alt="Closest match on this page" className="h-48 w-full rounded border border-stone-200 object-contain" />
                ) : (
                  <div className="flex h-48 items-center justify-center rounded border border-stone-200 text-xs text-stone-500">no page image to show</div>
                )}
                <figcaption className="mt-1 text-xs text-stone-500">{check?.bestImage ? <>Closest image on this page · <Defanged url={check.bestImage} /></> : "This page"}</figcaption>
              </figure>
            </div>
            <p className="mt-2 text-xs text-stone-500">
              {check?.bestDistance !== undefined ? `Hash differences ${check.bestDistance} (dHash) and ${check.bestPDistance ?? "?"} (pHash) of 64 bits; 0 is identical. Not a probability. ` : ""}
              {check?.via === "sscd" ? `Matched by the second-stage copy detector (SSCD similarity ${check.sscd}; same photo from 0.80). ` : check?.sscd !== undefined ? `Second-stage copy detector: best similarity ${check.sscd} (below 0.80). ` : ""}
              {check?.source === "provider_image" ? "The page itself was not read for this check (it may block us); the image is the search provider's copy of the page's picture. " : ""}
              Images are fetched by the server and re-encoded; the suspect site never sees your browser. Authorized resellers and shops with the same supplier use the same photos: check before acting.
            </p>
          </Card>
        )}
        {handle && (
          <Card title="Social media">
            <Facts rows={[["Platform", f.registrable_domain], ["Account", `@${handle}`], ["Post or profile", <Defanged key="u" url={f.url} />]]} />
            <p className="mt-2 text-xs text-stone-500">From Google&apos;s public search results only; we never log in or read the platform itself. Open it in a normal browser to check.</p>
          </Card>
        )}
        {p?.shopFacts && (
          <Card title="Shop details (from the site itself)">
            <Facts rows={[
              ["KvK", p.shopFacts.kvk.join(", ") || "none found"],
              ["VAT", p.shopFacts.vat.join(", ") || "none found"],
              ["Contact mail", p.shopFacts.emailDomains.length ? `@${p.shopFacts.emailDomains.join(", @")}${p.shopFacts.freeMailContact ? " (free mail provider)" : ""}` : "none found"],
              ["Payment methods", p.shopFacts.payments.join(", ") || "none mentioned"],
              ["Return policy", p.shopFacts.returnPolicy ? "mentioned" : "not mentioned"],
              ["Read from", p.shopFacts.sources.map((u) => <div key={u}><Defanged url={u} /></div>)],
            ]} />
            <p className="mt-2 text-xs text-stone-500">Only what the pages say. A KvK or VAT number still has to be checked in the register.</p>
          </Card>
        )}
        </div>
        <div className="space-y-6">
          <Card title="Deterministic assessment">
            {a ? (
              <div className="space-y-2 text-sm">
                <p className="font-medium">Signals</p>
                <ul className="list-disc pl-5">{a.signals.map((s) => <li key={s}>{s}</li>)}</ul>
                {a.missingEvidence.length > 0 && (<><p className="font-medium">Missing evidence</p><ul className="list-disc pl-5 text-stone-600">{a.missingEvidence.map((s) => <li key={s}>{s}</li>)}</ul></>)}
                <p><span className="font-medium">Next step:</span> {a.nextStep}</p>
              </div>
            ) : <p className="text-sm text-stone-500">Not assessed.</p>}
            {(f.retrieval !== "retrieved" || p?.via === "urlscan" || c.urlscan) && (
              <div className="mt-4 border-t border-stone-200 pt-3 text-sm">
                {p?.via === "urlscan" && <p className="mb-2 text-stone-600">Page facts come from urlscan.io&apos;s browser: the site refuses our own scanner.</p>}
                {c.urlscan?.error && <p className="mb-2 text-amber-700">Last urlscan check failed: {c.urlscan.error}</p>}
                {c.urlscan?.resultUrl && <p className="mb-2"><a className="link" href={c.urlscan.resultUrl} rel="noreferrer noopener" target="_blank">urlscan.io result</a> ({fmtDate(c.urlscan.checkedAt)})</p>}
                <form action={checkFindingViaUrlscan}>
                  <input type="hidden" name="finding_id" value={id} />
                  <PendingButton variant="secondary" pendingText="Working… (up to 2 minutes, keep this page open)">{c.urlscan ? "Check again via urlscan.io" : "Screenshot + read page via urlscan.io"}</PendingButton>
                </form>
                <p className="mt-1 text-xs text-stone-500">{isWithinDomains(f.registrable_domain, PLATFORM_DOMAINS) ? "Takes up to two minutes. Saves a screenshot of this ad, post or listing as evidence; the assessment stays as it is." : "Takes up to two minutes. Re-scores the finding from the rendered page; blocked findings with score 30+ get this automatically."}</p>
              </div>
            )}
          </Card>
          {!!shots?.length && (
            <Card title="Evidence on this finding">
              <ul className="space-y-1 text-sm">
                {shots.map((e) => (
                  <li key={e.id}>
                    <form action={evidenceLink} className="inline"><input type="hidden" name="path" value={e.storage_path} /><button type="submit" className="link">{e.file_name}</button></form>
                    <span className="text-stone-500"> · {fmtDate(e.captured_at)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-stone-500">Moves to the case when you open one.</p>
            </Card>
          )}
          <Card title="AI second opinion (advisory)">
            {f.ai ? <pre className="overflow-x-auto text-xs">{JSON.stringify(f.ai, null, 2)}</pre> : <p className="text-sm text-stone-500">None.</p>}
          </Card>
          <Card title="Your conclusion">
            <form action={reviewFinding} className="space-y-3">
              <input type="hidden" name="id" value={f.id} />
              <label>Status
                <select name="review_status" defaultValue={f.review_status}>
                  <option value="new">new</option>
                  <option value="watch">watch</option>
                  <option value="confirmed_threat">confirmed threat</option>
                  <option value="dismissed">dismissed</option>
                </select>
              </label>
              <label>Note<textarea name="review_note" rows={3} defaultValue={f.review_note ?? ""} /></label>
              <label className="flex items-center gap-2 font-normal"><input type="checkbox" name="visible_to_customer" defaultChecked={f.visible_to_customer} /> Show to customer</label>
              <Button type="submit" variant="secondary">Save review</Button>
              {f.reviewed_at && <p className="text-xs text-stone-500">Last reviewed {fmtDate(f.reviewed_at)}</p>}
            </form>
          </Card>
          <Card title="Case">
            {(f.cases ?? []).length ? (
              <ul className="text-sm">{f.cases.map((x) => <li key={x.id}><Link className="link" href={`/ops/cases/${x.id}`}>Open case</Link> <StatusBadge status={x.status} /></li>)}</ul>
            ) : (
              <form action={createCase} className="space-y-2">
                <input type="hidden" name="finding_id" value={f.id} />
                <label>Title<input name="title" defaultValue={`${f.registrable_domain}: ${f.category?.replaceAll("_", " ") ?? "review"}`} /></label>
                <Button type="submit">Open case</Button>
              </form>
            )}
          </Card>
        </div>
      </div>
      {(p?.products?.length ?? 0) > 0 && (
          <Card title={`Products on this page (${p?.products?.length})`}>
            <table>
              <thead>
                <tr><th>Product</th><th className="text-right">Price</th><th className="text-right">Was</th><th className="text-right">Discount</th><th className="text-right">Brand price</th><th className="text-right">Market price</th><th className="text-right">vs market</th><th>Source</th></tr>
              </thead>
              <tbody>
                {p?.products?.map((pr) => (
                  <tr key={pr.name}>
                    <td>
                      {pr.mentionsBrand ? <span className="font-semibold">{pr.name}</span> : pr.name}
                      {pr.url && <div><Defanged url={pr.url} /></div>}
                    </td>
                    <td className="text-right tabular-nums whitespace-nowrap">{pr.price !== undefined ? `€ ${pr.price.toFixed(2)}` : "–"}</td>
                    <td className="text-right tabular-nums whitespace-nowrap text-stone-500">{pr.oldPrice !== undefined ? `€ ${pr.oldPrice.toFixed(2)}` : ""}</td>
                    <td className="text-right tabular-nums">{pr.discountPct !== undefined ? <span className={pr.discountPct >= 50 ? "font-semibold text-red-700" : ""}>−{pr.discountPct}%</span> : ""}</td>
                    <td className="text-right tabular-nums whitespace-nowrap" title={pr.official ? `Matched: ${pr.official.name}` : undefined}>
                      {pr.official ? (
                        <>
                          € {pr.official.price.toFixed(2)}{" "}
                          <span className={pr.official.pctBelow >= FAR_BELOW_PCT ? "font-semibold text-red-700" : "text-stone-500"}>
                            ({pr.official.pctBelow > 0 ? `−${pr.official.pctBelow}%` : `+${-pr.official.pctBelow}%`})
                          </span>
                        </>
                      ) : (
                        ""
                      )}
                    </td>
                    <td className="text-right tabular-nums whitespace-nowrap text-stone-500" title={pr.market ? `${pr.market.offers} offers, € ${pr.market.low.toFixed(2)} – € ${pr.market.high.toFixed(2)}` : undefined}>
                      {pr.market ? `€ ${pr.market.median.toFixed(2)} (${pr.market.offers})` : ""}
                    </td>
                    <td className="text-right tabular-nums">
                      {pr.market ? <span className={pr.market.pctBelow >= FAR_BELOW_PCT ? "font-semibold text-red-700" : ""}>{pr.market.pctBelow > 0 ? `−${pr.market.pctBelow}%` : `+${-pr.market.pctBelow}%`}</span> : ""}
                    </td>
                    <td className="text-xs text-stone-500">{pr.via}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-stone-500">Bold: name contains the brand. Read from the page as shown. Brand price: from the brand's own product list (hover for the matched product). Market price: median of similar Google Shopping/Amazon offers in this scan (number of offers in brackets, at least 3). It is not the official price, and those offers can include fakes too.</p>
          </Card>
        )}
    </>
  );
}
