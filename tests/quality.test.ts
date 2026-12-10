import { describe, expect, it } from "vitest";
import { clusterHints } from "../src/discovery/cluster";
import { assetFingerprints, inspectHtml } from "../src/discovery/inspect";
import { KNOWN_RETAILERS } from "../src/discovery/retailers";
import { assessDomainCandidate, assessListing } from "../src/discovery/score";
import { planQueries } from "../src/discovery/sources/search";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";

// Fictional brand and fictional domains (fixture-*); only KNOWN_RETAILERS entries are real.
const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixture Toys",
  domainTokens: ["fixturetoys"],
  officialDomains: ["fixturetoys.com"],
  categoryTerms: ["toys", "speelgoed"],
});
const NOW = Date.parse("2026-11-30T00:00:00Z");
const OLD = "2012-01-01T00:00:00Z";

const cand = (domain: string, html: string, registeredAt = OLD): Candidate => {
  const url = `https://www.${domain}/fixture-toys/`;
  return {
    id: domain, brandId: brand.id, url, normalizedUrl: url, host: `www.${domain}`, registrableDomain: domain, firstSeen: "", lastSeen: "",
    provenance: [{ source: "dataforseo_google_organic", query: '"Fixture Toys" sale', at: "" }], retrieval: "retrieved",
    domain: { resolves: true, a: ["192.0.2.10"], mx: true, registeredAt },
    page: inspectHtml(html, { finalUrl: url, status: 200, chain: [url], bytes: html.length }, brand),
  };
};

// A fake-shop kit that renames WordPress directories to random words.
const kitShop = (title: string) => `<html><head><title>${title}</title>
<link rel="stylesheet" href="/zorbaqet/plugins/woo.css"><script src="/vemiqul/js/app.js"></script></head>
<body>Fixture Toys speelgoed <a href="/cart">winkelwagen</a> €9,95
<img src="/zorbaqet/product_images/a.jpg"><img src="/zorbaqet/product_images/b.jpg"></body></html>`;

// A normal shop: WordPress/Shopify paths, external CDN.
const normalShop = `<html><head><title>Fixture Toys | Fixture Retail</title>
<link rel="stylesheet" href="/wp-content/themes/x/style.css"><script src="/cdn/shop/t/1/app.js"></script>
<script src="https://cdn.fixture-cdn.example/zorbaqet/lib.js"></script></head>
<body>Fixture Toys speelgoed <a href="/cart">winkelwagen</a> <a href="/merken">merken</a><img src="/media/catalog/p.jpg"><img src="/logo.png"></body></html>`;

describe("shop-kit fingerprint", () => {
  it("keeps unusual same-site asset directories and ignores common ones and other hosts", () => {
    expect(assetFingerprints(kitShop("x"), "https://fixture-a.example/").sort()).toEqual(["vemiqul", "zorbaqet"]);
    expect(assetFingerprints(normalShop, "https://fixture-b.example/")).toEqual([]);
  });

  it("links sites on different domains that share a kit, without counting the link as fraud by itself", () => {
    const a = cand("fixture-outlet-a.example", kitShop("Sale Fixture Toys"));
    const b = cand("fixture-glunder-b.example", kitShop("Fixture Toys Met Hoge Kortingen"));
    const other = cand("fixture-retail.example", normalShop);
    for (const c of [a, b, other]) c.assessment = assessDomainCandidate(c, brand, NOW);
    const hints = clusterHints([a, b, other]);
    expect(hints.get(a.id)?.join()).toMatch(/shop_kit: .*\/zorbaqet\/.*fixture-glunder-b\.example/);
    expect(hints.get(b.id)?.join()).toMatch(/fixture-outlet-a\.example/);
    expect(hints.has(other.id)).toBe(false);
    // Neither site has fraud evidence of its own: the shared kit is a relationship, not a reason to suspect fraud.
    expect(hints.get(a.id)?.join()).not.toMatch(/related_suspect/);
    a.clusterHints = hints.get(a.id);
    const assessed = assessDomainCandidate(a, brand, NOW);
    expect(assessed.category).not.toBe("suspected_fake_webshop");
    expect(assessed.signals.join()).toMatch(/shop_kit/);
  });

  it("flags a kit site once a related site shows fraud indicators of its own", () => {
    const a = cand("fixture-outlet-a.example", kitShop("Sale Fixture Toys"));
    const young = cand("fixture-glunder-b.example", kitShop("Fixture Toys Met Hoge Kortingen"), "2026-11-20T00:00:00Z");
    for (const c of [a, young]) c.assessment = assessDomainCandidate(c, brand, NOW);
    expect(young.assessment?.dimensions?.fraudEvidence).toBeGreaterThanOrEqual(25);
    const hints = clusterHints([a, young]);
    expect(hints.get(a.id)?.join()).toMatch(/related_suspect: .*fixture-glunder-b\.example/);
    a.clusterHints = hints.get(a.id);
    const assessed = assessDomainCandidate(a, brand, NOW);
    expect(assessed.category).toBe("suspected_fake_webshop");
    expect(assessed.dimensions?.fraudSignals.join()).toMatch(/related_suspect/);
  });

  it("does not link pages on the same domain, or directories shared by many sites (platform convention)", () => {
    expect(clusterHints([cand("fixture-one.example", kitShop("x")), { ...cand("fixture-one.example", kitShop("y")), id: "second" }]).size).toBe(0);
    const many = Array.from({ length: 9 }, (_, i) => cand(`fixture-${i}.example`, kitShop("x")));
    expect(clusterHints(many).size).toBe(0);
  });
});

