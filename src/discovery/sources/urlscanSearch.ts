/**
 * Discovery from public urlscan.io scans (searched, never submitted): other people's scans of sites whose page title
 * names the brand or whose host name starts with a brand token. Finds shops without the brand in their domain
 * (title match) and shops that were scanned while live but are offline now (the scan date, title and screenshot stay).
 * Free: anonymous search works with low limits; URLSCAN_API_KEY raises them. Docs: https://urlscan.io/docs/api/#search
 *
 * A sighting is a third-party observation with its date, never proof. Every host found here is inspected and
 * assessed like any other candidate.
 */
import type { Budget } from "../budget";
import { getJson } from "../net";
import { isWithinDomains, registrableDomain } from "../normalize";
import { matchesBrandToken } from "../permutations";
import { isAmbiguousName, namesBrand, productTerms } from "../relevance";
import type { BrandProfile, UrlscanSighting } from "../types";

const API = "https://urlscan.io/api/v1/search/";

interface Result {
  _id?: string;
  task?: { time?: string; url?: string; domain?: string };
  page?: { url?: string; domain?: string; title?: string; status?: string | number; ip?: string; asnname?: string; domainAgeDays?: number };
  result?: string;
  screenshot?: string;
}

export interface UrlscanHit extends UrlscanSighting {
  host: string;
  /** The search that found it (for provenance). */
  query: string;
  /** Why it counts as brand-relevant. */
  why: string;
}

/** Shared CDN and site-builder networks: thousands of unrelated sites share these addresses. */
const SHARED_NETWORK = /cloudflare|akamai|fastly|amazon|google|microsoft|shopify|vercel|automattic|wix|squarespace|github|netlify|edgecast|cdn77|bunny|incapsula|imperva|sucuri|stackpath|oracle|alibaba|tencent/i;

const SHOP_WORDS = /shop|store|outlet|sale|kopen|bestellen|kaufen|acheter|boutique|official|offici|korting|rabatt|soldes|discount|% off|-\d{2}\s?%/i;

/** Hosts that are urlscan's own or a search engine: never candidates. */
const IGNORED = ["urlscan.io", "google.com", "bing.com"];

async function search(q: string, budget: Budget, size = 100): Promise<Result[]> {
  budget.spend("urlscan_search", "free");
  const key = process.env.URLSCAN_API_KEY;
  const { status, json } = await getJson<{ results?: Result[]; message?: string }>(`${API}?${new URLSearchParams({ q, size: String(size) })}`, {
    headers: key ? { "API-Key": key } : {},
    timeoutMs: 30000,
  });
  if (status === 429) throw new Error("urlscan search: rate limited");
  if (status >= 400) throw new Error(`urlscan search: HTTP ${status}${json?.message ? ` ${json.message}` : ""}`);
  return json?.results ?? [];
}

const sighting = (r: Result): UrlscanSighting | undefined => {
  const url = r.page?.url ?? r.task?.url;
  if (!url || !r._id || !r.task?.time) return undefined;
  const st = Number(r.page?.status);
  return {
    at: r.task.time,
    url,
    title: r.page?.title?.slice(0, 200),
    status: Number.isFinite(st) && st > 0 ? st : undefined,
    ip: r.page?.ip,
    asn: r.page?.asnname?.slice(0, 120),
    domainAgeDays: typeof r.page?.domainAgeDays === "number" ? r.page.domainAgeDays : undefined,
    resultUrl: `https://urlscan.io/result/${r._id}/`,
    screenshot: r.screenshot,
  };
};

/**
 * Why a scanned host is about the brand, or undefined. A brand token in the host name is enough. A title that names
 * the brand is enough for distinctive names; for names made of everyday words ("air up", "Rains") the title also
 * needs one of the brand's product words or a shop word.
 */
export function relevantSighting(host: string, title: string | undefined, brand: BrandProfile): string | undefined {
  if (matchesBrandToken(host, brand.domainTokens)) return "host name carries the brand";
  if (!namesBrand(title, brand)) return undefined;
  if (!isAmbiguousName(brand)) return "page title names the brand";
  if (productTerms(title ?? "", brand).length || SHOP_WORDS.test(title ?? "")) return "page title names the brand and its product or a shop word";
  return undefined;
}

