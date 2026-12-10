import type { Budget } from "../budget";
import { getJson, sleep } from "../net";
import type { BrandProfile, SourceId } from "../types";

/**
 * Search-engine / marketplace discovery via paid SERP APIs.
 * STATUS: implemented against official docs, NOT yet tested with live credentials (none available).
 *   DataForSEO docs: https://docs.dataforseo.com/v3/serp/google/organic/live/advanced/
 *   SerpApi docs:    https://serpapi.com/search-api
 */

export interface SearchHit {
  source: SourceId;
  query: string;
  url: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  seller?: string;
  price?: number;
  currency?: string;
  externalId?: string;
}

export interface SearchQuery {
  source: SourceId;
  q: string;
  country: string; // ISO2
  language: string; // ISO 639-1
}

/**
 * Marketplaces searched with a Google site: query each scan (cheap: one organic SERP per platform).
 * Platform pages themselves are never fetched; listings are assessed from search data only.
 */
export const SITE_SEARCH_PLATFORMS = [
  "aliexpress.com", "alibaba.com", "temu.com", "dhgate.com", "ebay.com", "marktplaats.nl", "2dehands.be", "vinted.nl", "etsy.com", "wish.com", "shein.com",
];

/**
 * Social platforms searched with a Google site: query plus sale/discount words (public, indexed pages only:
 * no logins, the platforms are never fetched). Finds look-alike accounts and posts offering the brand cheaply.
 */
export const SOCIAL_SEARCH_PLATFORMS = ["instagram.com", "facebook.com", "tiktok.com"];
const SOCIAL_SALE_WORDS = "(sale OR korting OR outlet OR uitverkoop OR goedkoop OR aanbieding)";

/**
 * Official product photos searched with Google image search per scan (cheap: one SERP each, ~$0.0006). At most 30% of
 * a scan's search queries (at least 3), so a small paid-request limit still leaves room for text searches.
 */
export const MAX_IMAGE_QUERIES = 12;
export const imageQueryCap = (maxQueries: number) => Math.min(MAX_IMAGE_QUERIES, Math.max(3, Math.floor(maxQueries * 0.3)));

/**
 * Words people and fake shops use around a brand name, per search language: outlet/sale, "official store" and
 * country-store wording, and scam reports. Fake shops present themselves as the brand's (national) store; scam
 * reports name them. Precise phrases, not product-category searches, so results are about the brand.
 */
const LANG_WORDS: Record<string, { sale: string; store: string; scam: string; country: string }> = {
  nl: { sale: "(sale OR korting OR uitverkoop)", store: "(\"officiële webshop\" OR \"official store\" OR \"online shop\")", scam: "(nepwebshop OR \"nep webshop\" OR oplichting OR fraude)", country: "(nederland OR belgië OR belgie)" },
  de: { sale: "(sale OR rabatt OR angebot)", store: "(\"offizieller shop\" OR \"official store\" OR onlineshop)", scam: "(fakeshop OR \"fake shop\" OR betrug OR warnung)", country: "(deutschland OR österreich OR schweiz)" },
  fr: { sale: "(soldes OR promo OR destockage)", store: "(\"boutique officielle\" OR \"official store\")", scam: "(arnaque OR \"faux site\" OR escroquerie)", country: "(france OR belgique OR suisse)" },
  en: { sale: "(sale OR clearance OR \"% off\")", store: "(\"official store\" OR \"official shop\")", scam: "(scam OR \"fake shop\" OR \"fake website\")", country: "(netherlands OR belgium OR europe)" },
};
const COUNTRY_LANG: Record<string, string> = { NL: "nl", BE: "nl", DE: "de", AT: "de", CH: "de", FR: "fr", GB: "en", IE: "en" };

/**
 * Deterministic query plan. Order matters: highest-yield queries first, so budget cuts drop the tail. Covers the
 * brand's countries plus English (international shop networks), and German/French when those countries are set.
 */
