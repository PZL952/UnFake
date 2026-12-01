/**
 * Deterministic extraction of what a webshop offers and says about itself: the products on a page
 * and business details from its contact/imprint pages. HTML is untrusted: only pattern-matched and
 * JSON-parsed, never executed. No personal data is kept: e-mail addresses are reduced to their domain,
 * phone numbers and street addresses are not stored.
 */

import type { MarketPrice, OfficialPrice } from "./priceCheck";

export interface PageProduct {
  name: string;
  price?: number;
  oldPrice?: number;
  /** Rounded percentage off the old price, when the page shows both. */
  discountPct?: number;
  currency: string;
  url?: string;
  image?: string;
  /** The product name contains the brand name (or an alias). */
  mentionsBrand: boolean;
  /** Where we read it: structured data or a product card in the HTML. */
  via: "json-ld" | "card";
  /** Median price of similar offers elsewhere in the same scan (see priceCheck.ts). */
  market?: MarketPrice;
  /** The brand's own price for the best-matching product in its product list. */
  official?: OfficialPrice;
}

export interface ShopFacts {
  /** Dutch Chamber of Commerce (KvK) numbers found on the page(s). */
  kvk: string[];
  /** EU VAT numbers found on the page(s). */
  vat: string[];
  /** Domains of contact e-mail addresses (the addresses themselves are not kept). */
  emailDomains: string[];
  /** A contact address at a free mail provider (gmail, outlook, ...). */
  freeMailContact: boolean;
  /** Payment methods mentioned. */
  payments: string[];
  /** The page(s) mention a return/withdrawal policy. */
  returnPolicy: boolean;
  /** Pages these facts were read from. */
  sources: string[];
}

const MAX_PRODUCTS = 24;
const FREE_MAIL = /^(gmail|googlemail|hotmail|outlook|live|yahoo|icloud|me|aol|gmx|mail|proton|protonmail|yandex|qq|163|126|zoho)\.[a-z.]+$/i;
const PAYMENTS: [string, RegExp][] = [
  ["iDEAL", /\bideal\b/i],
  ["PayPal", /paypal/i],
  ["Klarna", /klarna/i],
  ["Bancontact", /bancontact/i],
  ["Credit card", /credit ?card|creditcard|\bvisa\b|mastercard|american express|\bamex\b/i],
  ["Apple Pay", /apple ?pay/i],
  ["Google Pay", /google ?pay/i],
  ["Bank transfer", /bankoverschrijving|overboeking|bank transfer|vooruitbetaling/i],
  ["Crypto", /bitcoin|crypto|usdt|ethereum/i],
  ["Gift card", /gift ?card|cadeaukaart/i],
];

const safeChar = (n: number) => (n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ");

/** Bump when page extraction improves, so pages stored by an older version are inspected once more. */
export const PAGE_EXTRACTOR = 2;

const decodeEntities = (s: string) =>
  s
    .replace(/&euro;|&#8364;|&#x20ac;/gi, "€")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&#(\d{1,7});/g, (_, n) => safeChar(Number(n)))
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => safeChar(Number.parseInt(h, 16)))
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

const stripTags = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** Visible text of a page (no scripts, styles or tags), for display and as AI input. */
export function visibleText(html: string): string {
  return stripTags(html.replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " "));
}

/** Prices in a text fragment, in order. Accepts "€ 17,95", "17,95 €", "EUR 1.299,00". */
export function parsePrices(text: string): number[] {
  const out: number[] = [];
  for (const m of decodeEntities(text).matchAll(/(?:€|EUR)\s?(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})\s?(?:€|EUR)/g)) {
    const n = toNumber((m[1] ?? m[2]) as string);
    if (n > 0 && n < 100000) out.push(n);
  }
  return out;
}

function toNumber(raw: string): number {
  // "1.299,00" / "1,299.00" / "17,95" / "17.95" / "18"
  const s = raw.trim();
  const lastSep = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  if (lastSep >= 0 && s.length - lastSep - 1 <= 2) {
    return Number(`${s.slice(0, lastSep).replace(/[.,]/g, "")}.${s.slice(lastSep + 1)}`);
  }
  return Number(s.replace(/[.,]/g, ""));
}