describe("known retailers", () => {
  const retailer = KNOWN_RETAILERS[0] as string;
  it("keeps established retailers out of the review queue", () => {
    const a = assessDomainCandidate(cand(retailer, normalShop), brand, NOW);
    expect(a).toMatchObject({ category: "potential_legitimate_reseller", score: 5 });
    expect(a.missingEvidence.join()).toMatch(/authorizes/);
  });
  it("matches exact domains only, so look-alikes are not trusted", () => {
    const lookalike = `${retailer.split(".")[0]}outlet.com`;
    const a = assessDomainCandidate(cand(lookalike, kitShop("Sale Fixture Toys"), "2026-07-05T00:00:00Z"), brand, NOW);
    expect(a.category).toBe("suspected_fake_webshop");
  });
});

describe("JavaScript-rendered shops", () => {
  // Shop UI rendered client-side: no cart text, only data attributes and app state in the HTML.
  const jsShop = `<html><head><title>Fixture Toys speelgoed kopen? | Fixture Supplies</title></head>
<body><div id="__next"><button data-header-cart-number="0"></button></div>Fixture Toys
<script id="__NEXT_DATA__" type="application/json">{"config":{"basket":{"maximumItemQuantity":999}}}</script></body></html>`;

  it("detects shop markers that survive without JavaScript", () => {
    expect(cand("fixture-supplies.example", jsShop).page?.shopSignals.length).toBeGreaterThan(0);
  });

  it("treats an established multi-brand store as a reseller below the review threshold, not as impersonation", () => {
    const a = assessDomainCandidate(cand("fixture-supplies.example", jsShop), brand, NOW);
    expect(a.category).toBe("potential_legitimate_reseller");
    expect(a.score).toBeLessThan(30);
  });

  it("keeps a young store in the review queue", () => {
    const a = assessDomainCandidate(cand("fixture-supplies.example", normalShop, "2025-06-01T00:00:00Z"), brand, NOW);
    expect(a.category).toBe("potential_legitimate_reseller");
    expect(a.score).toBeGreaterThanOrEqual(30);
  });
});

