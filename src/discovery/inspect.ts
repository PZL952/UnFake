import { isWithinDomains, sha256 } from "./normalize.js";
import type { BrandProfile, PageFacts } from "./types.js";

/**
 * Deterministic, script-free extraction of observable facts from an HTML document.
 * The HTML is untrusted: it is only pattern-matched, never executed or passed to tools.
 */

const SHOP = [
  /add[ -]to[ -]cart/i, /in (de )?winkel(wagen|mand)/i, /winkelwagen/i, /\bcheckout\b/i, /afrekenen/i,
  /cdn\.shopify\.com/i, /woocommerce/i, /\bshopify\b/i, /\/cart\b/i, /add_to_cart/i, /in den warenkorb/i,
  /ajouter au panier/i, /"@type"\s*:\s*"Product"/i, /og:type"\s+content="product/i,
];
const DISCOUNT = [
  /\boutlet\b/i, /uitverkoop/i, /\bclearance\b/i, /opheffingsuitverkoop/i, /\b[5-9]\d\s?% (korting|off|rabatt)/i,
  /-\s?[5-9]\d\s?%/, /\bsale\b/i, /black friday/i, /gratis verzending/i, /free shipping/i, /\breplica\b/i,
];
const PARKED = [
  /domain (is )?for sale/i, /buy this domain/i, /this domain (name )?(may be|is) for sale/i, /\bsedo\b/i, /dan\.com/i,
  /afternic/i, /parkingcrew/i, /bodis/i, /domein (is )?te koop/i, /hugedomains/i, /parked (free|domain)/i,
  /godaddy.*(parked|for sale)/i, /registered at namecheap/i, /domain has been registered/i, /coming soon/i,
  /under construction/i, /website binnenkort/i, /this site can.t be reached/i, /index of \//i,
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
  const hit = (pats: RegExp[], s: string) => pats.filter((p) => p.test(s)).map((p) => p.source.slice(0, 40));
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
    otherBrandsHint,
    prices,
    imageUrls: imgs,
  };
}