const abs = (u: unknown, base: string): string | undefined => {
  if (typeof u !== "string" || !u) return undefined;
  try {
    const url = new URL(u, base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
};

const firstImage = (img: unknown): unknown => (Array.isArray(img) ? firstImage(img[0]) : img && typeof img === "object" ? (img as { url?: unknown }).url : img);

function withDiscount(p: Omit<PageProduct, "discountPct">): PageProduct {
  const discountPct = p.price !== undefined && p.oldPrice !== undefined && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : undefined;
  return { ...p, discountPct };
}

function fromJsonLd(html: string, base: string, mentions: (s: string) => boolean): PageProduct[] {
  const out: PageProduct[] = [];
  const visit = (node: unknown, depth: number) => {
    if (depth > 6 || out.length >= MAX_PRODUCTS || !node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const n of node) visit(n, depth + 1);
      return;
    }
    const o = node as Record<string, unknown>;
    const type = o["@type"];
    const isProduct = type === "Product" || (Array.isArray(type) && type.includes("Product"));
    if (isProduct && typeof o.name === "string") {
      const offers = (Array.isArray(o.offers) ? o.offers[0] : o.offers) as Record<string, unknown> | undefined;
      const price = Number(offers?.price ?? offers?.lowPrice);
      const name = stripTags(o.name).slice(0, 200);
      out.push(
        withDiscount({
          name,
          price: Number.isFinite(price) && price > 0 ? price : undefined,
          currency: typeof offers?.priceCurrency === "string" ? offers.priceCurrency : "EUR",
          url: abs(o.url ?? offers?.url, base),
          image: abs(firstImage(o.image), base),
          mentionsBrand: mentions(name),
          via: "json-ld",
        }),
      );
    }
    for (const k of ["@graph", "itemListElement", "item", "mainEntity", "hasVariant"]) if (k in o) visit(o[k], depth + 1);
  };
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(m[1] as string), 0);
    } catch {
      /* invalid JSON-LD is common; ignore */
    }
  }
  return out;
}

