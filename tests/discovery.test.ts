import { describe, expect, it } from "vitest";
import { Budget, BudgetExceeded } from "../src/discovery/budget";
import { inspectHtml } from "../src/discovery/inspect";
import { generatePermutations, matchesBrandToken, typoVariants } from "../src/discovery/permutations";
import { assessDomainCandidate } from "../src/discovery/score";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";

// Test fixture brand (clearly fictional).
const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixture Toys",
  domainTokens: ["fixturetoys"],
  officialDomains: ["fixturetoys.com"],
  categoryTerms: ["toys", "speelgoed"],
});

const cand = (over: Partial<Candidate>): Candidate => ({
  id: "x", brandId: brand.id, url: "https://fixturetoys-outlet.shop/", normalizedUrl: "https://fixturetoys-outlet.shop/",
  host: "fixturetoys-outlet.shop", registrableDomain: "fixturetoys-outlet.shop", firstSeen: "", lastSeen: "",
  provenance: [{ source: "permutation_dns", query: "fixturetoys-outlet.shop", at: "", detail: "affix" }], retrieval: "retrieved", ...over,
});
const page = (html: string, finalUrl = "https://fixturetoys-outlet.shop/") => inspectHtml(html, { finalUrl, status: 200, chain: [finalUrl], bytes: html.length }, brand);
const NOW = Date.parse("2026-11-30T00:00:00Z");

describe("permutations", () => {
  it("is deterministic and includes affix + typo variants", () => {
    const a = generatePermutations(["fixturetoys"]);
    expect(a).toEqual(generatePermutations(["fixturetoys"]));
    const d = a.map((p) => p.domain);
    expect(d).toContain("fixturetoys-outlet.shop");
    expect(d).toContain("fixturetoys.nl");
    expect(typoVariants("fixturetoys").has("fixturtoys")).toBe(true);
    expect(d.every((x) => !x.includes("--"))).toBe(true);
  });
  it("matches feed names containing the token", () => {
    expect(matchesBrandToken("fixture-toys-sale.top", ["fixturetoys"])).toBe("fixturetoys");
    expect(matchesBrandToken("toysfixture.com", ["fixturetoys"])).toBeNull();
  });
});

describe("assessment", () => {
  it("flags a young brand-titled shop with discounts as suspected fake webshop", () => {
    const p = page(`<html><title>Fixture Toys Outlet - 70% korting</title><body>Fixture Toys speelgoed <a href="/cart">winkelwagen</a> €12,95 -70%</body></html>`);
    const a = assessDomainCandidate(cand({ page: p, domain: { resolves: true, a: ["1.2.3.4"], mx: false, registeredAt: "2026-11-20T00:00:00Z" } }), brand, NOW);
    expect(a.category).toBe("suspected_fake_webshop");
    expect(a.score).toBeGreaterThanOrEqual(60);
  });
  it("does not accuse an unrelated business with the same name", () => {
    const p = page(`<html><title>Fixture Toys Landscaping</title><meta name="description" content="Garden design"><body>Fixture Toys landscaping since 1990</body></html>`);
    const a = assessDomainCandidate(cand({ page: p, domain: { resolves: true, a: ["1.2.3.4"], mx: true, registeredAt: "2006-01-01T00:00:00Z" } }), brand, NOW);
    expect(a.category).toBe("unrelated_business");
  });
  it("treats redirects to the official site as brand-owned", () => {
    const p = page("<html><title>Fixture Toys</title></html>", "https://fixturetoys.com/nl");
    const a = assessDomainCandidate(cand({ page: p, domain: { resolves: true, a: [], mx: false } }), brand, NOW);
    expect(a.category).toBe("authorized_or_brand_owned");
  });
  it("never reports unretrievable pages as clean", () => {
    const a = assessDomainCandidate(cand({ retrieval: "unavailable", domain: { resolves: true, a: ["1.2.3.4"], mx: false } }), brand, NOW);
    expect(a.category).toBe("insufficient_evidence");
  });
  it("recognises disabled shops as inactive (historical)", () => {
    const p = page("<html><body>This store is unavailable</body></html>");
    const a = assessDomainCandidate(cand({ page: p, domain: { resolves: true, a: ["1.2.3.4"], mx: false } }), brand, NOW);
    expect(a.category).toBe("inactive_or_suspended");
  });
});

describe("budget", () => {
  it("refuses instead of exceeding limits", () => {
    const b = new Budget({ maxPaidRequests: 2, maxAiCalls: 1, maxEstimatedUsd: 1, maxFreeRequests: 10 });
    b.spend("dfs", "paid", 0.4);
    b.spend("dfs", "paid", 0.4);
    expect(() => b.spend("dfs", "paid", 0.1)).toThrow(BudgetExceeded);
    expect(() => b.spend("ai", "ai", 0.3)).toThrow(BudgetExceeded); // would exceed $1 total
  });
});

describe("marketplace listings", () => {
  it("never infers counterfeit from platform alone; replica wording (the seller's own claim) is a suspicion for review", async () => {
    const { assessListing } = await import("../src/discovery/score.js");
    const base = cand({ registrableDomain: "bol.com", host: "www.bol.com", url: "https://www.bol.com/p/1", provenance: [] });
    expect(assessListing({ ...base, title: "Fixture Toys houten trein" }, brand).category).toBe("insufficient_evidence");
    const replica = assessListing({ ...base, title: "Fixture Toys replica trein" }, brand);
    expect(replica.score).toBeGreaterThanOrEqual(50);
    expect(replica.category).toBe("suspected_counterfeit_listing");
  });
});
