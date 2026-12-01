import { describe, expect, it } from "vitest";
import { comparePrices, farBelowMarket, type MarketOffer, parseProductLine, productTokens } from "../src/discovery/priceCheck";
import { assessDomainCandidate } from "../src/discovery/score";
import type { PageProduct } from "../src/discovery/shopFacts";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";

// Fictional brand, products, sellers and domains.
const BRAND = ["Fixture Brand"];
const product = (name: string, price: number): PageProduct => ({ name, price, currency: "EUR", mentionsBrand: true, via: "card" });
const offers: MarketOffer[] = [
  { title: "Fixture Brand Boxkleed Baby Bunny beige 80x100", price: 49.95, seller: "Fixture Babywinkel fixture-babywinkel.example" },
  { title: "Boxkleed Baby Bunny - Beige | Fixture Brand", price: 47.5, seller: "fixture-kids.example" },
  { title: "Fixture Brand boxkleed baby bunny", price: 52, seller: "Fixture Warenhuis" },
  { title: "Fixture Brand Boxkleed Baby Bunny beige", price: 19.99, seller: "fixture-glunder.example" },
  { title: "Fixture Brand Loopfiets Roze", price: 89, seller: "fixture-kids.example" },
];

describe("market price from offers in the same scan", () => {
  it("tokenizes without brand words, filler or accents", () => {
    expect([...productTokens("Fixture Brand Boxkleden|Decoratie^Boxkleed – Beige – Baby Bunny", BRAND)]).toEqual(["boxkleden", "decoratie", "boxkleed", "beige", "bunny"]);
  });

  it("uses the median of similar offers, leaves out the suspect site, and needs at least 3 offers", () => {
    const ps = [product("Fixture Brand Boxkleden|Decoratie^Boxkleed – Beige – Baby Bunny", 28.69), product("Fixture Brand Loopfiets Roze", 39)];
    expect(comparePrices(ps, offers, BRAND, "fixture-glunder.example")).toBe(1);
    expect(ps[0]?.market).toEqual({ median: 49.95, offers: 3, low: 47.5, high: 52, pctBelow: 43 });
    expect(ps[1]?.market).toBeUndefined();
    expect(farBelowMarket(ps).map((p) => p.price)).toEqual([28.69]);
  });

  it("does not match unrelated products that share one word", () => {
    const ps = [product("Fixture Brand Knuffel Bunny", 10)];
    expect(comparePrices(ps, offers, BRAND, "fixture-other.example")).toBe(0);
  });
});

describe("brand's own price list", () => {
  it("parses product lines with optional GTIN and price", () => {
    expect(parseProductLine("Boxkleed Baby Bunny")).toEqual({ name: "Boxkleed Baby Bunny" });
    expect(parseProductLine("Boxkleed Baby Bunny | 8712345678906")).toEqual({ name: "Boxkleed Baby Bunny", gtin: "8712345678906" });
    expect(parseProductLine("Boxkleed Baby Bunny | 49,95")).toEqual({ name: "Boxkleed Baby Bunny", price: 49.95 });
    expect(parseProductLine("Loopfiets, roze | 8712345678913 | € 1.299,00")).toEqual({ name: "Loopfiets, roze", gtin: "8712345678913", price: 1299 });
    expect(parseProductLine("Speelkleed | 59.5")).toEqual({ name: "Speelkleed", price: 59.5 });
    expect(parseProductLine("Speelkleed | onbekend")).toEqual({ name: "Speelkleed" });
    expect(parseProductLine("  ")).toBeUndefined();
  });

  it("uses the best-matching product from the brand's list as the reference, before the market price", () => {
    const list = [
      { name: "Boxkleed Baby Bunny", price: 54.95 },
      { name: "Boxkleed Little Farm", price: 54.95 },
      { name: "Loopfiets roze", price: 89 },
    ];
    const ps = [product("Fixture Brand Boxkleden|Decoratie^Boxkleed – Beige – Baby Bunny", 28.69), product("Fixture Brand Loopfiets Roze", 79)];
    expect(comparePrices(ps, offers, BRAND, "fixture-glunder.example", list)).toBe(2);
    expect(ps[0]?.official).toEqual({ name: "Boxkleed Baby Bunny", price: 54.95, pctBelow: 48 });
    expect(ps[0]?.market?.pctBelow).toBe(43);
    expect(ps[1]?.official).toEqual({ name: "Loopfiets roze", price: 89, pctBelow: 11 });
    expect(farBelowMarket(ps).map((p) => p.price)).toEqual([28.69]);
  });
});

describe("score signal", () => {
  const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Brand", domainTokens: ["fixturebrand"], officialDomains: ["fixturebrand.example"] });
  const cand = (products: PageProduct[]): Candidate => ({
    id: "x", brandId: brand.id, url: "https://fixture-glunder.example/", normalizedUrl: "https://fixture-glunder.example/", host: "fixture-glunder.example",
    registrableDomain: "fixture-glunder.example", firstSeen: "", lastSeen: "", provenance: [], retrieval: "retrieved",
    domain: { resolves: true, a: ["192.0.2.10"], mx: false, registeredAt: "2026-10-01T00:00:00Z" },
    page: {
      finalUrl: "https://fixture-glunder.example/", httpStatus: 200, redirectChain: [], bytes: 1, contentHash: "", title: "Fixture Brand sale", brandMentions: 5,
      officialLinks: 0, shopSignals: ["cart"], discountSignals: [], parkedSignals: [], otherBrandsHint: 0, prices: [], imageUrls: [], inactiveSignals: [], products,
    },
  });
  const cheap = (pct: number): PageProduct => ({ ...product("Fixture Brand A", 10), market: { median: 20, offers: 3, low: 18, high: 22, pctBelow: pct } });

  it("adds points when products are far below the market price", () => {
    const base = assessDomainCandidate(cand([cheap(10), cheap(10)]), brand);
    const far = assessDomainCandidate(cand([cheap(50), cheap(40)]), brand);
    expect(far.score - base.score).toBe(15);
    expect(far.signals.join(" ")).toContain("2 product(s) at least 35% below the market price (up to 50%)");
    expect(base.signals.join(" ")).not.toContain("below the market price");
  });
});