/** Product cards in category/search pages (WooCommerce, Shopify and similar themes). */
function fromCards(html: string, base: string, mentions: (s: string) => boolean): PageProduct[] {
  const out: PageProduct[] = [];
  // WooCommerce marks each card with "type-product"; inner wrappers (e.g. "product-small box") must not split a card.
  const woo = /<(?:li|div|article)\b[^>]*class=["'][^"']*\btype-product\b[^"']*["'][^>]*>/gi;
  const generic = /<(?:li|div|article)\b[^>]*class=["'][^"']*\b(?:product|product-item|product-card|card--product|grid-product)\b[^"']*["'][^>]*>/gi;
  let starts = [...html.matchAll(woo)];
  if (starts.length === 0) starts = [...html.matchAll(generic)];
  for (let i = 0; i < starts.length && out.length < MAX_PRODUCTS; i++) {
    const start = starts[i]?.index ?? 0;
    // Cards with long srcset attributes easily exceed a few KB.
    const end = Math.min(starts[i + 1]?.index ?? html.length, start + 30000);
    const block = html.slice(start, end);
    const nameHtml =
      block.match(/class=["'][^"']*(?:woocommerce-loop-product__title|product-title|product-item__title|card__heading|product__title|product-name)[^"']*["'][^>]*>([\s\S]{1,600}?)<\/(?:h\d|a|div|span|p)>/i)?.[1] ??
      block.match(/<h[2-4][^>]*>([\s\S]{1,600}?)<\/h[2-4]>/i)?.[1];
    const name = nameHtml ? stripTags(nameHtml).slice(0, 200) : "";
    if (name.length < 3) continue;
    const old = block.match(/<(del|s)\b[^>]*>([\s\S]{1,400}?)<\/\1>/i)?.[2];
    const oldPrice = old ? parsePrices(stripTags(old))[0] : undefined;
    const rest = old ? block.replace(/<(del|s)\b[^>]*>[\s\S]{1,400}?<\/\1>/i, " ") : block;
    const insPrice = rest.match(/<ins\b[^>]*>([\s\S]{1,400}?)<\/ins>/i)?.[1];
    const price = parsePrices(stripTags(insPrice ?? rest))[0];
    const href = block.match(/<a\b[^>]*href=["']([^"']+)["']/i)?.[1];
    const img = block.match(/<img\b[^>]*(?:data-src|src)=["']([^"']+)["']/i)?.[1];
    out.push(withDiscount({ name, price, oldPrice, currency: "EUR", url: abs(href, base), image: abs(img, base), mentionsBrand: mentions(name), via: "card" }));
  }
  return out;
}

/** Products shown on a page: structured data first, then product cards; deduplicated by name. */
export function extractProducts(html: string, finalUrl: string, brandNames: string[]): PageProduct[] {
  const names = brandNames.map((n) => n.toLowerCase()).filter(Boolean);
  const mentions = (s: string) => names.some((n) => s.toLowerCase().includes(n));
  const seen = new Set<string>();
  const out: PageProduct[] = [];
  for (const p of [...fromJsonLd(html, finalUrl, mentions), ...fromCards(html, finalUrl, mentions)]) {
    const key = p.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length >= MAX_PRODUCTS) break;
  }
  return out;
}

/** Same-site links that usually lead to contact, imprint, about, terms or returns pages. */
export function contactLinks(html: string, finalUrl: string): string[] {
  let site: string;
  try {
    site = new URL(finalUrl).hostname.replace(/^www\./, "");
  } catch {
    return [];
  }
  const scored = new Map<string, number>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    const url = abs(m[1], finalUrl);
    if (!url) continue;
    const u = new URL(url);
    if (u.hostname.replace(/^www\./, "") !== site || u.pathname === "/" || u.pathname === new URL(finalUrl).pathname) continue;
    const hay = `${u.pathname} ${stripTags(m[2] ?? "")}`.toLowerCase();
    const score = /impressum|imprint|bedrijfsgegevens|colofon/.test(hay)
      ? 4
      : /contact|klantenservice|customer.?service/.test(hay)
        ? 3
        : /over-ons|over ons|about|wie-zijn-wij/.test(hay)
          ? 2
          : /algemene-voorwaarden|voorwaarden|terms|retour|return|herroeping/.test(hay)
            ? 1
            : 0;
    if (score > (scored.get(url) ?? 0)) scored.set(url, score);
  }
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([u]) => u);
}

/** Business details from the visible text of one or more pages of the shop. */
export function extractShopFacts(pages: { url: string; text: string }[]): ShopFacts {
  const kvk = new Set<string>();
  const vat = new Set<string>();
  const emailDomains = new Set<string>();
  const payments = new Set<string>();
  let returnPolicy = false;
  for (const { text } of pages) {
    for (const m of text.matchAll(/\b(?:kvk|k\.v\.k\.?|kamer van koophandel|chamber of commerce|coc)(?:[\s-]*(?:nummer|nr\.?|number|no\.?))?[\s:.#-]{0,6}(\d{8})\b/gi)) kvk.add(m[1] as string);
    for (const m of text.matchAll(/\b((?:NL)\s?\d{9}\s?B\s?\d{2}|BE\s?0?\d{3}[.\s]?\d{3}[.\s]?\d{3}|DE\s?\d{9}|FR\s?[0-9A-Z]{2}\s?\d{9})\b/g)) vat.add((m[1] as string).replace(/[\s.]/g, "").toUpperCase());
    for (const m of text.matchAll(/\b[A-Z0-9._%+-]{1,64}@([A-Z0-9.-]+\.[A-Z]{2,24})\b/gi)) emailDomains.add((m[1] as string).toLowerCase());
    for (const [name, re] of PAYMENTS) if (re.test(text)) payments.add(name);
    if (/retour|herroeping|bedenktijd|terugsturen|return policy|returns|right of withdrawal|14 dagen|30 dagen/i.test(text)) returnPolicy = true;
  }
  const domains = [...emailDomains].filter((d) => !/\.(png|jpe?g|gif|webp|svg)$/i.test(d)).slice(0, 5);
  return {
    kvk: [...kvk].slice(0, 3),
    vat: [...vat].slice(0, 3),
    emailDomains: domains,
    freeMailContact: domains.some((d) => FREE_MAIL.test(d)),
    payments: [...payments],
    returnPolicy,
    sources: pages.map((p) => p.url),
  };
}
