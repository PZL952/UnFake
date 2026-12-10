import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { domainMarket } from "../src/discovery/evidence";
import { inspectHtml } from "../src/discovery/inspect";
import { fetchOrder, inspectionRank, reassessCandidates } from "../src/discovery/pipeline";
import { assessDomainCandidate, assessListing } from "../src/discovery/score";
import { type BrandProfile, BrandProfileSchema, type Candidate } from "../src/discovery/types";

// Real candidates from benchmark scans of research brands (not customers), facts only; see the file's _about.
const fixture = JSON.parse(readFileSync(new URL("./fixtures/regression-2026-12-10.json", import.meta.url), "utf8")) as Record<
  string,
  { brand: BrandProfile; candidates: Candidate[] }
>;
const labels = JSON.parse(readFileSync(new URL("../docs/benchmark/labels.json", import.meta.url), "utf8")) as Record<string, { labels: Record<string, string> }>;

const run = (id: string, extra: Partial<BrandProfile> = {}) => {
  const f = fixture[id] as { brand: BrandProfile; candidates: Candidate[] };
  const brand = BrandProfileSchema.parse({ ...f.brand, officialSocial: f.brand.officialSocial ?? [], ...extra });
  return reassessCandidates(structuredClone(f.candidates), brand).filter((c) => c.retrieval === "retrieved" || c.assessment?.category !== "insufficient_evidence" || (c.assessment?.score ?? 0) > 0);
};
const label = (brand: string, c: Candidate) => labels[brand]?.labels[c.registrableDomain];

describe("regression 2026-12-10: retailers and distributors are not fake webshops", () => {
  for (const id of ["bugaboo", "secrid"]) {
    it(`${id}: no hand-checked legitimate site is a suspected fake webshop or in the review queue`, () => {
      const legit = run(id).filter((c) => ["legit", "false_positive"].includes(label(id, c) ?? ""));
      expect(legit.length).toBeGreaterThan(id === "bugaboo" ? 8 : 1);
      for (const c of legit) {
        expect(c.assessment?.category, c.url).not.toBe("suspected_fake_webshop");
        expect(c.assessment?.score, c.url).toBeLessThan(30);
      }
    });
  }

  it("records shared tracking ids between a retailer's country sites as a relationship, not as fraud", () => {
    const nl = run("bugaboo").find((c) => c.registrableDomain === "kindermaxx.nl" && c.retrieval === "retrieved");
    expect(nl?.clusterHints?.join()).toMatch(/same_operator: .*kindermaxx\.de/);
    expect(nl?.clusterHints?.join()).toMatch(/sister_sites: .*kindermaxx\.de/);
    expect(nl?.clusterHints?.join()).not.toMatch(/related_suspect/);
    expect(nl?.assessment?.dimensions?.fraudEvidence).toBe(0);
    expect(nl?.assessment?.dimensions?.legitimacy).toBeGreaterThanOrEqual(25);
    expect(nl?.assessment?.category).toBe("potential_legitimate_reseller");
  });

  it("treats a long-standing brand-named shop without fraud indicators as a probable distributor, authorization unknown", () => {
    const pl = run("bugaboo", { officialMarkets: ["nl", "be", "de", "uk", "us"] }).filter((c) => c.registrableDomain === "bugaboo.pl" && c.retrieval === "retrieved");
    expect(pl.length).toBeGreaterThan(0);
    for (const c of pl) {
      expect(c.assessment?.category).toBe("potential_legitimate_reseller");
      expect(c.assessment?.dimensions?.authorization).toBe("unknown");
      expect(c.assessment?.dimensions?.legitimacySignals.join()).toMatch(/no own shop for PL/);
      expect(c.assessment?.missingEvidence.join()).toMatch(/distributor/);
    }
  });

  it("puts new brand-named domains that hide their content at the top of the review queue, as unseen", () => {
    for (const d of ["bugaboonl.com", "bugaboobe.com"]) {
      const c = run("bugaboo").find((x) => x.registrableDomain === d);
      expect(c?.assessment?.score, d).toBeGreaterThanOrEqual(30);
      expect(c?.assessment?.category).toBe("insufficient_evidence");
      expect(c?.assessment?.signals.join()).toMatch(/check it first/);
    }
  });

  it("keeps every hand-confirmed Loop fake shop in the review queue", () => {
    const confirmed = run("loop-earplugs").filter((c) => label("loop-earplugs", c) === "confirmed_threat");
    expect(confirmed.length).toBe(5);
    for (const c of confirmed) expect(c.assessment?.score, c.url).toBeGreaterThanOrEqual(30);
    expect(confirmed.filter((c) => c.assessment?.category === "suspected_fake_webshop").length).toBe(3);
  });
});

// Fictional brand and domains from here on.
const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixturepram",
  domainTokens: ["fixturepram"],
  officialDomains: ["fixturepram.com"],
  categoryTerms: ["stroller", "kinderwagen"],
  officialMarkets: ["nl", "be", "de"],
});
const NOW = Date.parse("2026-12-10T00:00:00Z");
const shopHtml = (title: string) =>
  `<html><head><title>${title}</title></head><body>Fixturepram stroller kinderwagen Fixturepram <a href="/cart">cart</a> add to cart checkout sale -30%</body></html>`;
const site = (domain: string, title: string, domainFacts: Partial<NonNullable<Candidate["domain"]>> = {}): Candidate => {
  const url = `https://${domain}/`;
  return {
    id: domain, brandId: brand.id, url, normalizedUrl: url, host: domain, registrableDomain: domain, firstSeen: "", lastSeen: "",
    provenance: [{ source: "dataforseo_google_organic", query: "Fixturepram", at: "" }], retrieval: "retrieved",
    domain: { resolves: true, a: ["192.0.2.10"], mx: true, ...domainFacts },
    page: inspectHtml(shopHtml(title), { finalUrl: url, status: 200, chain: [url], bytes: 100 }, brand),
  };
};