export function planQueries(brand: BrandProfile, maxQueries: number, sitePhotos: string[] = []): SearchQuery[] {
  const out: SearchQuery[] = [];
  const name = brand.name;
  const q = `"${name}"`;
  const exclude = [...brand.officialDomains, ...brand.officialLinked].map((d) => `-site:${d}`).join(" ");
  const organic = (text: string, country: string, language: string) => out.push({ source: "dataforseo_google_organic", q: text.replace(/\s+/g, " ").trim(), country, language });
  const markets = brand.countries.length ? brand.countries : ["NL"];
  const langs = [...new Set(markets.map((cc) => COUNTRY_LANG[cc] ?? "nl"))];
  // 1. Per market: outlet/sale and "official store" wording in its language.
  for (const cc of markets) {
    const w = LANG_WORDS[COUNTRY_LANG[cc] ?? "nl"] ?? (LANG_WORDS.nl as (typeof LANG_WORDS)["nl"]);
    organic(`${q} outlet ${exclude}`, cc, COUNTRY_LANG[cc] ?? "nl");
    organic(`${q} ${w.sale} ${exclude}`, cc, COUNTRY_LANG[cc] ?? "nl");
  }
  // 2. Shopping offers (one market per language) and Amazon.
  for (const lang of langs) {
    const cc = markets.find((c) => (COUNTRY_LANG[c] ?? "nl") === lang) ?? "NL";
    out.push({ source: "dataforseo_google_shopping", q: name, country: cc, language: lang });
  }
  out.push({ source: "dataforseo_amazon", q: name, country: "NL", language: "nl" });
  // 3. Store impersonation and scam reports, per language, plus English (international fake-shop networks).
  for (const lang of [...langs, "en"].filter((l, i, a) => a.indexOf(l) === i)) {
    const w = LANG_WORDS[lang] as (typeof LANG_WORDS)["nl"];
    const cc = markets.find((c) => (COUNTRY_LANG[c] ?? "nl") === lang) ?? markets[0] ?? "NL";
    organic(`${q} ${w.store} ${w.country} ${exclude}`, cc, lang);
    organic(`${q} ${w.scam}`, cc, lang);
  }
  out.push({ source: "dataforseo_google_organic", q: `site:bol.com ${q}`, country: "NL", language: "nl" });
  // Stolen product photos: pages that show one of the brand's official photos.
  // Photos entered on the brand page first, then photos read from the official site.
  const images = [...new Set([...brand.products.map((p) => p.image).filter((u): u is string => Boolean(u)), ...sitePhotos])].slice(0, imageQueryCap(maxQueries));
  for (const img of images) out.push({ source: "dataforseo_search_by_image", q: img, country: "NL", language: "nl" });
  for (const d of SOCIAL_SEARCH_PLATFORMS) out.push({ source: "dataforseo_google_organic", q: `site:${d} ${q} ${SOCIAL_SALE_WORDS}`, country: "NL", language: "nl" });
  // One query per marketplace: grouping them with OR'ed site: operators was tried on the benchmark (2026-12-07) and
  // returned far fewer listings per platform (DHgate listings in the air up queue fell from 7 to 0).
  for (const d of SITE_SEARCH_PLATFORMS) out.push({ source: "dataforseo_google_organic", q: `site:${d} ${q}`, country: "NL", language: "nl" });
  for (const kw of brand.keywords) organic(`${kw} ${exclude}`, "NL", "nl");
  // Distinctive product names with and without the brand: shops that copy the catalogue but not the brand name.
  for (const p of brand.products.slice(0, 10)) {
    organic(`${q} "${p.name}" ${exclude}`, "NL", "nl");
    if (p.name.trim().split(/\s+/).length >= 2) organic(`"${p.name}" ${exclude}`, "NL", "nl");
    if (p.gtin) organic(`"${p.gtin}"`, "NL", "nl");
  }
  return out.slice(0, maxQueries);
}

const LOCATION: Record<string, number> = { NL: 2528, BE: 2056, DE: 2276, FR: 2250, GB: 2826 }; // DataForSEO location codes
const AMAZON_DOMAIN: Record<string, string> = { NL: "amazon.nl", BE: "amazon.com.be", DE: "amazon.de", FR: "amazon.fr" };

