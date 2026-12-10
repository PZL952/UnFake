/**
 * Official product photos read from the brand's own site, so stolen-photo search works without anyone typing
 * photo URLs. Free (a few page fetches via safeFetch); photos the operator entered on the brand page come first.
 *
 * Product pages are found by their links on the home page (/products/, /product/, /p/, …); each page's og:image
 * (or its JSON-LD product image) is the photo.
 */
import type { Budget } from "./budget";
import { isWithinDomains, registrableDomain } from "./normalize";
import { compareImages, type ImageFingerprint } from "./photoMatch";
import { safeFetch } from "./safeFetch";
import { extractProducts } from "./shopFacts";
import type { BrandProfile } from "./types";

type Fetch = (url: string, budget: Budget) => Promise<{ status: number; finalUrl: string; body: string }>;

const PRODUCT_PATH = /\/(products?|produkt|produit|artikel|item|p)\/[^/?#]+/i;

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&#47;/g, "/");

/** A photo URL we can hand to image search: https, not a logo, icon or video preview. */
export const usablePhoto = (u: string | undefined): u is string =>
  !!u && /^https:\/\/\S+$/i.test(u) && !/\.svg(\?|$)|logo|icon|placeholder|sprite|preview_images|favicon|gift-?card|cadeau-?(bon|kaart)|size-?(chart|guide)|maattabel/i.test(u);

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

/** Pages that are never product pages: service, account, legal and content pages. */
const NOT_PRODUCT =
  /\/(about|over-?ons|contact|klantenservice|customer-?service|service|faq|help|blog|news|nieuws|magazine|stories|inspiratie|inspiration|privacy|cookie|cookies|terms|voorwaarden|algemene-voorwaarden|disclaimer|account|login|inloggen|register|cart|winkelwagen|basket|checkout|wishlist|verlanglijst|search|zoeken|careers|jobs|vacatures|stores|winkels|store-locator|dealers|retour|returns|shipping|verzending|bezorging|giftcard|gift-card|cadeaukaart|cadeaubon|tags?|brands|merken|sitemap)(\/|\.html|$)/i;
const ASSET = /\.(css|js|json|xml|txt|pdf|jpe?g|png|gif|webp|avif|svg|ico|woff2?|mp4)$/i;
/** Locale prefixes that say nothing about the page ("/en-us/", "/nl/", "/us-en/", "/en-global/"). */
const LOCALE = /^\/[a-z]{2}(?:[-_](?:[a-z]{2}|global|intl|int|eu|row|world))?(?=\/|$)/i;

/**
 * How likely a same-site link is a product page: 3 = product path (/products/x), 2 = a leaf .html page (Lightspeed,
 * Magento: /eettafel-napoli.html), 1 = a deeper path (/strollers/fox-5/), 0 = other (top-level categories).
 * Undefined for links that are not same-site pages, or are service, legal or account pages.
 */
export function productLinkRank(u: URL, officialDomains: string[]): number | undefined {
  if (!/^https?:$/.test(u.protocol) || !isWithinDomains(u.hostname, officialDomains) || ASSET.test(u.pathname) || NOT_PRODUCT.test(u.pathname)) return undefined;
  if (PRODUCT_PATH.test(u.pathname)) return 3;
  const path = u.pathname.replace(LOCALE, "");
  const parts = path.split("/").filter(Boolean);
  if (/\.html?$/i.test(path) && parts.length >= 1) return 2;
  if (parts.length >= 2) return 1;
  return 0;
}

/** Same-site page links with their product rank, in order of appearance, query strings removed. */
function rankedLinks(html: string, base: string, officialDomains: string[]): { url: string; rank: number }[] {
  const out = new Map<string, number>();
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    const u = abs(m[1] as string, base);
    if (!u) continue;
    const url = new URL(u);
    url.search = "";
    const rank = productLinkRank(url, officialDomains);
    if (rank === undefined) continue;
    const key = url.toString();
    if (!out.has(key)) out.set(key, rank);
  }
  return [...out].map(([url, rank]) => ({ url, rank }));
}

/** Same-site product page links on a page, in order of appearance: product paths (/products/x) and leaf .html pages. */
export function productLinks(html: string, base: string, officialDomains: string[]): string[] {
  return rankedLinks(html, base, officialDomains)
    .filter((l) => l.rank >= 2)
    .map((l) => l.url);
}

