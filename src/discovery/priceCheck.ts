/**
 * Market price reference for products found on a suspect page, from offers we already collected in the
 * same scan (Google Shopping, Amazon). Deterministic and free: no extra requests. Official brand sites
 * are often behind bot protection, which we never bypass; a customer price list can be added later.
 *
 * The reference is the median price of similar offers elsewhere. It is a market price, not the official
 * price, and the offers themselves may include fakes: hence a minimum number of offers and the median.
 */
import type { PageProduct } from "./shopFacts";

export interface MarketOffer {
  title: string;
  price: number;
  /** Seller name or registrable domain, used to leave out the suspect site itself. */
  seller: string;
}

export interface OfficialPrice {
  /** Product name in the brand's own list. */
  name: string;
  price: number;
  pctBelow: number;
}

// A type alias (not an interface) so it is assignable to the Json column type.
export type BrandProduct = {
  name: string;
  gtin?: string;
  price?: number;
  /** Official product photo (https URL), used for Google image search. */
  image?: string;
};

/**
 * One line of the brand's product list: "name", "name | GTIN", "name | 49,95" or "name | GTIN | € 49,95",
 * optionally followed by "| https://…/photo.jpg" (an official product photo).
 */
export function parseProductLine(line: string): BrandProduct | undefined {
  const [name, ...rest] = line.split("|").map((x) => x.trim());
  if (!name) return undefined;
  const out: BrandProduct = { name };
  for (const part of rest) {
    if (/^\d{8,14}$/.test(part)) out.gtin = part;
    else if (/^https:\/\/\S+$/i.test(part)) {
      try {
        out.image = new URL(part).toString();
      } catch {
        // not a usable URL: ignored
      }
    }
    else {
      const m = part.replace(/€|eur/gi, "").trim().match(/^(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$|^(\d+)\.(\d{1,2})$/i);
      if (!m) continue;
      const n = m[3] !== undefined ? Number(`${m[3]}.${m[4]}`) : Number(`${(m[1] as string).replace(/\./g, "")}.${m[2] ?? "0"}`);
      if (n > 0) out.price = n;
    }
  }
  return out;
}

/** The brand's own product that best matches a product name, if it has a price. */
export function officialPrice(product: PageProduct, brandProducts: BrandProduct[], brandNames: string[]): OfficialPrice | undefined {
  if (product.price === undefined || product.price <= 0) return undefined;
  const mine = productTokens(product.name, brandNames);
  if (mine.size < 2) return undefined;
  let best: { p: BrandProduct; shared: number; ratio: number } | undefined;
  for (const bp of brandProducts) {
    if (!bp.price) continue;
    const { shared, ratio } = overlap(mine, productTokens(bp.name, brandNames));
    if (shared < 2 || ratio < 0.6) continue;
    if (!best || ratio > best.ratio || (ratio === best.ratio && shared > best.shared)) best = { p: bp, shared, ratio };
  }
  if (!best?.p.price) return undefined;
  return { name: best.p.name, price: best.p.price, pctBelow: Math.round(((best.p.price - product.price) / best.p.price) * 100) };
}

export interface MarketPrice {
  median: number;
  offers: number;
  low: number;
  high: number;
  /** How far the page price is below the median (negative = above). */
  pctBelow: number;
}

/** Minimum number of matching offers before a market price is shown. */
export const MIN_OFFERS = 3;
/** A product at least this far below the market median counts as "far below market". */
export const FAR_BELOW_PCT = 35;

const STOP = new Set([
  "the", "and", "for", "met", "van", "voor", "een", "het", "de", "en", "in", "op", "mit", "und", "der", "die", "das", "les", "des", "pour", "avec",
  "baby", "kids", "kinder", "kinderen", "new", "nieuw", "sale", "korting", "aanbieding", "gratis", "verzending", "stuks", "pack", "set",
]);

/** Words that identify a product, without brand words, filler and separators. */
export function productTokens(name: string, brandNames: string[]): Set<string> {
  const brandWords = new Set(brandNames.flatMap((b) => b.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter(Boolean));
  const words = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !STOP.has(w) && !brandWords.has(w));
  return new Set(words);
}

/** Share of the smaller token set found in the other one. */
function overlap(a: Set<string>, b: Set<string>): { shared: number; ratio: number } {
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  const min = Math.min(a.size, b.size);
  return { shared, ratio: min ? shared / min : 0 };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Market price for one product, or undefined when fewer than MIN_OFFERS similar offers exist. */
export function marketPrice(product: PageProduct, offers: MarketOffer[], brandNames: string[], excludeSellers: string[]): MarketPrice | undefined {
  if (product.price === undefined || product.price <= 0) return undefined;
  const mine = productTokens(product.name, brandNames);
  if (mine.size < 2) return undefined;
  const exclude = excludeSellers.map((s) => s.toLowerCase());
  const prices = offers
    .filter((o) => o.price > 0 && !exclude.some((e) => o.seller.toLowerCase().includes(e)))
    .filter((o) => {
      const { shared, ratio } = overlap(mine, productTokens(o.title, brandNames));
      return shared >= 2 && ratio >= 0.6;
    })
    .map((o) => o.price);
  if (prices.length < MIN_OFFERS) return undefined;
  const med = median(prices);
  return {
    median: round2(med),
    offers: prices.length,
    low: Math.min(...prices),
    high: Math.max(...prices),
    pctBelow: Math.round(((med - product.price) / med) * 100),
  };
}

/**
 * Adds the brand's own price (from its product list) and a market price to each product where available.
 * Returns how many products got at least one reference price.
 */
export function comparePrices(products: PageProduct[], offers: MarketOffer[], brandNames: string[], ownDomain: string, brandProducts: BrandProduct[] = []): number {
  let compared = 0;
  const label = ownDomain.split(".")[0] ?? ownDomain;
  for (const p of products) {
    const m = marketPrice(p, offers, brandNames, [ownDomain, label]);
    const o = officialPrice(p, brandProducts, brandNames);
    if (m) p.market = m;
    else delete p.market;
    if (o) p.official = o;
    else delete p.official;
    if (m || o) compared++;
  }
  return compared;
}

/** How far below the reference a product is: the brand's own price when known, else the market median. */
export const pctBelowReference = (p: PageProduct): number | undefined => p.official?.pctBelow ?? p.market?.pctBelow;

/** Products priced far below the brand's own price or, when that is unknown, the market median. */
export function farBelowMarket(products: PageProduct[] | undefined): PageProduct[] {
  return (products ?? []).filter((p) => (pctBelowReference(p) ?? -1) >= FAR_BELOW_PCT);
}