/** USD per billing unit (Standard queue / Live), from dataforseo.com/pricing, checked 2026-11-30. */
export const DFS_PRICE = { organicStd: 0.0006, shoppingPrio: 0.002, amazonPrio: 0.003, byImageStd: 0.0006, adsStd: 0.0006 };
/** Image matches kept per photo from DataForSEO search_by_image (env DFS_IMAGE_HITS_PER_PHOTO). */
const DFS_IMAGE_HITS_PER_PHOTO = Math.max(0, Number(process.env.DFS_IMAGE_HITS_PER_PHOTO ?? 40) || 0);
/**
 * DataForSEO bills a Google query with a site: operator at 5x the normal price (observed 2026-12-02: $0.003 for
 * `site:aliexpress.com "Dopper"`, $0.0006 for `"Pink Gellac" sale korting -site:pinkgellac.com`).
 */
export const organicPrice = (keyword: string) => (/(^|\s)site:/i.test(keyword) ? DFS_PRICE.organicStd * 5 : DFS_PRICE.organicStd);

function dfsAuth(): string | null {
  const login = process.env.DATAFORSEO_LOGIN;
  const pass = process.env.DATAFORSEO_PASSWORD;
  return login && pass ? `Basic ${Buffer.from(`${login}:${pass}`).toString("base64")}` : null;
}

export const dataForSeoConfigured = () => dfsAuth() !== null;

interface DfsResponse {
  status_code: number;
  cost?: number;
  tasks?: { id: string; status_code: number; status_message: string; cost?: number; result?: { items?: Record<string, unknown>[] }[] }[];
}

/**
 * DataForSEO answers 502 Bad Gateway (an HTML page) in bursts: on 2026-12-08 13 of 38 calls of one scan failed that
 * way. Retry gateway errors twice. A repeated task_post can, at worst, create one extra task ($0.0006).
 */
async function dfsFetch(path: string, init: Parameters<typeof getJson>[1]): Promise<DfsResponse | null> {
  for (let attempt = 0; ; attempt++) {
    const { status, json } = await getJson<DfsResponse>(`https://api.dataforseo.com/v3/${path}`, init);
    if (json || !(status >= 500) || attempt >= 2) return json;
    await sleep(attempt === 0 ? 5000 : 15000);
  }
}

async function dfsPost(path: string, payload: unknown[]): Promise<DfsResponse> {
  const auth = dfsAuth();
  if (!auth) throw new Error("DataForSEO credentials missing");
  const json = await dfsFetch(path, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(payload), timeoutMs: 60000 });
  if (!json) throw new Error(`DataForSEO ${path}: invalid response`);
  return json;
}

async function dfsGet(path: string): Promise<DfsResponse> {
  const auth = dfsAuth();
  if (!auth) throw new Error("DataForSEO credentials missing");
  const json = await dfsFetch(path, { headers: { authorization: auth }, timeoutMs: 60000 });
  if (!json) throw new Error(`DataForSEO ${path}: invalid response`);
  return json;
}

/**
 * task_get answers that can be temporary after task_post. "Task Not Found" (40400) can last minutes on a busy day:
 * on 2026-12-02, 19 tasks given up after three such answers turned out to be finished (and paid) later.
 */
const TRANSIENT_GET = new Set([40400, 40201]);
/** Task errors that DataForSEO does not charge for and that a new task usually gets past (40101 "Internal SE Server Error"). */
const REPOSTABLE = (code: number) => code >= 50000 || code === 40101;

/** A paid task that was not ready in time. Its id is kept so a later scan can collect it without paying again. */
export class SearchDeferred extends Error {
  constructor(readonly taskId: string) {
    super(`task ${taskId} not ready in time (deferred)`);
  }
}

/** A deferred search task carried over to the next scan. */
export interface PendingSearch {
  query: SearchQuery;
  taskId: string;
  postedAt: string;
}

export interface SearchRunOptions {
  /** Collect this already-paid task instead of posting a new one. */
  taskId?: string;
  /** How long to poll before giving up with SearchDeferred. */
  maxWaitMs?: number;
}

