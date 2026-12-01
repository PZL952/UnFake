import type { Budget } from "../budget";
import { getJson } from "../net";
import { registrableDomain } from "../normalize";
import type { BrandProfile } from "../types";

/**
 * Meta Ad Library API (free; needs a token from a Meta developer app whose owner confirmed their identity).
 * For ads reaching EU countries the API returns all ad types (DSA transparency), not only political ads.
 * Env: META_AD_LIBRARY_TOKEN, optional META_GRAPH_VERSION.
 *
 * The token is never stored: ad_snapshot_url embeds it, so we keep the public Ad Library link instead.
 */
export const metaAdsConfigured = () => Boolean(process.env.META_AD_LIBRARY_TOKEN);

const FIELDS = [
  "id",
  "page_id",
  "page_name",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "ad_creative_bodies",
  "ad_creative_link_titles",
  "ad_creative_link_captions",
  "publisher_platforms",
].join(",");

export interface MetaAd {
  id: string;
  page_id?: string;
  page_name?: string;
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_creative_link_captions?: string[];
  publisher_platforms?: string[];
}

export interface MetaAdHit {
  adId: string;
  pageId?: string;
  /** Ad texts and link titles, each as shown (trimmed). */
  bodies: string[];
  linkTitles: string[];
  /** Public Ad Library page of this ad (no token). */
  url: string;
  advertiser: string;
  title: string;
  text: string;
  startedAt?: string;
  platforms: string[];
  /** Registrable domains shown as the ad's link caption (where the ad sends people). */
  linkDomains: string[];
  query: string;
}

/** A link caption such as "BABYGLUNDER.COM" or "shop.example.nl/sale" as a registrable domain. */
export function captionDomain(caption: string): string | null {
  const c = caption.trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/\s?#]/)[0] ?? "";
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(c)) return null;
  return registrableDomain(c);
}

export function adToHit(ad: MetaAd, query: string): MetaAdHit {
  const bodies = (ad.ad_creative_bodies ?? []).filter(Boolean);
  const titles = (ad.ad_creative_link_titles ?? []).filter(Boolean);
  const linkDomains = [...new Set((ad.ad_creative_link_captions ?? []).map(captionDomain).filter((d): d is string => Boolean(d)))];
  return {
    adId: ad.id,
    pageId: ad.page_id,
    bodies: bodies.slice(0, 5).map((b) => b.slice(0, 1000)),
    linkTitles: titles.slice(0, 5).map((t) => t.slice(0, 300)),
    url: `https://www.facebook.com/ads/library/?id=${encodeURIComponent(ad.id)}`,
    advertiser: (ad.page_name ?? "").slice(0, 200),
    title: (titles[0] ?? bodies[0] ?? "").slice(0, 300),
    text: [...titles, ...bodies].join(" \n").slice(0, 2000),
    startedAt: ad.ad_delivery_start_time,
    platforms: ad.publisher_platforms ?? [],
    linkDomains,
    query,
  };
}

export class MetaAdsError extends Error {}

/** Active ads reaching the brand's countries that mention the brand name (exact phrase). At most `maxPages` pages of 100. */
export async function searchMetaAds(brand: BrandProfile, budget: Budget, opts: { maxPages?: number } = {}): Promise<MetaAdHit[]> {
  const token = process.env.META_AD_LIBRARY_TOKEN;
  if (!token) return [];
  const version = process.env.META_GRAPH_VERSION ?? "v27.0";
  const countries = (brand.countries.length ? brand.countries : ["NL", "BE"]).map((c) => c.toUpperCase());
  const hits: MetaAdHit[] = [];
  for (const term of [...new Set([brand.name, ...brand.aliases])].slice(0, 3)) {
    const params = new URLSearchParams({
      search_terms: term,
      search_type: "KEYWORD_EXACT_PHRASE",
      ad_reached_countries: JSON.stringify(countries),
      ad_type: "ALL",
      ad_active_status: "ACTIVE",
      fields: FIELDS,
      limit: "100",
      access_token: token,
    });
    let next: string | undefined = `https://graph.facebook.com/${version}/ads_archive?${params}`;
    for (let page = 0; next && page < (opts.maxPages ?? 2); page++) {
      budget.spend("meta-ad-library", "free");
      const { status, json }: { status: number; json: { data?: MetaAd[]; paging?: { next?: string }; error?: { message?: string; code?: number } } | null } = await getJson(next, { timeoutMs: 30000 });
      if (status !== 200 || !json?.data) {
        budget.error("meta-ad-library");
        // The message never contains the token (it is only in the request URL, which we do not echo).
        throw new MetaAdsError(`HTTP ${status}${json?.error ? `: ${json.error.code ?? ""} ${(json.error.message ?? "").slice(0, 200)}` : ""}`.trim());
      }
      for (const ad of json.data) if (ad.id) hits.push(adToHit(ad, term));
      next = json.paging?.next;
    }
  }
  return hits;
}
