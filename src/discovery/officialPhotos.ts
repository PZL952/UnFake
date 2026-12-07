/**
 * Official product photos read from the brand's own site, so stolen-photo search works without anyone typing
 * photo URLs. Free (a few page fetches via safeFetch); photos the operator entered on the brand page come first.
 *
 * Product pages are found by their links on the home page (/products/, /product/, /p/, …); each page's og:image
 * (or its JSON-LD product image) is the photo.
 */
import type { Budget } from "./budget";
import { isWithinDomains, registrableDomain } from "./normalize";
import { safeFetch } from "./safeFetch";
import { extractProducts } from "./shopFacts";
import type { BrandProfile } from "./types";

type Fetch = (url: string, budget: Budget) => Promise<{ status: number; finalUrl: string; body: string }>;

const PRODUCT_PATH = /\/(products?|produkt|produit|artikel|item|p)\/[^/?#]+/i;

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&#47;/g, "/");

/** A photo URL we can hand to image search: https, not a logo, icon or video preview. */
export const usablePhoto = (u: string | undefined): u is string =>
  !!u && /^https:\/\/\S+$/i.test(u) && !/\.svg(\?|$)|logo|icon|placeholder|sprite|preview_images|favicon/i.test(u);

function abs(href: string, base: string): string | undefined {
  try {
    return new URL(decode(href), base).toString();
  } catch {
    return undefined;
  }
}

/** og:image of a page (first one). */
export function ogImage(html: string, base: string): string | undefined {
  const m =
    html.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]*content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
  return m?.[1] ? abs(m[1], base) : undefined;
}

/** Same-site product page links on a page, in order of appearance. */
export function productLinks(html: string, base: string, officialDomains: string[]): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    const u = abs(m[1] as string, base);
    if (!u) continue;
    const url = new URL(u);
    if (!isWithinDomains(url.hostname, officialDomains) || !PRODUCT_PATH.test(url.pathname)) continue;
    url.search = "";
    out.add(url.toString());
  }
  return [...out];
}

/** Up to `max` product photos from the official site. */
export async function officialProductPhotos(brand: BrandProfile, budget: Budget, opts: { max?: number; fetch?: Fetch } = {}): Promise<string[]> {
  const max = opts.max ?? 5;
  const get = opts.fetch ?? ((url: string, b: Budget) => safeFetch(url, b));
  const page = async (url: string) => {
    const res = await get(url, budget).catch(() => null);
    return res && res.status < 400 ? res : null;
  };
  const photos = new Set<string>();
  const seenHome = new Set<string>();
  const links: string[] = [];
  for (const d of brand.officialDomains.slice(0, 2)) {
    const home = await page(`https://${d}/`);
    if (!home || seenHome.has(home.finalUrl)) continue;
    seenHome.add(home.finalUrl);
    links.push(...productLinks(home.body, home.finalUrl, brand.officialDomains));
  }
  for (const url of [...new Set(links)].slice(0, max + 2)) {
    if (photos.size >= max) break;
    const p = await page(url);
    if (!p) continue;
    // Shopify and others write og:image as http:// on their own https site.
    const og = ogImage(p.body, p.finalUrl)?.replace(/^http:\/\//i, "https://");
    const img = og ?? extractProducts(p.body, p.finalUrl, [brand.name]).find((x) => usablePhoto(x.image))?.image;
    if (usablePhoto(img)) photos.add(img);
  }
  return [...photos].slice(0, max);
}

const SOCIAL_LINK = /https?:\/\/(?:www\.)?(instagram|facebook|tiktok)\.com\/(@?[A-Za-z0-9._-]{2,50})\/?["'?#]/g;
const NOT_ACCOUNT = /^(p|reel|reels|share|sharer|sharer\.php|dialog|plugins|tr|hashtag|explore|watch|groups|pages|profile\.php|policies|legal|help)$/i;

/** Social accounts linked from a page ("instagram.com/name", "tiktok.com/@name"), lowercase. */
export function socialAccountLinks(html: string): string[] {
  const out = new Set<string>();
  for (const m of decode(html).matchAll(SOCIAL_LINK)) {
    const name = (m[2] as string).replace(/^@/, "");
    if (!NOT_ACCOUNT.test(name)) out.add(`${m[1]}.com/${name.toLowerCase()}`);
  }
  return [...out];
}

/** Bot walls and error pages: the official home page we got is not the real one. */
const GATE = /vercel security checkpoint|just a moment\.\.\.|verifying your connection|attention required|checking your browser|enable javascript and cookies/i;

/**
 * Other web domains the official site links to whose name carries a brand token ("pinkgellac-pro.com" from
 * pinkgellac.com): run or endorsed by the brand. Lowercase registrable domains.
 */
export function brandLinkedDomains(html: string, brand: BrandProfile): string[] {
  const out = new Set<string>();
  const tokens = brand.domainTokens.map((t) => t.toLowerCase().replace(/-/g, ""));
  for (const m of decode(html).matchAll(/href=["']\s*https?:\/\/([a-z0-9.-]+\.[a-z]{2,})(?::\d+)?[/"'?#]/gi)) {
    const d = registrableDomain((m[1] as string).toLowerCase());
    if (!d || isWithinDomains(d, brand.officialDomains)) continue;
    if (tokens.some((t) => d.replace(/-/g, "").includes(t))) out.add(d);
  }
  return [...out].slice(0, 20);
}

export interface OfficialProperties {
  /** "instagram.com/name", "tiktok.com/@name" style entries, lowercase. */
  social: string[];
  /** Brand-named domains linked from the official site. */
  domains: string[];
  /** Where the links were read: "site" (live home page) or "archive" (latest Wayback capture, when the live site blocks us). */
  via: ("site" | "archive")[];
}

/**
 * Social accounts and brand-named domains the brand links from the home page of its official domains. When the
 * live home page is a bot wall or an error (e.g. a Vercel Security Checkpoint), the latest public Wayback Machine
 * capture of it is read instead (free, one request). At most 2 domains, 4 fetches.
 */
export async function officialProperties(brand: BrandProfile, budget: Budget, opts: { fetch?: Fetch } = {}): Promise<OfficialProperties> {
  const get = opts.fetch ?? ((url: string, b: Budget) => safeFetch(url, b));
  const social = new Set<string>();
  const domains = new Set<string>();
  const via = new Set<OfficialProperties["via"][number]>();
  const read = (body: string, how: "site" | "archive") => {
    const links = socialAccountLinks(body);
    const linked = brandLinkedDomains(body, brand);
    for (const a of links) social.add(a);
    for (const d of linked) domains.add(d);
    if (links.length || linked.length) via.add(how);
    return links.length > 0;
  };
  for (const d of brand.officialDomains.slice(0, 2)) {
    const home = await get(`https://${d}/`, budget).catch(() => null);
    const usable = home && home.status < 400 && !GATE.test(home.body.slice(0, 5000));
    if (usable && read(home.body, "site")) continue;
    const year = new Date().getUTCFullYear();
    const archived = await get(`https://web.archive.org/web/${year}id_/https://${d}/`, budget).catch(() => null);
    if (archived && archived.status < 400 && !GATE.test(archived.body.slice(0, 5000))) read(archived.body, "archive");
  }
  return { social: [...social], domains: [...domains], via: [...via] };
}

/** Social accounts the brand links from the home page of its official domains (see officialProperties). */
export async function officialSocialAccounts(brand: BrandProfile, budget: Budget, opts: { fetch?: Fetch } = {}): Promise<string[]> {
  return (await officialProperties(brand, budget, opts)).social;
}