/**
 * Post a queued task (or reuse an existing one) and poll until ready, bounded by maxWaitMs.
 * priority 1 (normal, cheapest): DataForSEO resolves Google's google.com/goto redirect URLs for us,
 * but tasks can take several minutes. priority 2: ~1 min, 2x price, goto URLs NOT resolved.
 */
async function dfsTask(
  base: string,
  payload: Record<string, unknown>,
  priority: 1 | 2,
  opts: SearchRunOptions,
  chargeRepost: () => void,
): Promise<Record<string, unknown>[]> {
  const post = async () => {
    const posted = await dfsPost(`${base}/task_post`, [{ priority, ...payload }]);
    const newId = posted.tasks?.[0]?.id;
    if (!newId) throw new Error(`task_post failed: ${posted.tasks?.[0]?.status_message ?? `${posted.status_code} ${(posted as { status_message?: string }).status_message ?? "no task returned"}`}`);
    return newId;
  };
  let id = opts.taskId ?? (await post());
  let reposted = false;
  const maxWaitMs = opts.maxWaitMs ?? 600000;
  const pollMs = priority === 1 ? 20000 : 10000;
  const start = Date.now();
  // An existing task is checked once right away; a new one needs time before its first poll.
  let first = Boolean(opts.taskId);
  while (first || Date.now() - start + pollMs <= maxWaitMs) {
    if (!first) await sleep(pollMs);
    first = false;
    const got = await dfsGet(`${base}/task_get/advanced/${id}`);
    const t = got.tasks?.[0];
    if (t?.status_code === 20000) return t.result?.[0]?.items ?? [];
    // 40102 "No Search Results": the query simply found nothing; that is a result, not an error.
    if (t?.status_code === 40102) return [];
    // An error on DataForSEO's side (e.g. "Internal SE Server Error"): post the task once more (paid again).
    if (t && REPOSTABLE(t.status_code) && !reposted) {
      reposted = true;
      chargeRepost();
      id = await post();
      continue;
    }
    // Keep polling until the deadline; a task still unknown then is deferred, so a later scan collects it without paying again.
    if (t && TRANSIENT_GET.has(t.status_code)) continue;
    if (t && t.status_code >= 40000 && t.status_code !== 40601 && t.status_code !== 40602) throw new Error(t.status_message); // 40601 handed, 40602 in queue
  }
  throw new SearchDeferred(id);
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const num = (v: unknown) => (typeof v === "number" ? v : undefined);

/** Run one query. With opts.taskId the task was paid for earlier, so the budget is not charged again. */
export async function runSearch(q: SearchQuery, budget: Budget, opts: SearchRunOptions = {}): Promise<SearchHit[]> {
  const loc = LOCATION[q.country] ?? 2528;
  const spend = (usd: number) => {
    if (!opts.taskId) budget.spend("dataforseo", "paid", usd);
  };
  const repost = (usd: number) => () => budget.spend("dataforseo", "paid", usd);
  if (q.source === "dataforseo_google_organic") {
    spend(organicPrice(q.q));
    const items = await dfsTask("serp/google/organic", { keyword: q.q, location_code: loc, language_code: q.language, depth: 10 }, 1, opts, repost(organicPrice(q.q)));
    return items
      .filter((i) => (i.type === "organic" || i.type === "shopping") && !String(i.url ?? "").includes("google.com/goto"))
      .map((i) => ({ source: q.source, query: q.q, url: str(i.url) ?? "", title: str(i.title), description: str(i.description) }))
      .filter((h) => h.url);
  }
  if (q.source === "dataforseo_google_shopping") {
    spend(DFS_PRICE.shoppingPrio);
    const items = await dfsTask("merchant/google/products", { keyword: q.q, location_code: loc, language_code: q.language }, 2, opts, repost(DFS_PRICE.shoppingPrio));
    return items.map((i) => ({
      source: q.source,
      query: q.q,
      url: str(i.url) ?? str(i.shopping_url) ?? "",
      title: str(i.title),
      seller: str(i.seller),
      price: num(i.price),
      currency: str(i.currency),
      externalId: str(i.product_id),
      imageUrl: Array.isArray(i.product_images) ? str(i.product_images[0]) : undefined,
    })).filter((h) => h.url);
  }
  if (q.source === "dataforseo_amazon") {
    spend(DFS_PRICE.amazonPrio);
    const items = await dfsTask("merchant/amazon/products", {
      keyword: q.q,
      location_code: loc,
      language_code: q.language === "nl" ? "nl_NL" : q.language,
      se_domain: AMAZON_DOMAIN[q.country] ?? "amazon.nl",
    }, 2, opts, repost(DFS_PRICE.amazonPrio));
    return items.map((i) => ({
      source: q.source,
      query: q.q,
      url: str(i.url) ?? "",
      title: str(i.title),
      price: num((i.price_from as unknown) ?? i.price),
      currency: str(i.currency),
      externalId: str(i.data_asin),
      imageUrl: str(i.image_url),
    })).filter((h) => h.url);
  }
  if (q.source === "dataforseo_search_by_image") {
    spend(DFS_PRICE.byImageStd);
    const items = await dfsTask("serp/google/search_by_image", { image_url: q.q, location_code: loc, language_code: q.language }, 1, opts, repost(DFS_PRICE.byImageStd));
    // Pages that show the image (organic results) and the "images" block (~60 image matches per photo, each with a
    // thumbnail that photo verification can compare). Google's own links (related searches, lens) are not hits.
    // Until 2026-12-08 the images block was dropped: in the visual benchmark it held 55 of the 61 new lookalike sites.
    const google = (u: unknown) => /^https?:\/\/([a-z]+\.)?google\./i.test(String(u ?? ""));
    const organic = items
      .filter((i) => i.type !== "related_searches" && i.type !== "images" && !google(i.url))
      .map((i) => ({ source: q.source, query: q.q, url: str(i.url) ?? "", title: str(i.title), description: str(i.description) }));
    const images = items
      .filter((i) => i.type === "images")
      .flatMap((i) => (Array.isArray(i.items) ? (i.items as Record<string, unknown>[]) : []))
      .filter((e) => !google(e.url))
      .slice(0, DFS_IMAGE_HITS_PER_PHOTO)
      .map((e) => ({ source: q.source, query: q.q, url: str(e.url) ?? "", title: str(e.alt), imageUrl: str(e.image_url) }));
    const seen = new Set<string>();
    return [...organic, ...images].filter((h) => h.url && !seen.has(h.url) && seen.add(h.url));
  }
  if (q.source === "serpapi_google") {
    const key = process.env.SERPAPI_KEY;
    if (!key) throw new Error("SERPAPI_KEY missing");
    budget.spend("serpapi", "paid", 0.015);
    const params = new URLSearchParams({ engine: "google", q: q.q, gl: q.country.toLowerCase(), hl: q.language, num: "10", api_key: key });
    const { json } = await getJson<{ organic_results?: { link: string; title?: string; snippet?: string }[] }>(
      `https://serpapi.com/search.json?${params}`,
    );
    return (json?.organic_results ?? []).map((o) => ({ source: q.source, query: q.q, url: o.link, title: o.title, description: o.snippet }));
  }
  throw new Error(`unsupported source ${q.source}`);
}

/** A Google Ads advertiser account (Ads Transparency Center), as DataForSEO reports it. */
export interface GoogleAdvertiser {
  advertiserId: string;
  name: string;
  location?: string;
  verified?: boolean;
  approxAds?: number;
}

/** One ad in the Google Ads Transparency Center. Observed facts only. */
export interface GoogleAdCreative {
  advertiserId: string;
  advertiser: string;
  creativeId: string;
  /** Public Ads Transparency Center page of this ad. */
  url?: string;
  verified?: boolean;
  format?: string;
  previewImage?: string;
  firstShown?: string;
  lastShown?: string;
}

export const adsTransparencyAdvertiserUrl = (id: string) => `https://adstransparency.google.com/advertiser/${encodeURIComponent(id)}`;

/**
 * Google Ads advertisers whose name matches the keyword (not ads that mention it). Normal-priority task, the cheapest.
 * Docs: https://docs.dataforseo.com/v3/serp/google/ads_advertisers/task_post/
 */
export async function googleAdvertisers(keyword: string, budget: Budget, opts: SearchRunOptions = {}): Promise<GoogleAdvertiser[]> {
  if (!opts.taskId) budget.spend("dataforseo", "paid", DFS_PRICE.adsStd);
  const items = await dfsTask("serp/google/ads_advertisers", { keyword }, 1, opts, () => budget.spend("dataforseo", "paid", DFS_PRICE.adsStd));
  const out: GoogleAdvertiser[] = [];
  const add = (a: Record<string, unknown>, name: unknown) => {
    const id = str(a.advertiser_id);
    if (id) out.push({ advertiserId: id, name: (str(name) ?? "").slice(0, 200), location: str(a.location), verified: typeof a.verified === "boolean" ? a.verified : undefined, approxAds: num(a.approx_ads_count) });
  };
  for (const i of items) {
    if (i.type === "ads_advertiser") add(i, i.title);
    if (i.type === "ads_multi_account_advertiser" && Array.isArray(i.advertisers)) for (const a of i.advertisers as Record<string, unknown>[]) add(a, i.title);
  }
  return out;
}

/**
 * Ads of up to 25 advertiser accounts, or of the advertiser behind a domain (first 40 results, one billed page).
 * Docs: https://docs.dataforseo.com/v3/serp/google/ads_search/task_post/
 */
export async function googleAds(target: { advertiserIds: string[] } | { domain: string }, budget: Budget, opts: SearchRunOptions = {}): Promise<GoogleAdCreative[]> {
  if (!opts.taskId) budget.spend("dataforseo", "paid", DFS_PRICE.adsStd);
  const payload = "domain" in target ? { target: target.domain, depth: 40 } : { advertiser_ids: target.advertiserIds.slice(0, 25), depth: 40 };
  const items = await dfsTask("serp/google/ads_search", payload, 1, opts, () => budget.spend("dataforseo", "paid", DFS_PRICE.adsStd));
  return items
    .filter((i) => i.type === "ads_search" && str(i.advertiser_id) && str(i.creative_id))
    .map((i) => ({
      advertiserId: str(i.advertiser_id) as string,
      advertiser: (str(i.title) ?? "").slice(0, 200),
      creativeId: str(i.creative_id) as string,
      url: str(i.url),
      verified: typeof i.verified === "boolean" ? i.verified : undefined,
      format: str(i.format),
      previewImage: str((i.preview_image as Record<string, unknown> | undefined)?.url),
      firstShown: str(i.first_shown),
      lastShown: str(i.last_shown),
    }));
}

/** Remaining DataForSEO balance in USD (free call), to measure what a test actually cost. */
export async function dataForSeoBalance(): Promise<number | undefined> {
  const got = await dfsGet("appendix/user_data").catch(() => null);
  const money = (got?.tasks?.[0]?.result?.[0] as { money?: { balance?: number } } | undefined)?.money;
  return num(money?.balance);
}

/** One Google Images result: the page it is on, Google's thumbnail and the full image (third-party URLs, untrusted). */
export interface ImageHit {
  url: string;
  title?: string;
  thumb?: string;
  image?: string;
  rank: number;
}

/**
 * Google Images via DataForSEO (normal priority). With a `site:` operator this reaches marketplaces without fetching
 * them (docs/benchmark/MARKET_BENCH.md). Billed like an organic query: $0.003 with site:, $0.0006 without.
 */
export async function googleImages(keyword: string, budget: Budget, opts: SearchRunOptions & { depth?: number } = {}): Promise<ImageHit[]> {
  const price = organicPrice(keyword);
  if (!opts.taskId) budget.spend("dataforseo", "paid", price);
  const items = await dfsTask(
    "serp/google/images",
    { keyword, location_code: 2528, language_code: "en", depth: opts.depth ?? 100 },
    1,
    opts,
    () => budget.spend("dataforseo", "paid", price),
  );
  return items
    .filter((i) => i.type === "images_search" && typeof i.url === "string")
    .map((i, n) => ({ url: str(i.url) as string, title: str(i.title) ?? str(i.alt), thumb: str(i.encoded_url), image: str(i.source_url), rank: n + 1 }));
}
