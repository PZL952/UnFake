import { describe, expect, it } from "vitest";
import { assessDomainCandidate } from "../src/discovery/score";
import { BrandProfileSchema, type Candidate, type PageFacts } from "../src/discovery/types";
import { needsRenderedCheck } from "../src/ops/urlscanFinding";

const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Toys", domainTokens: ["fixturetoys"], officialDomains: ["fixturetoys.com"] });
const NOW = Date.parse("2026-12-01T00:00:00Z");
const blank: PageFacts = { finalUrl: "", httpStatus: 0, redirectChain: [], bytes: 0, contentHash: "", brandMentions: 0, officialLinks: 0, shopSignals: [], discountSignals: [], parkedSignals: [], otherBrandsHint: 0, prices: [], imageUrls: [], inactiveSignals: [] };
const cand = (domain: string, page: Partial<PageFacts>, over: Partial<Candidate> = {}): Candidate => ({
  id: "x", brandId: brand.id, url: `https://${domain}/`, normalizedUrl: `https://${domain}/`, host: domain, registrableDomain: domain, firstSeen: "", lastSeen: "",
  provenance: [{ source: "permutation_dns", query: domain, at: "" }], retrieval: "unavailable",
  domain: { resolves: true, a: ["192.0.2.1"], mx: false, registeredAt: "2025-12-20T00:00:00Z" }, page: { ...blank, ...page }, ...over,
});

describe("lookalike that refuses our scanner", () => {
  it("keeps a brand-named domain that only refuses us on the watchlist (25), not in the review queue", () => {
    const a = assessDomainCandidate(cand("fixturetoysbe.com", { httpStatus: 403 }), brand, NOW);
    expect(a.category).toBe("insufficient_evidence");
    expect(a.score).toBe(25);
    expect(a.signals).toContain("site refuses our scanner while the domain carries the brand name (content unseen: watchlist)");
    expect(assessDomainCandidate(cand("fixturetoysbe.com", { httpStatus: 406 }), brand, NOW).score).toBe(25);
  });

  it("stays on the watchlist (max 29) on name and registration signals alone, unless the domain is new", () => {
    const a = assessDomainCandidate(cand("fixturetoysbe.com", { httpStatus: 403 }, { clusterHints: ["campaign: 4 lookalikes via Fixture Registrar within 12 months"] }), brand, NOW);
    expect(a.score).toBe(29);
    expect(a.signals.join()).toMatch(/content unseen: watchlist/);
    expect(assessDomainCandidate(cand("fixturetoys-sale.com", { httpStatus: 403 }), brand, NOW).score).toBe(29);
    const young = assessDomainCandidate(cand("fixturetoysbe.com", { error: "connection refused" }, { clusterHints: ["campaign: x"], domain: { resolves: true, a: ["192.0.2.1"], mx: false, registeredAt: "2026-11-20T00:00:00Z" } }), brand, NOW);
    // Urgency, not evidence: a brand-named domain registered weeks ago that hides its content is checked first.
    expect(young.score).toBe(40);
    expect(young.category).toBe("insufficient_evidence");
    expect(young.signals.join()).toMatch(/check it first/);
  });

  it("does not lift unrelated domains, 404s, TLS errors or the brand's own portfolio", () => {
    expect(assessDomainCandidate(cand("some-shop.example", { httpStatus: 403 }), brand, NOW).score).toBeLessThan(30);
    expect(assessDomainCandidate(cand("fixturetoysbe.com", { httpStatus: 404 }), brand, NOW).score).toBeLessThan(30);
    expect(assessDomainCandidate(cand("fixturetoysbe.com", { error: "tls: CERT_HAS_EXPIRED" }), brand, NOW).score).toBeLessThan(30);
    expect(assessDomainCandidate(cand("fixturetoysbe.com", { httpStatus: 403 }, { clusterHints: ["brand_portfolio: same registrant as official"] }), brand, NOW).score).toBeLessThan(30);
  });
});

describe("which findings get the urlscan check", () => {
  const facts = { domain: { resolves: true, a: ["192.0.2.1"], mx: false }, page: { httpStatus: 403 } };
  it("only new or watched blocked findings that were not checked yet", () => {
    expect(needsRenderedCheck({ category: "insufficient_evidence", facts, review_status: "new" })).toBe(true);
    expect(needsRenderedCheck({ category: "insufficient_evidence", facts, review_status: "watch" })).toBe(true);
    expect(needsRenderedCheck({ category: "suspected_fake_webshop", facts, review_status: "new" })).toBe(false);
    expect(needsRenderedCheck({ category: "insufficient_evidence", facts, review_status: "dismissed" })).toBe(false);
    expect(needsRenderedCheck({ category: "insufficient_evidence", facts: { ...facts, urlscan: { uuid: "u", resultUrl: "", checkedAt: "" } }, review_status: "new" })).toBe(false);
    expect(needsRenderedCheck({ category: "insufficient_evidence", facts: { ...facts, domain: { resolves: false, a: [], mx: false } }, review_status: "new" })).toBe(false);
  });
});

describe("for-sale banners in other languages", () => {
  it("recognises German, French and Dutch domain-sale banners as parked signals", async () => {
    const { inspectHtml } = await import("../src/discovery/inspect");
    const read = (html: string) => inspectHtml(html, { finalUrl: "https://fixturetoys.example/", status: 200, chain: [], bytes: html.length }, brand).parkedSignals;
    expect(read("<html><body>Fixture Toys Kleidung Spielzeug <div>Domain fixturetoys.example kaufen?</div></body></html>").length).toBeGreaterThan(0);
    expect(read("<html><body>Ce domaine est à vendre</body></html>").length).toBeGreaterThan(0);
    expect(read("<html><body>Domeinnaam fixturetoys.example kopen</body></html>").length).toBeGreaterThan(0);
    expect(read("<html><body>Fixture Toys Spielzeug kaufen im Shop</body></html>")).toEqual([]);
  });
});