describe("dimensions: brand use, fraud evidence and legitimacy kept apart", () => {
  it("a brand-named regional shop with years of history and a sale is a probable distributor", () => {
    const a = assessDomainCandidate(site("fixturepramarabia.ae", "Fixturepram | Official store GCC", { archivedSnapshot: { url: "", timestamp: "20190101000000" } }), brand, NOW);
    expect(a.category).toBe("potential_legitimate_reseller");
    expect(a.score).toBeLessThan(30);
    expect(a.dimensions?.brandRelevance).toBeGreaterThanOrEqual(70);
    expect(a.dimensions?.legitimacySignals.join()).toMatch(/no own shop for AE/);
  });

  it("the same shop registered weeks ago is a suspected fake webshop", () => {
    const a = assessDomainCandidate(site("fixturepramarabia.ae", "Fixturepram | Official store GCC", { registeredAt: "2026-11-20T00:00:00Z" }), brand, NOW);
    expect(a.category).toBe("suspected_fake_webshop");
    expect(a.dimensions?.fraudSignals.join()).toMatch(/registered \d+ days ago/);
  });

  it("an expired domain re-registered recently gets no credit for the previous owner's archive history", () => {
    const a = assessDomainCandidate(site("fixturepram-kids.com", "Fixturepram outlet", { registeredAt: "2026-10-01T00:00:00Z", archivedSnapshot: { url: "", timestamp: "20050101000000" } }), brand, NOW);
    expect(a.dimensions?.legitimacy).toBe(0);
    expect(a.category).toBe("suspected_fake_webshop");
  });

  it("knows which country a domain is for", () => {
    expect(domainMarket("fixturepram.pl", brand)).toBe("pl");
    expect(domainMarket("fixturepramhk.com", brand)).toBe("hk");
    expect(domainMarket("fixturepram-nl.com", brand)).toBe("nl");
    expect(domainMarket("fixturepram.io", brand)).toBeUndefined();
    expect(domainMarket("fixturepramshop.com", brand)).toBeUndefined();
  });
});

describe("marketplace listing kinds", () => {
  const listing = (url: string, title: string): Candidate => ({
    id: url, brandId: brand.id, url, normalizedUrl: url, host: new URL(url).hostname, registrableDomain: new URL(url).hostname.replace(/^(www|nl)\./, ""),
    firstSeen: "", lastSeen: "", provenance: [{ source: "dataforseo_google_organic", query: "Fixturepram", at: "" }], retrieval: "not_inspected", title,
  });
  it("separates compatible accessories, second-hand resale, counterfeit wording and branded offers", () => {
    const acc = assessListing(listing("https://www.dhgate.com/goods/1.html", "Rain cover for Fixturepram Fox stroller"), brand);
    expect(acc).toMatchObject({ category: "compatible_accessory" });
    expect(acc.dimensions?.listingKind).toBe("compatible_accessory");
    const used = assessListing(listing("https://www.marktplaats.nl/v/1", "Fixturepram kinderwagen compleet"), brand);
    expect(used.category).toBe("secondhand_resale");
    const fake = assessListing(listing("https://www.aliexpress.com/item/1.html", "Fixturepram stroller replica 1:1"), brand);
    expect(fake.category).toBe("suspected_counterfeit_listing");
    expect(fake.dimensions?.listingKind).toBe("counterfeit_branded");
    expect(fake.dimensions?.fraudEvidence).toBeGreaterThanOrEqual(50);
    const branded = assessListing(listing("https://www.amazon.nl/dp/1", "Fixturepram kinderwagen"), brand);
    expect(branded.dimensions?.listingKind).toBe("branded_offer");
    // The brand's own accessory for its own product is a branded offer, not a third-party part.
    expect(assessListing(listing("https://www.amazon.nl/dp/2", "Fixturepram footmuff for Fixturepram Fox"), brand).category).not.toBe("compatible_accessory");
  });
});

describe("inspection order", () => {
  it("fetches one page per domain first, brand-named hosts first, so new domains are not crowded out", () => {
    const page = (url: string, title = "x"): Candidate => {
      const u = new URL(url);
      return { id: url, brandId: brand.id, url, normalizedUrl: url, host: u.hostname, registrableDomain: u.hostname.replace(/^www\./, ""), firstSeen: "", lastSeen: "2026-12-10", provenance: [], retrieval: "not_inspected", title };
    };
    const retailer = Array.from({ length: 5 }, (_, i) => page(`https://www.fixture-retail.example/p/${i}`, "Fixturepram Fox"));
    const others = [page("https://fixturepram-sale.example/"), page("https://www.fixture-blog.example/review", "Fixturepram review"), page("https://www.fixture-other.example/x")];
    const rank = (c: Candidate) => inspectionRank(c, brand, new Set(), new Set());
    const order = fetchOrder([...retailer, ...others], rank).map((c) => c.registrableDomain);
    expect(order[0]).toBe("fixturepram-sale.example");
    expect(new Set(order.slice(0, 4)).size).toBe(4);
    // Domains read before as ordinary businesses wait behind unknown ones.
    const settled = (c: Candidate) => inspectionRank(c, brand, new Set(), new Set(["fixture-retail.example"]));
    expect(fetchOrder([...retailer, ...others], settled).slice(0, 3).map((c) => c.registrableDomain)).not.toContain("fixture-retail.example");
  });
});