/** Whether a page is one product's page: og:type product, product price meta, or a JSON-LD Product with an offer. */
export function isProductPage(html: string): boolean {
  return (
    /<meta[^>]+property=["']og:type["'][^>]*content=["'](?:og:)?product["']/i.test(html) ||
    /<meta[^>]+content=["'](?:og:)?product["'][^>]*property=["']og:type["']/i.test(html) ||
    /<meta[^>]+property=["'](?:product|og):price:amount["']/i.test(html) ||
    /"@type"\s*:\s*(?:\[[^\]]*)?"Product"[\s\S]{0,4000}?"offers"/i.test(html)
  );
}

const https = (u: string | undefined) => u?.replace(/^http:\/\//i, "https://");

/** Product photo URLs on a product page: og:image first, then JSON-LD product images (other angles). At most 4. */
export function productPagePhotos(html: string, base: string, brandName: string): string[] {
  const out: string[] = [];
  const push = (u: string | undefined) => {
    const img = https(u && decode(u));
    if (usablePhoto(img) && !out.includes(img)) out.push(img);
  };
  push(ogImage(html, base));
  for (const p of extractProducts(html, base, [brandName])) push(p.image);
  for (const m of html.matchAll(/"image"\s*:\s*\[([^\]]{0,3000})\]/g))
    for (const u of (m[1] as string).matchAll(/"(https?:[^"]+)"/g)) push(abs((u[1] as string).replace(/\\\//g, "/"), base));
  return out.slice(0, 4);
}

/** A URL's shape: path depth without the locale prefix, and whether it ends in .html ("1", "1.html", "2"). */
function shapeOf(u: string): string {
  try {
    const path = new URL(u).pathname.replace(LOCALE, "");
    return `${path.split("/").filter(Boolean).length}${/\.html?$/i.test(path) ? ".html" : ""}`;
  } catch {
    return "";
  }
}

/** URLs in a sitemap (or sitemap index), at most `max`. */
function sitemapUrls(xml: string, max = 300): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decode(m[1] as string)).slice(0, max);
}

/** Accessory, spare-part, service and gift paths: real products of the brand, but not what copies are made of. */
const ACCESSORY = /(?:^|[/_-])(accessor(?:y|ies)|accessoires?|zubeh(?:oe|ö)r|toebehoren|spare|spares|parts|onderdelen|ersatzteile|replacement|add-?on|care|repair|cleaning|gift|giftcards?|cadeau|brooch|keyrings?|keychains?|stickers?|charms?|merch)(?=$|[/_.-])/i;
/** Sitemaps of content, not products. */
const NON_PRODUCT_SITEMAP = /(stor(?:y|ies)|press|blog|news|pages|menu|footer|images?|video|categor|collection|brand|tag|author|post)s?[^/]*\.xml/i;

/** A brand's core product words: its category terms and product names, lowercase, at least 3 letters. */
function coreWords(brand: BrandProfile): string[] {
  const words = [...brand.categoryTerms, ...brand.products.map((p) => p.name)].map((w) => w.toLowerCase().trim()).filter((w) => w.length >= 3);
  return [...new Set(words.flatMap((w) => [w, w.replace(/\s+/g, "-"), w.replace(/\s+/g, "")]))];
}

/**
 * How much a URL (and optional link or page text) looks like one of the brand's core products: +2 when it names a
 * category term or product (strollers, wallet), -2 when it is an accessory, spare part, care or gift item.
 */
export function coreProductBias(url: string, brand: BrandProfile, text = ""): number {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname).toLowerCase();
  } catch {
    return 0;
  }
  const hay = `${path} ${text.toLowerCase()}`;
  return (coreWords(brand).some((w) => hay.includes(w)) ? 2 : 0) - (ACCESSORY.test(path) ? 2 : 0);
}

