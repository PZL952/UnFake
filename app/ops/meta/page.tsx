import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { Budget } from "@/discovery/budget";
import { assessMetaAd } from "@/discovery/score";
import { type MetaAdHit, type MetaPageStat, metaTokenAlert, metaTokenInfo, searchMetaAds } from "@/discovery/sources/metaAds";
import { type BrandProfile, BrandProfileSchema } from "@/discovery/types";
import { requireStaff } from "@/lib/auth";
import { brandProfile } from "@/ops/mapping";
import littleDutch from "../../../fixtures/brands/little-dutch.json";
import loop from "../../../fixtures/brands/loop-earplugs.json";
import secrid from "../../../fixtures/brands/secrid.json";

export const metadata = { title: "Meta Ad Library" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Research brands (not customers): read-only test searches, nothing is stored. */
const RESEARCH = [loop, littleDutch, secrid].map((b) => BrandProfileSchema.parse(b));

const day = (s: string | null) => (s ? s.slice(0, 10) : "never");

/**
 * Staff-only check of the Meta Ad Library connection: token status (from Meta's debug_token) and a live test search
 * for one brand in NL + BE. Shows counts, pages and how each ad would be scored. Nothing is saved; the token is never shown.
 */
export default async function MetaCheck({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const { db } = await requireStaff();
  const { brand: pick } = await searchParams;
  const [info, { data: rows }] = await Promise.all([metaTokenInfo(), db.from("brands").select("*").order("name").limit(200)]);
  const dbBrands = (rows ?? []).map(brandProfile);
  const choices: { key: string; profile: BrandProfile; research: boolean }[] = [
    ...dbBrands.map((p) => ({ key: p.id, profile: p, research: false })),
    ...RESEARCH.map((p) => ({ key: `research:${p.id}`, profile: p, research: true })),
  ];
  const alert = info && metaTokenAlert(info);
  const chosen = choices.find((c) => c.key === pick);

  let run: { hits: MetaAdHit[]; pages: MetaPageStat[]; error?: string; ms: number } | undefined;
  if (chosen && info?.valid) {
    const pages: MetaPageStat[] = [];
    const t = Date.now();
    const profile = { ...chosen.profile, countries: ["NL", "BE"] };
    const hits = await searchMetaAds(profile, new Budget(), { onPage: (p) => pages.push(p) }).catch((e: Error) => e);
    run = hits instanceof Error ? { hits: [], pages, error: hits.message, ms: Date.now() - t } : { hits, pages, ms: Date.now() - t };
  }

  return (
    <>
      <h1>Meta Ad Library</h1>
      <Card title="Token">
        {!info ? (
          <p className="text-stone-600">No META_AD_LIBRARY_TOKEN configured: scans skip Meta ads.</p>
        ) : (
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
            <dt className="text-stone-500">Status</dt>
            <dd>{info.valid ? <Badge tone="green">valid</Badge> : <Badge tone="red">not valid</Badge>} {info.error && <span className="text-red-700">{info.error}</span>}</dd>
            <dt className="text-stone-500">Type / app</dt>
            <dd>{info.type ?? "unknown"}{info.app ? ` · ${info.app}` : ""}</dd>
            <dt className="text-stone-500">Expires</dt>
            <dd>{day(info.expiresAt)}</dd>
            <dt className="text-stone-500">Data access until</dt>
            <dd>{day(info.dataAccessExpiresAt)}</dd>
            <dt className="text-stone-500">Permissions</dt>
            <dd>{info.scopes.length ? info.scopes.join(", ") : "none reported"}</dd>
          </dl>
        )}
        {alert && <p className="mt-3 text-sm font-medium text-red-700">Renew soon: {alert.reason}. The operator mail goes out daily from 7 days before.</p>}
        <p className="mt-3 text-xs text-stone-500">Checked daily by the cron; OPS_NOTIFY_EMAIL gets a mail from 7 days before the token or its data access ends.</p>
      </Card>

      <Card title="Live test search (NL + BE, all ad types, active ads)">
        <p className="mb-3 text-sm text-stone-600">Runs the scan's own search and scoring, up to 5 pages of 100 per search term. Nothing is saved.</p>
        <div className="flex flex-wrap gap-2 text-sm">
          {choices.map((c) => (
            <Link key={c.key} href={`/ops/meta?brand=${encodeURIComponent(c.key)}`} className={`rounded border px-2 py-1 ${c.key === pick ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 hover:bg-stone-50"}`}>
              {c.profile.name}{c.research ? " (research)" : ""}
            </Link>
          ))}
        </div>
        {chosen && !info?.valid && <p className="mt-3 text-sm text-red-700">No valid token: test not run.</p>}
        {run && chosen && <Results run={run} brand={chosen.profile} />}
      </Card>
    </>
  );
}

function Results({ run, brand }: { run: { hits: MetaAdHit[]; pages: MetaPageStat[]; error?: string; ms: number }; brand: BrandProfile }) {
  const scored = run.hits.map((h) => ({ h, a: assessMetaAd(candidate(h, brand), brand) })).sort((x, y) => y.a.score - x.a.score);
  const byCat: Record<string, number> = {};
  for (const { a } of scored) byCat[a.category] = (byCat[a.category] ?? 0) + 1;
  return (
    <div className="mt-4 space-y-3 text-sm">
      {run.error && <p className="font-medium text-red-700">Error: {run.error}</p>}
      <p>
        {run.hits.length} ads in {(run.ms / 1000).toFixed(1)} s ·{" "}
        {run.pages.map((p) => `"${p.term}" p${p.page}: ${p.ads}${p.hasNext ? " (more)" : ""}`).join(" · ") || "no pages fetched"}
      </p>
      <p className="text-stone-600">{Object.entries(byCat).map(([k, v]) => `${k.replaceAll("_", " ")}: ${v}`).join(" · ")}</p>
      <table>
        <thead><tr><th>Score</th><th>Category</th><th>Advertiser</th><th>Links to</th><th>Ad</th><th>Why</th></tr></thead>
        <tbody>
          {scored.slice(0, 100).map(({ h, a }) => (
            <tr key={`${h.query}|${h.adId}`}>
              <td className="tabular-nums">{a.score}</td>
              <td>{a.category.replaceAll("_", " ")}</td>
              <td>{h.advertiser || "unknown"}</td>
              <td>{h.linkDomains.join(", ") || "none"}</td>
              <td><a className="link" href={h.url} target="_blank" rel="noopener noreferrer">{h.adId}</a> <span className="text-stone-500">{h.title.slice(0, 80)}</span></td>
              <td className="text-xs text-stone-500">{a.signals.slice(1).join("; ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function candidate(h: MetaAdHit, brand: BrandProfile) {
  return {
    id: h.adId, brandId: brand.id, url: h.url, normalizedUrl: h.url, host: "www.facebook.com", registrableDomain: "facebook.com", firstSeen: "", lastSeen: "",
    title: h.title, description: h.text, seller: h.advertiser, retrieval: "discovered" as const,
    provenance: [{ source: "meta_ad_library" as const, query: h.query, at: "", detail: h.linkDomains.length ? `links to: ${h.linkDomains.join(", ")}` : undefined }],
  };
}

