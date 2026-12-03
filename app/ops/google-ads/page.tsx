import Link from "next/link";
import { Card } from "@/components/ui";
import { Budget } from "@/discovery/budget";
import { findGoogleAdvertisers } from "@/discovery/pipeline";
import { assessGoogleAdvertiser } from "@/discovery/score";
import { adsTransparencyAdvertiserUrl, dataForSeoBalance, dataForSeoConfigured, type GoogleAdCreative, googleAds } from "@/discovery/sources/search";
import { requireStaff } from "@/lib/auth";
import { testBrandChoices } from "@/ops/testBrands";

export const metadata = { title: "Google Ads" };
export const dynamic = "force-dynamic";
// Normal-priority DataForSEO tasks can take a few minutes each.
export const maxDuration = 800;

const usd = (n: number) => `$${n.toFixed(4)}`;

/**
 * Staff-only live test of the Google Ads Transparency checks (DataForSEO): advertisers named like a brand and their ads,
 * or the ads behind one domain. About $0.0006 per task; the balance is read before and after. Nothing is saved.
 */
export default async function GoogleAdsCheck({ searchParams }: { searchParams: Promise<{ brand?: string; domain?: string }> }) {
  const { db } = await requireStaff();
  const { brand: pick, domain } = await searchParams;
  const choices = await testBrandChoices(db);
  const chosen = choices.find((c) => c.key === pick);
  const target = domain?.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0] || undefined;
  const configured = dataForSeoConfigured();

  let result: { error?: string; ms: number; cost?: number; body?: React.ReactNode } | undefined;
  if (configured && (chosen || target)) {
    const before = await dataForSeoBalance();
    const t = Date.now();
    let body: React.ReactNode;
    let error: string | undefined;
    try {
      if (chosen) {
        const r = await findGoogleAdvertisers(chosen.profile, new Budget());
        body = (
          <>
            <p>
              {r.found} advertisers returned for "{chosen.profile.name}"; {r.named.length} contain the brand name; {r.creatives.length} of their ads fetched.
            </p>
            <table>
              <thead><tr><th>Score</th><th>Category</th><th>Advertiser</th><th>Ads</th><th>Why</th></tr></thead>
              <tbody>
                {r.named.map((a) => {
                  const creatives = r.creatives.filter((x) => x.advertiserId === a.advertiserId);
                  const as = assessGoogleAdvertiser(
                    {
                      id: a.advertiserId, brandId: "", url: "", normalizedUrl: "", host: "adstransparency.google.com", registrableDomain: "google.com", firstSeen: "", lastSeen: "",
                      retrieval: "discovered", provenance: [], seller: a.name,
                      googleAds: { advertisers: [{ id: a.advertiserId, name: a.name, verified: a.verified, approxAds: a.approxAds }], creatives, checkedAt: "" },
                    },
                    chosen.profile,
                  );
                  return (
                    <tr key={a.advertiserId}>
                      <td className="tabular-nums">{as.score}</td>
                      <td>{as.category.replaceAll("_", " ")}</td>
                      <td><a className="link" href={adsTransparencyAdvertiserUrl(a.advertiserId)} target="_blank" rel="noopener noreferrer">{a.name}</a> <span className="text-stone-500">{a.location ?? ""}</span></td>
                      <td><Ads list={creatives} /></td>
                      <td className="text-xs text-stone-500">{as.signals.join("; ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        );
      } else if (target) {
        const ads = await googleAds({ domain: target }, new Budget());
        const advertisers = [...new Set(ads.map((a) => `${a.advertiser}${a.verified ? " (verified)" : ""}`))];
        body = (
          <>
            <p>{ads.length} ads found for {target}{ads.length >= 40 ? " (first 40)" : ""}; advertisers: {advertisers.join(", ") || "none"}.</p>
            <Ads list={ads} />
          </>
        );
      }
    } catch (e) {
      error = (e as Error).message;
    }
    const after = await dataForSeoBalance();
    result = { error, ms: Date.now() - t, cost: before !== undefined && after !== undefined ? before - after : undefined, body };
  }

  return (
    <>
      <h1>Google Ads Transparency</h1>
      <Card title="Live test (DataForSEO, normal priority)">
        {!configured ? (
          <p className="text-stone-600">No DATAFORSEO_LOGIN/PASSWORD configured.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-stone-600">
              Brand: advertisers named like the brand plus their ads (2 tasks). Domain: ads run for that domain (1 task). About $0.0006 per task; nothing is saved. Tasks can take a few minutes.
            </p>
            <div className="flex flex-wrap gap-2 text-sm">
              {choices.map((c) => (
                <Link key={c.key} href={`/ops/google-ads?brand=${encodeURIComponent(c.key)}`} className={`rounded border px-2 py-1 ${c.key === pick ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 hover:bg-stone-50"}`}>
                  {c.profile.name}{c.research ? " (research)" : ""}
                </Link>
              ))}
            </div>
            <form className="mt-3 flex gap-2 text-sm" action="/ops/google-ads">
              <input name="domain" defaultValue={target ?? ""} placeholder="suspicious-shop.example" className="rounded border border-stone-300 px-2 py-1" />
              <button type="submit" className="rounded border border-stone-300 px-2 py-1 hover:bg-stone-50">Check domain</button>
            </form>
          </>
        )}
        {result && (
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-stone-600">{(result.ms / 1000).toFixed(0)} s · actual cost {result.cost !== undefined ? usd(result.cost) : "unknown (balance not readable)"}</p>
            {result.error && <p className="font-medium text-red-700">Error: {result.error}</p>}
            {result.body}
          </div>
        )}
      </Card>
    </>
  );
}

function Ads({ list }: { list: GoogleAdCreative[] }) {
  if (!list.length) return <span className="text-stone-500">none</span>;
  return (
    <ul className="space-y-0.5">
      {list.slice(0, 10).map((x) => (
        <li key={x.creativeId}>
          {x.url ? <a className="link" href={x.url} target="_blank" rel="noopener noreferrer">{x.format ?? "ad"}</a> : (x.format ?? "ad")} · shown {x.firstShown?.slice(0, 10) ?? "?"} to {x.lastShown?.slice(0, 10) ?? "?"}
        </li>
      ))}
      {list.length > 10 && <li className="text-stone-500">and {list.length - 10} more</li>}
    </ul>
  );
}