/** Child sitemaps of a sitemap index, product sitemaps first: "product" in the name, then the brand's category words; content sitemaps last. */
export function rankChildSitemaps(urls: string[], brand: BrandProfile): string[] {
  const score = (u: string) => (/product/i.test(u) ? 4 : 0) + coreProductBias(u, brand) - (NON_PRODUCT_SITEMAP.test(u) ? 3 : 0);
  return urls.map((u, i) => ({ u, i, s: score(u) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.u);
}

export interface OfficialPhotoResult {
  /** Photo URLs to search, most useful first, at most `max`. */
  photos: string[];
  /** Product pages read. */
  productPages: number;
  /** Pages fetched (home, sitemap, category and product pages). */
  pagesFetched: number;
  /** Photos left out because they repeat another photo or appear on several products (banners, size charts). */
  dropped: number;
  /** Why no photos were found, when none were. */
  reason?: string;
  /** Source and selection reason of every photo in `photos` (same order): where it came from and why it was picked. */
  references: { image: string; page: string; reason: string }[];
}

/** Reference photos this close (dHash and pHash, of 64 bits) are one photo twice (resized or recompressed): search only one. */
const NEAR_DUPLICATE_REFERENCE = { d: 6, p: 6 };

/**
 * Up to `max` distinctive product photos from the official site (free: page fetches via safeFetch, at most
 * `maxPages`). Product pages are found by links on the home page, on category pages it links to, and in the
 * sitemap; a page counts as a product page by its markup (og:type product, JSON-LD Product with an offer), so any
 * shop system works. One photo per product first, other angles after. Photos on three or more products (banners,
 * size charts) are left out; with `fingerprint`, so are repeats of a photo already kept (resized copies).
 */
export async function collectOfficialPhotos(
  brand: BrandProfile,
  budget: Budget,
  opts: { max?: number; maxPages?: number; fetch?: Fetch; fingerprint?: (url: string) => Promise<ImageFingerprint | undefined> } = {},
): Promise<OfficialPhotoResult> {
  const max = opts.max ?? 12;
  const maxPages = opts.maxPages ?? Math.max(36, max * 2);
  const get = opts.fetch ?? ((url: string, b: Budget) => safeFetch(url, b));
  let pagesFetched = 0;
  const page = async (url: string) => {
    if (pagesFetched >= maxPages) return null;
    pagesFetched++;
    const res = await get(url, budget).catch(() => null);
    return res && res.status < 400 && res.body && !GATE.test(res.body.slice(0, 5000)) ? res : null;
  };
  const queue = new Map<string, number>();
  const seen = new Set<string>();
  // One page in several locales (/en-us/x/, /nl-nl/x/) is read once: the first locale met stands for all.
  const localeFree = (u: string) => {
    try {
      const x = new URL(u);
      return `${x.hostname}${x.pathname.replace(LOCALE, "")}`;
    } catch {
      return u;
    }
  };
  const pageKeys = new Map<string, string>();
  const add = (links: { url: string; rank: number }[]) => {
    for (const l of links) {
      const key = localeFree(l.url);
      const first = pageKeys.get(key) ?? l.url;
      pageKeys.set(key, first);
      if (first !== l.url) continue;
      if (!seen.has(l.url) && (queue.get(l.url) ?? -1) < l.rank) queue.set(l.url, l.rank);
    }
  };
  const perProduct: string[][] = [];
  const coreOf = new Map<string[], number>();
  const pageOf = new Map<string, string>();
  const usedOn = new Map<string, number>();
  // Links on the home page are mostly navigation; links that only appear on a category page are mostly product tiles.
  const navLinks = new Set<string>();
  const productShapes = new Set<string>();
  const otherShapes = new Map<string, number>();
  let homes = 0;
  for (const d of brand.officialDomains.slice(0, 2)) {
    const home = await page(`https://${d}/`);
    if (!home || seen.has(home.finalUrl)) continue;
    homes++;
    seen.add(home.finalUrl);
    const links = rankedLinks(home.body, home.finalUrl, brand.officialDomains);
    for (const l of links) navLinks.add(l.url);
    add(links);
    // Product cards and JSON-LD item lists on the home page name product URLs directly.
    add(extractProducts(home.body, home.finalUrl, [brand.name]).flatMap((p) => (p.url && productLinkRank(new URL(p.url), brand.officialDomains) !== undefined ? [{ url: p.url, rank: 3 }] : [])));
  }
  if (homes && brand.officialDomains[0]) {
    const sm = await page(`https://${brand.officialDomains[0]}/sitemap.xml`);
    if (sm) {
      let urls = sitemapUrls(sm.body);
      // A sitemap index: open the product sitemap (Shopify, WooCommerce and Yoast name it so; others name it after
      // the category, e.g. sitemap-wallets.xml), else the first one. Indexes can nest (one per country, then one per
      // content type): follow at most two levels.
      let body = sm.body;
      let productSitemap = false;
      for (let depth = 0; depth < 2 && /<sitemapindex/i.test(body); depth++) {
        const child = rankChildSitemaps(urls, brand)[0];
        productSitemap = child !== undefined && (/product/i.test(child) || coreProductBias(child, brand) > 0);
        const sub = child ? await page(child) : null;
        body = sub?.body ?? "";
        urls = sub ? sitemapUrls(sub.body) : [];
      }
      add(
        urls.flatMap((u) => {
          try {
            const url = new URL(u);
            const rank = productLinkRank(url, brand.officialDomains);
            // Entries of a product sitemap (sitemap-products.xml, sitemap-wallets.xml) are product pages, whatever their path.
            return rank !== undefined ? [{ url: url.toString(), rank: productSitemap ? Math.max(rank, 2) : rank }] : [];
          } catch {
            return [];
          }
        }),
      );
    }
  }
  // Best-ranked links first; a page that is not a product page (a category) adds its links, its own (non-navigation)
  // links ranked as likely products.
  while (perProduct.length < max && pagesFetched < maxPages && queue.size) {
    // Learn from what was read: a URL shape (path depth, .html) that gave product pages is tried first; a shape that
    // gave three non-product pages is tried last. Shops differ (/products/x, /x.html, /en-us/x/), so no fixed rule fits.
    const priority = (u: string, rank: number) => {
      const sh = shapeOf(u);
      return rank + (productShapes.has(sh) ? 5 : 0) - ((otherShapes.get(sh) ?? 0) >= 3 ? 4 : 0) + coreProductBias(u, brand);
    };
    const [url] = [...queue].sort((a, b) => priority(b[0], b[1]) - priority(a[0], a[1]))[0] as [string, number];
    queue.delete(url);
    if (seen.has(url)) continue;
    seen.add(url);
    const p = await page(url);
    if (!p) continue;
    seen.add(p.finalUrl);
    const product = isProductPage(p.body) || (PRODUCT_PATH.test(new URL(p.finalUrl).pathname) && Boolean(ogImage(p.body, p.finalUrl)));
    if (!product) otherShapes.set(shapeOf(url), (otherShapes.get(shapeOf(url)) ?? 0) + 1);
    else productShapes.add(shapeOf(url));
    if (!product) {
      add(rankedLinks(p.body, p.finalUrl, brand.officialDomains).map((l) => (navLinks.has(l.url) ? l : { url: l.url, rank: Math.max(l.rank, 2) })));
      continue;
    }
    const photos = productPagePhotos(p.body, p.finalUrl, brand.name);
    if (!photos.length) continue;
    // Core products (a category term or product name in the URL or page title) before accessories and gifts: copies
    // are made of the wallet or the stroller, not of the gift card or the spare part.
    const title = /<title[^>]*>([^<]{0,200})/i.exec(p.body)?.[1] ?? "";
    perProduct.push(photos);
    coreOf.set(photos, coreProductBias(p.finalUrl, brand, title));
    for (const ph of photos) {
      usedOn.set(ph, (usedOn.get(ph) ?? 0) + 1);
      if (!pageOf.has(ph)) pageOf.set(ph, p.finalUrl);
    }
  }
  // One photo per product first (variety), then other angles; core products first within each round (stable order).
  perProduct.sort((a, b) => (coreOf.get(b) ?? 0) - (coreOf.get(a) ?? 0));
  const ordered: string[] = [];
  const angle = new Map<string, number>();
  for (let i = 0; i < 4; i++)
    for (const ps of perProduct)
      if (ps[i] && !ordered.includes(ps[i] as string)) {
        ordered.push(ps[i] as string);
        angle.set(ps[i] as string, i);
      }
  let dropped = 0;
  const kept: string[] = [];
  const keptPrints: ImageFingerprint[] = [];
  for (const u of ordered) {
    if (kept.length >= max) break;
    if ((usedOn.get(u) ?? 0) >= 3) {
      dropped++;
      continue;
    }
    if (opts.fingerprint) {
      const f = await opts.fingerprint(u);
      if (!f || keptPrints.some((k) => compareImages(k, f, NEAR_DUPLICATE_REFERENCE).verdict !== "no_copy")) {
        dropped++;
        continue;
      }
      keptPrints.push(f);
    }
    kept.push(u);
  }
  const reason = kept.length ? undefined : !homes ? "official site unreadable (blocked, bot check or error)" : !perProduct.length ? "no product pages found on the official site" : "no usable product photos";
  const references = kept.map((image) => ({
    image,
    page: pageOf.get(image) ?? "",
    reason: `${(angle.get(image) ?? 0) === 0 ? "main photo" : `extra angle ${(angle.get(image) ?? 0) + 1}`} of an official product page; not a repeat of another kept photo, not used on 3+ products`,
  }));
  return { photos: kept, productPages: perProduct.length, pagesFetched, dropped, reason, references };
}

/** Up to `max` product photos from the official site (see collectOfficialPhotos). */
export async function officialProductPhotos(brand: BrandProfile, budget: Budget, opts: { max?: number; fetch?: Fetch } = {}): Promise<string[]> {
  return (await collectOfficialPhotos(brand, budget, { max: opts.max ?? 5, fetch: opts.fetch })).photos;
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

/**
 * Countries the official site has localized pages for: hreflang codes ("nl-be", "de-AT") and same-site locale paths
 * ("/en-pl/", "/pl-en/", "/nl_BE/"). Lowercase alpha-2 country codes; language-only codes ("en", "x-default") skipped.
 */
export function officialMarkets(html: string, brand: BrandProfile): string[] {
  const codes: [string, string][] = [];
  const push = (code: string) => {
    const parts = code.toLowerCase().split(/[-_]/);
    if (parts.length === 2) codes.push(parts as [string, string]);
  };
  for (const m of html.matchAll(/hreflang=["']([a-z]{2}[-_][a-z]{2})["']/gi)) push(m[1] as string);
  for (const m of decode(html).matchAll(/href=["'](?:https?:\/\/([a-z0-9.-]+))?\/([a-z]{2}[-_][a-z]{2})\/?["'/]/gi)) {
    if (m[1] && !isWithinDomains(m[1].toLowerCase(), brand.officialDomains)) continue;
    push(m[2] as string);
  }
  // "en-pl" (language-country) or "pl-en" (country-language): where one part is not a language, it is the country;
  // where both are ("fi-en"), the site's usual order decides.
  const countryFirst = codes.filter(([a, b]) => !LANGS.has(a) && LANGS.has(b)).length > codes.filter(([a, b]) => LANGS.has(a) && !LANGS.has(b)).length;
  const out = new Set<string>();
  for (const [a, b] of codes) {
    const country = !LANGS.has(a) && LANGS.has(b) ? a : LANGS.has(a) && !LANGS.has(b) ? b : countryFirst ? a : b;
    if (/^[a-z]{2}$/.test(country) && country !== "xx" && country !== "en") out.add(country === "gb" ? "uk" : country);
  }
  return [...out].sort();
}
/** Common language codes, to tell "en-pl" from "pl-en". */
const LANGS = new Set(["en", "nl", "de", "fr", "es", "it", "pt", "sv", "da", "no", "nb", "fi", "pl", "cs", "sk", "hu", "ro", "el", "ja", "ko", "zh", "ar", "he", "tr", "ru", "uk", "hr", "sl"]);

export interface OfficialProperties {
  /** "instagram.com/name", "tiktok.com/@name" style entries, lowercase. */
  social: string[];
  /** Brand-named domains linked from the official site. */
  domains: string[];
  /** Countries the official site has localized pages for (see officialMarkets). */
  markets: string[];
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
  const markets = new Set<string>();
  const via = new Set<OfficialProperties["via"][number]>();
  const read = (body: string, how: "site" | "archive") => {
    const links = socialAccountLinks(body);
    const linked = brandLinkedDomains(body, brand);
    for (const m of officialMarkets(body, brand)) markets.add(m);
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
  return { social: [...social], domains: [...domains], markets: [...markets], via: [...via] };
}

/** Social accounts the brand links from the home page of its official domains (see officialProperties). */
export async function officialSocialAccounts(brand: BrandProfile, budget: Budget, opts: { fetch?: Fetch } = {}): Promise<string[]> {
  return (await officialProperties(brand, budget, opts)).social;
}