const excluded = (host: string, brand: BrandProfile, skip: string[]) =>
  isWithinDomains(host, [...brand.officialDomains, ...brand.authorizedDomains, ...brand.officialLinked, ...skip, ...IGNORED]);

/**
 * Brand-relevant hosts seen by urlscan.io in public scans, newest first, plus hosts that shared a dedicated IP address
 * with one of them (at most `maxIps` addresses, never shared CDN or site-builder networks). Bounded: one search per
 * token (title OR host prefix), one per IP, at most `maxHosts` hosts.
 */
export async function urlscanDiscover(
  brand: BrandProfile,
  budget: Budget,
  opts: { skip?: string[]; maxHosts?: number; maxIps?: number; searchFn?: (q: string, b: Budget) => Promise<Result[]> } = {},
): Promise<{ hits: UrlscanHit[]; searches: number; errors: string[] }> {
  const run = opts.searchFn ?? search;
  const skip = opts.skip ?? [];
  const byHost = new Map<string, UrlscanHit[]>();
  const errors: string[] = [];
  let searches = 0;
  const add = (r: Result, query: string, why?: string) => {
    const host = (r.page?.domain ?? r.task?.domain ?? "").toLowerCase().replace(/^www\./, "");
    const s = sighting(r);
    if (!host || !s || !registrableDomain(host) || excluded(host, brand, skip)) return;
    const reason = why ?? relevantSighting(host, s.title, brand);
    if (!reason) return;
    const list = byHost.get(host) ?? [];
    if (!list.some((x) => x.resultUrl === s.resultUrl)) list.push({ ...s, host, query, why: reason });
    byHost.set(host, list);
  };
  const names = [...new Set([brand.name, ...brand.aliases].map((n) => n.replace(/"/g, "").trim()).filter(Boolean))];
  const tokens = [...new Set(brand.domainTokens.map((t) => t.toLowerCase()).filter((t) => /^[a-z0-9-]{3,}$/.test(t)))];
  const queries = [
    ...names.map((n) => `page.title:"${n}"`),
    ...tokens.map((t) => `page.domain:${t}*`),
  ];
  for (const q of queries) {
    try {
      searches++;
      for (const r of await run(q, budget)) add(r, q);
    } catch (e) {
      errors.push(`${q}: ${(e as Error).message}`.slice(0, 200));
    }
  }
  // Related hosts: other sites seen on the same dedicated address as a brand-named host (same server, often one operator).
  const ips = new Map<string, string>();
  for (const [host, list] of byHost) {
    if (!matchesBrandToken(host, brand.domainTokens)) continue;
    for (const s of list) if (s.ip && /^\d+\.\d+\.\d+\.\d+$/.test(s.ip) && !SHARED_NETWORK.test(s.asn ?? "") && !ips.has(s.ip)) ips.set(s.ip, host);
  }
  for (const [ip, seed] of [...ips].slice(0, opts.maxIps ?? 4)) {
    const q = `page.ip:"${ip}"`;
    try {
      searches++;
      const found = await run(q, budget);
      // A server with many unrelated sites is shared hosting: only brand-relevant hosts are kept (relevance gate in add).
      for (const r of found) {
        const host = (r.page?.domain ?? "").toLowerCase().replace(/^www\./, "");
        const why = relevantSighting(host, r.page?.title, brand);
        if (why) add(r, q, `${why}; same IP address (${ip}) as ${seed}`);
      }
    } catch (e) {
      errors.push(`${q}: ${(e as Error).message}`.slice(0, 200));
    }
  }
  const hits = [...byHost.values()]
    .map((list) => list.sort((a, b) => b.at.localeCompare(a.at)))
    .sort((a, b) => (b[0]?.at ?? "").localeCompare(a[0]?.at ?? ""))
    .slice(0, opts.maxHosts ?? 60)
    .flatMap((list) => list.slice(0, 3));
  return { hits, searches, errors };
}