describe("coupon and deal sites", () => {
  const coupon = (title: string) => `<html><head><title>${title}</title></head>
<body>Fixture Toys speelgoed kortingscode: 30% korting. Fixture Toys aanbiedingen.</body></html>`;

  it("labels an established coupon site, keeps it (low score) instead of dropping it", () => {
    const a = assessDomainCandidate(cand("fixture-deals.example", coupon("Fixture Toys kortingscode: 30% korting in december")), brand, NOW);
    expect(a.category).toBe("coupon_or_deal_site");
    expect(a.score).toBeLessThan(30);
    expect(a.signals.join()).toMatch(/discount codes/);
  });

  it("does not hide a young domain or a shop-kit site behind the coupon label", () => {
    const young = assessDomainCandidate(cand("fixture-young.example", kitShop("Fixture Toys kortingscode sale"), "2026-11-20T00:00:00Z"), brand, NOW);
    expect(young.category).not.toBe("coupon_or_deal_site");
    const kit = cand("fixture-kit.example", kitShop("Fixture Toys kortingscode sale"));
    kit.clusterHints = ["shop_kit: /zorbaqet/ shared with fixture-other.example", "related_suspect: tied by a shared shop kit to fixture-other.example, which show fraud indicators of their own"];
    expect(assessDomainCandidate(kit, brand, NOW).category).toBe("suspected_fake_webshop");
  });

  it("leaves shops that only mention discounts alone", () => {
    expect(assessDomainCandidate(cand("fixture-sale.example", kitShop("Sale Fixture Toys Met Hoge Kortingen")), brand, NOW).category).not.toBe("coupon_or_deal_site");
  });
});

describe("marketplace listings", () => {
  const listing = (domain: string, title: string): Candidate => {
    const url = `https://nl.${domain}/item/1.html`;
    return { id: url, brandId: brand.id, url, normalizedUrl: url, host: `nl.${domain}`, registrableDomain: domain, firstSeen: "", lastSeen: "", title,
      provenance: [{ source: "dataforseo_google_organic", query: `site:${domain} "Fixture Toys"`, at: "" }], retrieval: "discovered" };
  };
  it("puts branded listings on cross-border marketplaces in the review queue, not ordinary platforms", () => {
    expect(assessListing(listing("aliexpress.com", "Fixture Toys houten speelgoed set"), brand).score).toBeGreaterThanOrEqual(30);
    expect(assessListing(listing("marktplaats.nl", "Fixture Toys houten speelgoed set"), brand).score).toBeLessThan(30);
    expect(assessListing(listing("aliexpress.com", "houten speelgoed set"), brand).score).toBeLessThan(30);
  });
  it("plans one site: search per platform", () => {
    const qs = planQueries(brand, 100).map((q) => q.q);
    expect(qs).toContain('site:aliexpress.com "Fixture Toys"');
    expect(qs).toContain('site:temu.com "Fixture Toys"');
  });
  it("fits the whole plan for three countries in 35 paid tasks (40 minus 5 for Google Ads)", () => {
    expect(planQueries({ ...brand, countries: ["NL", "BE", "DE"] }, 100).length).toBeLessThanOrEqual(35);
  });
  it("plans store-impersonation and scam-report queries per language, plus English", () => {
    const qs = planQueries({ ...brand, countries: ["NL", "DE"] }, 100);
    const text = qs.map((q) => q.q).join("\n");
    expect(text).toMatch(/"Fixture Toys" \("officiële webshop"/);
    expect(text).toMatch(/"Fixture Toys" \(fakeshop OR/);
    expect(text).toMatch(/"Fixture Toys" \(scam OR/);
    expect(qs.filter((q) => q.source === "dataforseo_google_shopping").map((q) => q.language)).toEqual(["nl", "de"]);
  });
});

describe("page markers record the matched text", () => {
  it("stores what the page says, not the pattern (used in ops, AI input and complaint drafts)", () => {
    const html = `<html><head><title>Fixture Toys SALE</title></head><body>Fixture Toys -70% <a href="/cart">Winkelwagen</a> Gratis   verzending</body></html>`;
    const p = inspectHtml(html, { finalUrl: "https://fixture-shop.example/", status: 200, chain: [], bytes: html.length }, brand);
    expect(p.shopSignals).toContain("winkelwagen");
    expect(p.shopSignals).toContain("/cart");
    expect(p.discountSignals).toEqual(expect.arrayContaining(["sale", "-70%", "gratis verzending"]));
    expect([...p.shopSignals, ...p.discountSignals].join(" ")).not.toMatch(/\\[bs]|\(|\?/);
  });
});
