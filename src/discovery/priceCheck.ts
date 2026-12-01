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

/** Adds a market price to each product where enough similar offers exist. Returns the number compared. */
export function compareWithMarket(products: PageProduct[], offers: MarketOffer[], brandNames: string[], ownDomain: string): number {
  let compared = 0;
  const label = ownDomain.split(".")[0] ?? ownDomain;
  for (const p of products) {
    const m = marketPrice(p, offers, brandNames, [ownDomain, label]);
    if (m) {
      p.market = m;
      compared++;
    } else delete p.market;
  }
  return compared;
}

/** Products priced far below the market median. */
export function farBelowMarket(products: PageProduct[] | undefined): PageProduct[] {
  return (products ?? []).filter((p) => p.market && p.market.pctBelow >= FAR_BELOW_PCT);
}
