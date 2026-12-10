import { describe, expect, it } from "vitest";
import { inspectHtml } from "../src/discovery/inspect";
import { registrableDomain } from "../src/discovery/normalize";
import { photoCheckSummary } from "../src/discovery/pipeline";
import { assessDomainCandidate } from "../src/discovery/score";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";
import { allPages } from "../src/ops/mapping";

// Regressions from the 2026-12-09 production scan report. Brand, sites and photos are fictional (fixture-*), except
// the marketplace host in the domain test, which is the real case that went wrong.
const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Toys", domainTokens: ["fixturetoys"], officialDomains: ["fixturetoys.com"], categoryTerms: ["toys"] });
const NOW = Date.parse("2026-12-09T00:00:00Z");

const cand = (domain: string, html: string, registeredAt: string, clusterHints?: string[]): Candidate => {
  const url = `https://www.${domain}/coupons/fixture-toys`;
  return {
    id: domain, brandId: brand.id, url, normalizedUrl: url, host: `www.${domain}`, registrableDomain: domain, firstSeen: "", lastSeen: "",
    provenance: [{ source: "dataforseo_google_organic", query: '"Fixture Toys" outlet', at: "" }], retrieval: "retrieved",
    domain: { resolves: true, a: ["192.0.2.10"], mx: true, registeredAt },
    page: inspectHtml(html, { finalUrl: url, status: 200, chain: [url], bytes: html.length }, brand),
    clusterHints,
  };
};
// A magazine's coupon section: brand in the title, shop words from the affiliate widgets, a coupon-section asset path.
const couponPage = (title: string) => `<html><head><title>${title}</title><script src="/coupon-element/app.js"></script>
<script src="https://cdn.shopify.com/x.js"></script></head><body>Fixture Toys toys. Fixture Toys discount: 25% off, sale, black friday.
<a href="/cart">add to cart</a> <a href="/checkout">checkout</a></body></html>`;

describe("coupon pages of long-established publishers", () => {
  it("labels an English 'Discount Codes' page of a 30-year-old site as a coupon site, also when it shares a coupon kit", () => {
    const shared = ["shop_kit: same unusual asset path (/coupon-element/) as fixture-magazine-b.example"];
    const a = assessDomainCandidate(cand("fixture-magazine-a.example", couponPage("Fixture Toys Discount Codes: 25% Off | Fixture Magazine"), "1992-11-20T00:00:00Z", shared), brand, NOW);
    expect(a.category).toBe("coupon_or_deal_site");
    expect(a.score).toBeLessThan(30);
  });

  it("still flags a young site, or one tied by a shop kit to a suspect site", () => {
    const shared = ["shop_kit: same unusual asset path (/coupon-element/) as fixture-other.example"];
    const young = assessDomainCandidate(cand("fixture-young.example", couponPage("Fixture Toys Discount Codes sale"), "2026-11-01T00:00:00Z", shared), brand, NOW);
    expect(young.category).not.toBe("coupon_or_deal_site");
    // A shared kit is a relationship: it counts only through a related site with fraud indicators of its own.
    const fiveYears = assessDomainCandidate(cand("fixture-kit.example", couponPage("Fixture Toys Discount Codes sale"), "2021-06-01T00:00:00Z", shared), brand, NOW);
    expect(fiveYears.category).toBe("coupon_or_deal_site");
    const related = [...shared, "related_suspect: tied by a shared shop kit to fixture-other.example, which show fraud indicators of their own"];
    const relatedFive = assessDomainCandidate(cand("fixture-kit.example", couponPage("Fixture Toys Discount Codes sale"), "2021-06-01T00:00:00Z", related), brand, NOW);
    expect(relatedFive.category).toBe("suspected_fake_webshop");
  });
});

describe("registrable domain", () => {
  it("keeps the marketplace name for hosts under com.be, which the Public Suffix List does not list", () => {
    expect(registrableDomain("https://www.amazon.com.be/dp/B000")).toBe("amazon.com.be");
    expect(registrableDomain("amazon.com.be")).toBe("amazon.com.be");
    expect(registrableDomain("shop.fixture.co.uk")).toBe("fixture.co.uk");
    expect(registrableDomain("com.be")).toBe("com.be");
  });
});

describe("photo check metric", () => {
  it("counts every check once, so the outcomes add up to the number checked", () => {
    const verdicts = { "modified_copy (provider image)": 39, "near_duplicate (provider image)": 15, "no match (provider image)": 174, unverifiable: 48, no_copy: 5, near_duplicate: 5, modified_copy: 2 };
    const s = photoCheckSummary(228, 60, 0, verdicts);
    expect(s).toMatch(/^288 checked/);
    expect(Object.values(verdicts).reduce((a, b) => a + b, 0)).toBe(288);
    expect(photoCheckSummary(10, 5, 3, { no_copy: 12 })).toMatch(/^12 checked/);
  });
});

describe("reading all findings for the report", () => {
  it("reads past the API's 1,000-row cap in pages", async () => {
    const rows = Array.from({ length: 2384 }, (_, i) => i);
    const asked: [number, number][] = [];
    const got = await allPages(async (from, to) => {
      asked.push([from, to]);
      return { data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null };
    });
    expect(got).toHaveLength(2384);
    expect(asked).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("fails loudly on an error instead of returning a partial report", async () => {
    await expect(allPages(async () => ({ data: null, error: { message: "fixture failure" } }))).rejects.toThrow("fixture failure");
  });
});
