import { isWithinDomains, registrableDomain, sha256 } from "./normalize";
import { contactLinks, extractProducts, PAGE_EXTRACTOR } from "./shopFacts";
import type { BrandProfile, PageFacts } from "./types";

/**
 * Deterministic, script-free extraction of observable facts from an HTML document.
 * The HTML is untrusted: it is only pattern-matched, never executed or passed to tools.
 */

const SHOP = [
  /add[ -]to[ -]cart/i, /in (de )?winkel(wagen|mand)/i, /winkelwagen/i, /\bcheckout\b/i, /afrekenen/i,
  /cdn\.shopify\.com/i, /woocommerce/i, /\bshopify\b/i, /\/cart\b/i, /add_to_cart/i, /in den warenkorb/i,
  /ajouter au panier/i, /"@type"\s*:\s*"Product"/i, /og:type"\s+content="product/i,
  // Markers that survive in server HTML when the shop UI itself is rendered by JavaScript.
  /data-[\w-]*cart[\w-]*=/i, /"basket"\s*:/i, /\/basket\b/i, /winkelmandje/i, /"@type"\s*:\s*"Offer"/i, /itemprop=["']price["']/i,
  /product:price:amount/i,
];

/**
 * First path segments that many unrelated sites share (CMS, CDN and build conventions).
 * Any other same-site asset directory is "unusual" and becomes a shop-kit fingerprint: fake-shop kits
 * often rename wp-content and friends to random words (e.g. /modeqaf/), and every site of the kit shares them.
 */
const COMMON_ASSET_DIRS = new Set([
  "wp-content", "wp-includes", "wp-json", "media", "static", "cdn", "cdn-cgi", "_next", "_nuxt", "assets", "asset", "images", "image",
  "img", "imgs", "pics", "js", "javascript", "scripts", "script", "css", "styles", "style", "fonts", "font", "dist", "build", "public",
  "themes", "theme", "skin", "skins", "pub", "files", "file", "uploads", "upload", "sites", "s", "content", "resources", "res",
  "fileadmin", "typo3conf", "typo3temp", "bundles", "bundle", "catalog", "checkouts", "apps", "app", "web", "frontend", "lib", "libs",
  "vendor", "vendors", "modules", "plugins", "templates", "template", "design", "icons", "icon", "favicon", "favicons", "logo",
  "logos", "img-cdn", "storage", "data", "shop", "store", "nl", "be", "en", "fr", "de", "nl-nl", "nl-be", "fr-be", "en-gb",
  "products", "product", "collections", "on", "_ipx", "_vercel", "__", "global", "common", "shared", "src", "packs", "webpack",
]);

/**
 * Operator identifiers in a page's own code: analytics/tag/pixel ids, the Shopify store handle, and the site that
 * JSON-LD says the page belongs to when that is another domain (template leftovers: three noindex Little Dutch fakes
 * all said isPartOf cupshebikinis.com, 2026-12-10). Shared by unrelated domains = probably one operator.
 */
export function siteIdentifiers(html: string, finalUrl: string): string[] {
  const ids = new Set<string>();
  const add = (kind: string, v: string | undefined) => {
    if (v) ids.add(`${kind}:${v}`);
  };
  for (const m of html.matchAll(/\b(G-[A-Z0-9]{8,12}|UA-\d{4,10}-\d{1,3}|GTM-[A-Z0-9]{5,9}|AW-\d{8,12})\b/g)) {
    const id = m[1] as string;
    add(id.startsWith("GTM-") ? "gtm" : id.startsWith("AW-") ? "gads" : "ga", id);
  }
  for (const m of html.matchAll(/fbq\(\s*["']init["']\s*,\s*["'](\d{12,20})["']/g)) add("fbpixel", m[1]);
  for (const m of html.matchAll(/ttq\.load\(\s*["']([A-Z0-9]{16,24})["']/g)) add("ttpixel", m[1]);
  add("shopify", html.match(/Shopify\.shop\s*=\s*["']([a-z0-9-]+\.myshopify\.com)["']/)?.[1]);
  const own = registrableDomain(finalUrl);
  for (const m of html.matchAll(/"(?:isPartOf|publisher)"\s*:\s*\{[^{}]{0,400}?"(?:@id|url)"\s*:\s*"(https?:\/\/[^"]{4,200})"/g)) {
    const d = registrableDomain(m[1] as string);
    if (d && d !== own) add("jsonld", d);
  }
  return [...ids].slice(0, 12);
}

/** Unusual same-site asset directories (lowercase first path segments), see COMMON_ASSET_DIRS. */
export function assetFingerprints(html: string, finalUrl: string): string[] {
  let site: string;
  try {
    site = new URL(finalUrl).hostname;
  } catch {
    return [];
  }
  const counts = new Map<string, number>();
  for (const m of html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)) {
    let u: URL;
    try {
      u = new URL(m[1] as string, finalUrl);
    } catch {
      continue;
    }
    if (u.hostname !== site || !/\.(js|css|png|jpe?g|webp|avif|gif|svg|woff2?)$/i.test(u.pathname)) continue;
    const seg = u.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
    // Need a directory (not a root file), skip common names, versions and hash-like build ids.
    if (!seg || u.pathname.split("/").filter(Boolean).length < 2 || COMMON_ASSET_DIRS.has(seg)) continue;
    if (!/^[a-z][a-z0-9_-]{2,29}$/.test(seg) || /\d{3,}/.test(seg) || /^v\d/.test(seg)) continue;
    counts.set(seg, (counts.get(seg) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([seg]) => seg);
}
const DISCOUNT = [
  /\boutlet\b/i, /uitverkoop/i, /\bclearance\b/i, /opheffingsuitverkoop/i, /\b[5-9]\d\s?% (korting|off|rabatt)/i,
  /-\s?[5-9]\d\s?%/, /\bsale\b/i, /black friday/i, /gratis verzending/i, /free shipping/i, /\breplica\b/i,
];
const PARKED = [
  /domain (is )?for sale/i, /buy this domain/i, /this domain (name )?(may be|is) for sale/i, /\bsedo\b/i, /dan\.com/i,
  /afternic/i, /parkingcrew/i, /bodis/i, /domein (is )?te koop/i, /hugedomains/i, /parked (free|domain)/i,
  /godaddy.*(parked|for sale)/i, /registered at namecheap/i, /domain has been registered/i, /coming soon/i,
  /under construction/i, /website binnenkort/i, /this site can.t be reached/i, /index of \//i,
  // German / French / Dutch "this domain is for sale" banners (seen on little-dutch.de: "Domain little-dutch.de kaufen?").
  /domain [a-z0-9.-]{3,80} kaufen/i, /diese domain (steht zum verkauf|kaufen|ist zu verkaufen)/i, /domain (steht )?zum verkauf/i,
  /ce domaine est à vendre/i, /domaine [a-z0-9.-]{3,80} à vendre/i, /domeinnaam [a-z0-9.-]{3,80} kopen/i,
  // Polish / Czech parking pages (seen on fatboy.pl: "Domena fatboy.pl zaparkowana w SEOHOST.pl").
  /zaparkowana/i, /domena [a-z0-9.-]{3,80} (jest )?na sprzeda/i, /dom[ée]na (je )?zaparkov/i,
];

/** Bot-check and challenge pages: the site showed us a gate, not its content. Only checked on short pages. */
const CHALLENGE = [
  /verifying your connection/i, /just a moment\.\.\./i, /checking your browser/i, /attention required! \| cloudflare/i,
  /enable javascript and cookies to continue/i, /please verify you are (a )?human/i, /ddos protection by/i, /sucuri website firewall/i,
  /security check to access/i, /are you a robot/i, /vercel security checkpoint/i, /we are checking your browser/i,
];

const INACTIVE = [
  /page cannot be displayed/i, /this store is unavailable/i, /store is (closed|unavailable)/i, /dns points to prohibited ip/i,
  /account (has been )?suspended/i, /website (is )?(suspended|disabled)/i, /error 10\d\d/i, /site not found/i, /no such app/i,
  /this (shop|store) is (currently )?(closed|unavailable)/i, /deze (webshop|winkel) is (tijdelijk )?gesloten/i,
];

const meta = (html: string, name: string) =>
  html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']{0,400})`, "i"))?.[1] ??
  html.match(new RegExp(`<meta[^>]+content=["']([^"']{0,400})["'][^>]*(?:name|property)=["']${name}["']`, "i"))?.[1];

function decode(s: string | undefined): string | undefined {
  if (!s) return s;
  return s
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim().slice(0, 300);
}

export function inspectHtml(
  html: string,
  ctx: { finalUrl: string; status: number; chain: string[]; bytes: number },
  brand: BrandProfile,
): PageFacts {
  const text = html
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
  const names = [brand.name, ...brand.aliases].map((n) => n.toLowerCase());
  const lower = text.toLowerCase();
  const brandMentions = names.reduce((n, name) => n + (lower.split(name).length - 1), 0);
  const hrefs = [...html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)].map((m) => m[1] as string);
  const officialLinks = hrefs.filter((h) => {
    try {
      return isWithinDomains(new URL(h, ctx.finalUrl).hostname, brand.officialDomains);
    } catch {
      return false;
    }
  }).length;
  const imgs = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)]
    .map((m) => {
      try {
        return new URL(m[1] as string, ctx.finalUrl).toString();
      } catch {
        return null;
      }
    })
    .filter((x): x is string => Boolean(x))
    .slice(0, 40);
  const prices = [...text.matchAll(/(?:€|EUR)\s?(\d{1,4}(?:[.,]\d{2})?)|(\d{1,4}[.,]\d{2})\s?(?:€|EUR)/g)]
    .map((m) => ({ amount: Number((m[1] ?? m[2] ?? "").replace(",", ".")), currency: "EUR" }))
    .filter((p) => p.amount > 0)
    .slice(0, 50);
  // crude "multi-brand store" hint: many distinct capitalised words near prices is unreliable; use brand-list markers
  const otherBrandsHint = (html.match(/\/(brands|merken|marken|collections\/vendors)\b/gi) ?? []).length;
  // The text that actually matched (e.g. "Sale", "winkelwagen"), not the pattern: these strings end up in
  // the ops UI, AI input and complaint drafts.
  const hit = (pats: RegExp[], s: string) => [
    ...new Set(pats.map((p) => p.exec(s)?.[0]?.replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40)).filter((m): m is string => Boolean(m))),
  ];
  return {
    finalUrl: ctx.finalUrl,
    httpStatus: ctx.status,
    redirectChain: ctx.chain,
    title: decode(html.match(/<title[^>]*>([\s\S]{0,400}?)<\/title>/i)?.[1]),
    description: decode(meta(html, "description") ?? meta(html, "og:description")),
    lang: html.match(/<html[^>]+lang=["']([a-zA-Z-]{2,10})/i)?.[1],
    bytes: ctx.bytes,
    contentHash: sha256(text.trim()),
    brandMentions,
    officialLinks,
    shopSignals: hit(SHOP, html),
    discountSignals: hit(DISCOUNT, text),
    parkedSignals: hit(PARKED, text.slice(0, 20000)),
    inactiveSignals: text.length < 4000 ? hit(INACTIVE, text) : [],
    challengeSignals: text.length < 4000 ? hit(CHALLENGE, `${html.match(/<title[^>]*>([\s\S]{0,200}?)<\/title>/i)?.[1] ?? ""} ${text}`) : [],
    otherBrandsHint,
    prices,
    imageUrls: imgs,
    assetFingerprints: assetFingerprints(html, ctx.finalUrl),
    siteIds: siteIdentifiers(html, ctx.finalUrl),
    extractor: PAGE_EXTRACTOR,
    products: extractProducts(html, ctx.finalUrl, [brand.name, ...brand.aliases]),
    contactLinks: contactLinks(html, ctx.finalUrl),
  };
}
