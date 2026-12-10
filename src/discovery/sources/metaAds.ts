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

const graphBase = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION ?? "v27.0"}`;

/** Removes access tokens from text: Graph pagination URLs (paging.next) and ad_snapshot_url embed the token. */
export function redactToken(text: string, token = process.env.META_AD_LIBRARY_TOKEN): string {
  let out = text.replace(/access_token=[^&\s"'<>]+/gi, "access_token=[redacted]");
  if (token && token.length >= 8) out = out.split(token).join("[redacted]");
  return out;
}

type GraphError = { message?: string; code?: number; error_subcode?: number };
const graphError = (status: number, e?: GraphError) =>
  redactToken(`HTTP ${status}${e ? `: ${e.code ?? ""}${e.error_subcode ? `/${e.error_subcode}` : ""} ${(e.message ?? "").slice(0, 200)}` : ""}`.trim());

/** GET a Graph URL; network errors and API errors come back as MetaAdsError without the token. */
/** Graph API's "Please reduce the amount of data you're asking for" error (HTTP 500, code 1). */
export const tooMuchData = (status: number, e?: GraphError) => status === 500 && (e?.code === 1 || /reduce the amount of data/i.test(e?.message ?? ""));

/** The same Graph URL with another page size (paging.next carries limit and cursor). */
export function withLimit(url: string, limit: number): string {
  const u = new URL(url);
  u.searchParams.set("limit", String(limit));
  return u.toString();
}

async function graphGet<T>(url: string, timeoutMs: number): Promise<{ status: number; json: (T & { error?: GraphError }) | null }> {
  try {
    return await getJson<T & { error?: GraphError }>(url, { timeoutMs });
  } catch (e) {
    throw new MetaAdsError(redactToken(`request failed: ${(e as Error).message}`.slice(0, 300)));
  }
}

export interface MetaTokenInfo {
  valid: boolean;
  type?: string;
  app?: string;
  scopes: string[];
  /** ISO time; null = does not expire (or unknown when not valid). */
  expiresAt: string | null;
  /** After this the token can no longer read data, even if it has not expired. */
  dataAccessExpiresAt: string | null;
  error?: string;
}

/** What Meta says about the configured token (debug_token). Never returns the token itself. Null when unset. */
export async function metaTokenInfo(): Promise<MetaTokenInfo | null> {
  const token = process.env.META_AD_LIBRARY_TOKEN;
  if (!token) return null;
  const bad = (error: string): MetaTokenInfo => ({ valid: false, scopes: [], expiresAt: null, dataAccessExpiresAt: null, error });
  type Debug = { data?: { is_valid?: boolean; type?: string; application?: string; scopes?: string[]; expires_at?: number; data_access_expires_at?: number; error?: GraphError } };
  try {
    const { status, json } = await graphGet<Debug>(`${graphBase()}/debug_token?${new URLSearchParams({ input_token: token, access_token: token })}`, 15000);
    const d = json?.data;
    if (status !== 200 || !d) return bad(graphError(status, json?.error));
    const at = (n?: number) => (n ? new Date(n * 1000).toISOString() : null);
    return {
      valid: d.is_valid === true,
      type: d.type,
      app: d.application,
      scopes: d.scopes ?? [],
      expiresAt: at(d.expires_at),
      dataAccessExpiresAt: at(d.data_access_expires_at),
      error: d.error ? graphError(status, d.error) : undefined,
    };
  } catch (e) {
    return bad((e as Error).message);
  }
}

/** A reason to warn the operator: the token is invalid, or it (or its data access) ends within `warnDays`. */
export function metaTokenAlert(info: MetaTokenInfo, now = new Date(), warnDays = 7): { daysLeft: number; endsAt?: string; reason: string } | null {
  if (!info.valid) return { daysLeft: 0, reason: `the token is not valid${info.error ? ` (${info.error})` : ""}` };
  const ends = [info.expiresAt, info.dataAccessExpiresAt].filter((s): s is string => Boolean(s)).sort();
  const endsAt = ends[0];
  if (!endsAt) return null;
  const daysLeft = Math.floor((Date.parse(endsAt) - now.getTime()) / 86_400_000);
  if (daysLeft > warnDays) return null;
  const what = endsAt === info.expiresAt ? "the token expires" : "the token's data access ends";
  return { daysLeft, endsAt, reason: daysLeft < 0 ? `${what.replace("expires", "expired").replace("ends", "ended")} on ${endsAt.slice(0, 10)}` : `${what} on ${endsAt.slice(0, 10)}` };
}

/** One fetched result page, for diagnostics. */
export interface MetaPageStat {
  term: string;
  page: number;
  ads: number;
  hasNext: boolean;
}

/** EU member states: for ads reaching them the Ad Library returns every ad type (DSA), so this is the widest free reach. */
export const META_EU_COUNTRIES = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"];

/**
 * Countries searched for ads. Default all EU countries plus the brand's own: fake shops for EU brands advertise in
 * every market (air up fakes target AT, PT, PL, FI…), and the Ad Library is free. META_AD_COUNTRIES=brand limits it
 * to the brand's countries.
 */
export function metaAdCountries(brand: Pick<BrandProfile, "countries">): string[] {
  const own = (brand.countries.length ? brand.countries : ["NL", "BE"]).map((c) => c.toUpperCase());
  return process.env.META_AD_COUNTRIES === "brand" ? own : [...new Set([...own, ...META_EU_COUNTRIES])];
}

/** Active ads reaching the brand's countries (default all EU) that mention the brand name (exact phrase). At most `maxPages` pages of 100 (default 8: a brand's own ads can fill the first pages). */
export async function searchMetaAds(
  brand: BrandProfile,
  budget: Budget,
  opts: { maxPages?: number; onPage?: (p: MetaPageStat) => void } = {},
): Promise<MetaAdHit[]> {
  const token = process.env.META_AD_LIBRARY_TOKEN;
  if (!token) return [];
  const countries = metaAdCountries(brand);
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
    let next: string | undefined = `${graphBase()}/ads_archive?${params}`;
    for (let page = 0; next && page < (opts.maxPages ?? Number(process.env.META_AD_MAX_PAGES ?? 8)); page++) {
      budget.spend("meta-ad-library", "free");
      // paging.next embeds the token: it is only requested, never stored, logged or returned.
      type Page = { data?: MetaAd[]; paging?: { next?: string } };
      let res: Awaited<ReturnType<typeof graphGet<Page>>> = await graphGet<Page>(next, 30000).catch((e) => {
        budget.error("meta-ad-library");
        throw e;
      });
      // Graph answers 500 "Please reduce the amount of data you're asking for" (code 1) when a page of 100 ads with
      // their texts is too large; the same page with a smaller limit works. Halve the limit, at most twice.
      for (let size = 50; tooMuchData(res.status, res.json?.error) && size >= 25; size /= 2) {
        budget.error("meta-ad-library");
        budget.spend("meta-ad-library", "free");
        const smaller = withLimit(next, size);
        res = await graphGet<Page>(smaller, 30000).catch((e) => {
          budget.error("meta-ad-library");
          throw e;
        });
      }
      const { status, json } = res;
      if (status !== 200 || !json?.data) {
        budget.error("meta-ad-library");
        throw new MetaAdsError(graphError(status, json?.error));
      }
      for (const ad of json.data) if (ad.id) hits.push(adToHit(ad, term));
      next = json.paging?.next;
      opts.onPage?.({ term, page: page + 1, ads: json.data.length, hasNext: Boolean(next) });
    }
  }
  return hits;
}
