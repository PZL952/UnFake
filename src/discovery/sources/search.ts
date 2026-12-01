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

/** Deterministic query plan. Order matters: highest-yield queries first, so budget cuts drop the tail. */
export function planQueries(brand: BrandProfile, maxQueries: number): SearchQuery[] {
  const out: SearchQuery[] = [];
  const name = brand.name;
  const exclude = brand.officialDomains.map((d) => `-site:${d}`).join(" ");
  for (const cc of brand.countries) {
    const lang = cc === "BE" ? "nl" : cc === "DE" ? "de" : cc === "FR" ? "fr" : "nl";
    out.push({ source: "dataforseo_google_organic", q: `"${name}" outlet ${exclude}`, country: cc, language: lang });
    out.push({ source: "dataforseo_google_organic", q: `"${name}" sale korting ${exclude}`, country: cc, language: lang });
    out.push({ source: "dataforseo_google_shopping", q: name, country: cc, language: lang });
  }
  out.push({ source: "dataforseo_amazon", q: name, country: "NL", language: "nl" });
  out.push({ source: "dataforseo_google_organic", q: `site:bol.com "${name}"`, country: "NL", language: "nl" });
  for (const kw of brand.keywords) out.push({ source: "dataforseo_google_organic", q: `${kw} ${exclude}`, country: "NL", language: "nl" });
  for (const p of brand.products.slice(0, 10)) {
    out.push({ source: "dataforseo_google_organic", q: `"${name}" "${p.name}" ${exclude}`, country: "NL", language: "nl" });
    if (p.gtin) out.push({ source: "dataforseo_google_organic", q: `"${p.gtin}"`, country: "NL", language: "nl" });
  }
  return out.slice(0, maxQueries);
}

const LOCATION: Record<string, number> = { NL: 2528, BE: 2056, DE: 2276, FR: 2250, GB: 2826 }; // DataForSEO location codes
const AMAZON_DOMAIN: Record<string, string> = { NL: "amazon.nl", BE: "amazon.com.be", DE: "amazon.de", FR: "amazon.fr" };

/** USD per billing unit (Standard queue / Live), from dataforseo.com/pricing, checked 2026-11-30. */
export const DFS_PRICE = { organicStd: 0.0006, shoppingPrio: 0.002, amazonPrio: 0.003, byImageStd: 0.0006 };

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

async function dfsPost(path: string, payload: unknown[]): Promise<DfsResponse> {
  const auth = dfsAuth();
  if (!auth) throw new Error("DataForSEO credentials missing");
  const { json } = await getJson<DfsResponse>(`https://api.dataforseo.com/v3/${path}`, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json" },
    body: JSON.stringify(payload),
    timeoutMs: 60000,
  });
  if (!json) throw new Error(`DataForSEO ${path}: invalid response`);
  return json;
}

async function dfsGet(path: string): Promise<DfsResponse> {
  const auth = dfsAuth();
  if (!auth) throw new Error("DataForSEO credentials missing");
  const { json } = await getJson<DfsResponse>(`https://api.dataforseo.com/v3/${path}`, { headers: { authorization: auth }, timeoutMs: 60000 });
  if (!json) throw new Error(`DataForSEO ${path}: invalid response`);
  return json;
}

/**
 * Post a queued task and poll until ready (bounded). Production: store the task id in the jobs table
 * and collect it on a later tick instead of polling.
 * priority 1 (normal, cheapest): DataForSEO resolves Google's google.com/goto redirect URLs for us,
 * but tasks can take several minutes. priority 2: ~1 min, 2x price, goto URLs NOT resolved.
 */
async function dfsTask(base: string, payload: Record<string, unknown>, priority: 1 | 2, maxWaitMs = 600000): Promise<Record<string, unknown>[]> {
  const posted = await dfsPost(`${base}/task_post`, [{ priority, ...payload }]);
  const id = posted.tasks?.[0]?.id;
  if (!id) throw new Error(`task_post failed: ${posted.tasks?.[0]?.status_message ?? `${posted.status_code} ${(posted as { status_message?: string }).status_message ?? "no task returned"}`}`);
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    await sleep(priority === 1 ? 20000 : 10000);
    const got = await dfsGet(`${base}/task_get/advanced/${id}`);
    const t = got.tasks?.[0];
    if (t?.status_code === 20000) return t.result?.[0]?.items ?? [];
    if (t && t.status_code >= 40000 && t.status_code !== 40601 && t.status_code !== 40602) throw new Error(t.status_message); // 40601 handed, 40602 in queue
  }
  throw new Error(`task ${id} not ready in time (deferred)`);
}

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const num = (v: unknown) => (typeof v === "number" ? v : undefined);

export async function runSearch(q: SearchQuery, budget: Budget): Promise<SearchHit[]> {
  const loc = LOCATION[q.country] ?? 2528;
  if (q.source === "dataforseo_google_organic") {
    budget.spend("dataforseo", "paid", DFS_PRICE.organicStd);
    const items = await dfsTask("serp/google/organic", { keyword: q.q, location_code: loc, language_code: q.language, depth: 10 }, 1);
    return items
      .filter((i) => (i.type === "organic" || i.type === "shopping") && !String(i.url ?? "").includes("google.com/goto"))
      .map((i) => ({ source: q.source, query: q.q, url: str(i.url) ?? "", title: str(i.title), description: str(i.description) }))
      .filter((h) => h.url);
  }
  if (q.source === "dataforseo_google_shopping") {
    budget.spend("dataforseo", "paid", DFS_PRICE.shoppingPrio);
    const items = await dfsTask("merchant/google/products", { keyword: q.q, location_code: loc, language_code: q.language }, 2);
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
    budget.spend("dataforseo", "paid", DFS_PRICE.amazonPrio);
    const items = await dfsTask("merchant/amazon/products", {
      keyword: q.q,
      location_code: loc,
      language_code: q.language === "nl" ? "nl_NL" : q.language,
      se_domain: AMAZON_DOMAIN[q.country] ?? "amazon.nl",
    }, 2);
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
    budget.spend("dataforseo", "paid", DFS_PRICE.byImageStd);
    const items = await dfsTask("serp/google/search_by_image", { image_url: q.q, location_code: loc, language_code: q.language }, 1);
    return items.map((i) => ({ source: q.source, query: q.q, url: str(i.url) ?? "", title: str(i.title), description: str(i.description) })).filter((h) => h.url);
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
