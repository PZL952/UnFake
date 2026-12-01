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
  it("reaches the review queue (score 30+) when the domain carries the brand name", () => {
    const a = assessDomainCandidate(cand("fixturetoysbe.com", { httpStatus: 403 }), brand, NOW);
    expect(a.category).toBe("insufficient_evidence");
    expect(a.score).toBe(30);
    expect(a.signals).toContain("site refuses our scanner while the domain carries the brand name");
  });

  it("scores higher with a registration campaign, still capped at 40", () => {
    const a = assessDomainCandidate(cand("fixturetoysbe.com", { httpStatus: 403 }, { clusterHints: ["campaign: 4 lookalikes via Fixture Registrar within 12 months"] }), brand, NOW);
    expect(a.score).toBe(30);
    const young = assessDomainCandidate(cand("fixturetoysbe.com", { error: "connection refused" }, { clusterHints: ["campaign: x"], domain: { resolves: true, a: ["192.0.2.1"], mx: false, registeredAt: "2026-11-20T00:00:00Z" } }), brand, NOW);
    expect(young.score).toBe(40);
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
