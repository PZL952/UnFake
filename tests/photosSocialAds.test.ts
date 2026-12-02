import { describe, expect, it } from "vitest";
import { inspectHtml } from "../src/discovery/inspect";
import { parseProductLine } from "../src/discovery/priceCheck";
import { assessDomainCandidate, assessListing, linkedDomains, socialHandle } from "../src/discovery/score";
import { adToHit } from "../src/discovery/sources/metaAds";
import { planQueries } from "../src/discovery/sources/search";
import { BrandProfileSchema, type Candidate, type SourceId } from "../src/discovery/types";
import { findingSummaryNl } from "../src/lib/portal";

// Fictional brand, accounts and domains (fixture-*, .example).
const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixture Toys",
  domainTokens: ["fixturetoys"],
  officialDomains: ["fixturetoys.example"],
  categoryTerms: ["speelgoed"],
  products: [
    { name: "Fixture Bunny", image: "https://fixturetoys.example/img/bunny.jpg" },
    { name: "Fixture Bear", image: "https://fixturetoys.example/img/bear.jpg" },
    { name: "Fixture Duck" },
  ],
});
const NOW = Date.parse("2026-12-01T00:00:00Z");

const listing = (url: string, title: string, description = "", source: SourceId = "dataforseo_google_organic"): Candidate => {
  const u = new URL(url);
  return {
    id: url, brandId: brand.id, url, normalizedUrl: url, host: u.hostname, registrableDomain: u.hostname.replace(/^www\./, ""), firstSeen: "", lastSeen: "",
    provenance: [{ source, query: "q", at: "" }], retrieval: "discovered", title, description,
  };
};

const page = (domain: string, html: string, source: SourceId, query = "q"): Candidate => {
  const url = `https://${domain}/product/1`;
  return {
    id: domain, brandId: brand.id, url, normalizedUrl: url, host: domain, registrableDomain: domain, firstSeen: "", lastSeen: "",
    provenance: [{ source, query, at: "" }], retrieval: "retrieved",
    domain: { resolves: true, a: ["192.0.2.10"], mx: true, registeredAt: "2015-01-01T00:00:00Z" },
    page: inspectHtml(html, { finalUrl: url, status: 200, chain: [url], bytes: html.length }, brand),
  };
};

describe("official product photos", () => {
  it("reads a photo URL from a product line", () => {
    expect(parseProductLine("Fixture Bunny | 8712345678906 | 49,95 | https://fixturetoys.example/img/bunny.jpg")).toEqual({
      name: "Fixture Bunny", gtin: "8712345678906", price: 49.95, image: "https://fixturetoys.example/img/bunny.jpg",
    });
    expect(parseProductLine("Fixture Bunny | http://fixturetoys.example/a.jpg")).toEqual({ name: "Fixture Bunny" }); // https only
  });

  it("plans one image search per official photo, ahead of the long tail", () => {
    const qs = planQueries(brand, 100);
    const img = qs.filter((q) => q.source === "dataforseo_search_by_image").map((q) => q.q);
    expect(img).toEqual(["https://fixturetoys.example/img/bunny.jpg", "https://fixturetoys.example/img/bear.jpg"]);
    expect(qs.findIndex((q) => q.source === "dataforseo_search_by_image")).toBeLessThan(qs.findIndex((q) => q.q.startsWith("site:aliexpress.com")));
  });

  it("flags a shop that shows the brand's photo without naming the brand as copied content", () => {
    const html = `<html><head><title>Cuddly rabbit - Fixture Kidsstore</title></head><body>Cuddly rabbit €12,95 <a href="/cart">winkelwagen</a> -60%</body></html>`;
    const a = assessDomainCandidate(page("fixture-kidsstore.example", html, "dataforseo_search_by_image", "https://fixturetoys.example/img/bunny.jpg"), brand, NOW);
    expect(a.category).toBe("suspected_copied_content");
    expect(a.score).toBeGreaterThanOrEqual(30);
    expect(a.signals.join()).toMatch(/official product photos/);
  });

  it("keeps a blog that only shows the photo below the review queue", () => {
    const html = `<html><head><title>Our favourite gifts</title></head><body>A lovely rabbit for babies.</body></html>`;
    const a = assessDomainCandidate(page("fixture-blog.example", html, "dataforseo_search_by_image"), brand, NOW);
    expect(a.score).toBeLessThan(30);
  });

  it("the same page found by a normal search without the photo stays unrelated", () => {
    const html = `<html><head><title>Cuddly rabbit - Fixture Kidsstore</title></head><body>Cuddly rabbit €12,95 <a href="/cart">winkelwagen</a></body></html>`;
    expect(assessDomainCandidate(page("fixture-kidsstore.example", html, "dataforseo_google_organic"), brand, NOW).category).toBe("unrelated_business");
  });
});

describe("social media via public search", () => {
  it("plans a site: query per platform with sale words", () => {
    const qs = planQueries(brand, 100).map((q) => q.q);
    for (const d of ["instagram.com", "facebook.com", "tiktok.com"]) expect(qs.some((q) => q.startsWith(`site:${d} "Fixture Toys" (sale OR`))).toBe(true);
  });

  it("reads the account name from the URL or title", () => {
    expect(socialHandle("https://www.instagram.com/fixturetoys.outlet/")).toBe("fixturetoys.outlet");
    expect(socialHandle("https://www.tiktok.com/@fixture_sale_nl/video/123")).toBe("fixture_sale_nl");
    expect(socialHandle("https://www.instagram.com/p/AbC123/", "Fixture Outlet (@fixturetoys_deals) • Instagram")).toBe("fixturetoys_deals");
    expect(socialHandle("https://www.facebook.com/groups/123/", "Babyspullen")).toBeUndefined();
  });

  it("treats the brand's own handle as the brand's account", () => {
    const a = assessListing(listing("https://www.instagram.com/fixturetoys/", "Fixture Toys (@fixturetoys)"), brand);
    expect(a.category).toBe("authorized_or_brand_owned");
    expect(a.score).toBeLessThan(30);
  });

  it("flags a look-alike sale account that sends people to a shop", () => {
    const a = assessListing(
      listing("https://www.instagram.com/fixturetoys.outlet/", "Fixture Toys Outlet (@fixturetoys.outlet)", "Fixture Toys -70% uitverkoop! Shop via fixture-glunder.shop"),
      brand,
    );
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBeGreaterThanOrEqual(50);
    expect(a.signals.join()).toMatch(/fixture-glunder\.shop/);
  });

  it("keeps an ordinary post by a parent below the review queue", () => {
    const a = assessListing(listing("https://www.instagram.com/p/Xyz/", "Jamie (@fixture_parent_jamie) • Instagram", "Onze dochter is dol op haar Fixture Toys knuffel"), brand);
    expect(a.score).toBeLessThan(30);
  });

  it("finds web domains named in a text", () => {
    expect(linkedDomains("Shop now at WWW.Fixture-Glunder.example or fixture-shop.nl!")).toEqual(["fixture-shop.nl"]);
    expect(linkedDomains("link in bio: shop.fixture-store.com/sale")).toEqual(["fixture-store.com"]);
    expect(linkedDomains("volg @fixturetoys.shop")).toEqual([]);
  });
});

describe("Meta ads shown with evidence", () => {
  it("keeps the ad texts and the page id", () => {
    const hit = adToHit({ id: "9", page_id: "77", page_name: "Fixture Toys Outlet", ad_creative_bodies: ["-70% op alles", "Laatste kans"], ad_creative_link_titles: ["Fixture sale"], publisher_platforms: ["instagram"] }, "Fixture Toys");
    expect(hit.pageId).toBe("77");
    expect(hit.bodies).toEqual(["-70% op alles", "Laatste kans"]);
    expect(hit.linkTitles).toEqual(["Fixture sale"]);
  });

  it("describes ads, social accounts and photo matches in Dutch for the portal", () => {
    const ad = findingSummaryNl({
      url: "https://www.facebook.com/ads/library/?id=9",
      registrable_domain: "facebook.com",
      facts: { ad: { advertiser: "Fixture Toys Outlet", platforms: ["facebook", "instagram"], bodies: ["-70% op alles"], linkTitles: [], linkDomains: [], lastSeen: "" } },
    });
    expect(ad?.kind).toBe("Advertentie van Fixture Toys Outlet op Facebook, Instagram");
    expect(ad?.detail).toContain("-70% op alles");
    expect(ad?.link?.href).toBe("https://www.facebook.com/ads/library/?id=9");
    expect(findingSummaryNl({ url: "https://www.tiktok.com/@fixture_sale/video/1", registrable_domain: "tiktok.com", facts: {} })?.kind).toBe("TikTok-account @fixture_sale");
    expect(findingSummaryNl({ url: "https://fixture-shop.example/p", registrable_domain: "fixture-shop.example", facts: { provenance: [{ source: "dataforseo_search_by_image", query: "x", at: "" }] } })?.kind).toMatch(/productfoto/);
    expect(findingSummaryNl({ url: "https://fixture-shop.example/", registrable_domain: "fixture-shop.example", facts: {} })).toBeUndefined();
  });
});

describe("official photos read from the brand's own site", async () => {
  const { officialProductPhotos, productLinks } = await import("../src/discovery/officialPhotos");
  const { Budget } = await import("../src/discovery/budget");
  const site: Record<string, string> = {
    "https://fixturetoys.example/": `<a href="/products/bunny?variant=1">Bunny</a><a href="/collections/all">All</a><a href="https://fixture-other.example/products/x">x</a><a href="/products/bear">Bear</a><a href="/products/duck">Duck</a>`,
    "https://fixturetoys.example/products/bunny": `<meta property="og:image" content="http://fixturetoys.example/cdn/bunny.jpg?v=1&amp;w=800">`,
    "https://fixturetoys.example/products/bear": `<meta property="og:image" content="https://fixturetoys.example/cdn/logo.svg">`,
    "https://fixturetoys.example/products/duck": `<script type="application/ld+json">{"@type":"Product","name":"Fixture Duck","image":"https://fixturetoys.example/cdn/duck.jpg","offers":{"price":"19.95","priceCurrency":"EUR"}}</script>`,
  };
  const fetch = async (url: string) => (site[url] !== undefined ? { status: 200, finalUrl: url, body: site[url] as string } : { status: 404, finalUrl: url, body: "" });
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 40 });

  it("finds same-site product links only", () => {
    expect(productLinks(site["https://fixturetoys.example/"] as string, "https://fixturetoys.example/", ["fixturetoys.example"])).toEqual([
      "https://fixturetoys.example/products/bunny",
      "https://fixturetoys.example/products/bear",
      "https://fixturetoys.example/products/duck",
    ]);
  });

  it("takes og:image (as https) or the product image, and skips logos", async () => {
    expect(await officialProductPhotos(brand, budget, { fetch })).toEqual(["https://fixturetoys.example/cdn/bunny.jpg?v=1&w=800", "https://fixturetoys.example/cdn/duck.jpg"]);
  });

  it("uses site photos after the photos entered on the brand page", () => {
    const qs = planQueries(brand, 100, ["https://fixturetoys.example/cdn/duck.jpg"]).filter((q) => q.source === "dataforseo_search_by_image").map((q) => q.q);
    expect(qs).toEqual(["https://fixturetoys.example/img/bunny.jpg", "https://fixturetoys.example/img/bear.jpg", "https://fixturetoys.example/cdn/duck.jpg"]);
  });
});

describe("marketplace search pages and scale numbers", async () => {
  const { isPlatformSearchPage, REPLICA_WORDS } = await import("../src/discovery/score");
  it("recognises platform search pages but not listings", () => {
    expect(isPlatformSearchPage("https://he.aliexpress.com/w/wholesale-fixture-toys.html")).toBe(true);
    expect(isPlatformSearchPage("https://www.amazon.nl/s?k=fixture+toys")).toBe(true);
    expect(isPlatformSearchPage("https://www.ebay.com/sch/i.html?_nkw=fixture")).toBe(true);
    expect(isPlatformSearchPage("https://www.marktplaats.nl/q/fixture+toys/")).toBe(true);
    expect(isPlatformSearchPage("https://www.aliexpress.com/item/1005001234567890.html")).toBe(false);
    expect(isPlatformSearchPage("https://www.amazon.nl/Fixture-Toys-Bunny/dp/B0FIXTURE1")).toBe(false);
    expect(isPlatformSearchPage("https://www.bol.com/nl/nl/p/fixture-bunny/9300000000001/")).toBe(false);
  });

  it("scores a search page low even with replica-like words", () => {
    const a = assessListing(listing("https://he.aliexpress.com/w/wholesale-fixture-toys.html", "Fixture Toys Miniature Dollhouse 1:12 - AliExpress"), brand);
    expect(a.score).toBeLessThan(30);
    expect(a.signals.join()).toMatch(/not a single listing/);
  });

  it("does not read the 1:12 scale as a 1:1 copy claim", () => {
    expect(REPLICA_WORDS.test("miniature dollhouse 1:12 scale")).toBe(false);
    expect(REPLICA_WORDS.test("1:1 copy bag")).toBe(true);
    expect(REPLICA_WORDS.test("replica fixture bunny")).toBe(true);
    expect(REPLICA_WORDS.test("copywriting tips")).toBe(false);
  });

  it("still flags a single AliExpress listing that names the brand", () => {
    const a = assessListing(listing("https://www.aliexpress.com/item/1005001234567890.html", "Fixture Toys bunny replica"), brand);
    expect(a.score).toBeGreaterThanOrEqual(30);
  });
});

describe("blocked typo domains", () => {
  const blocked = (domain: string, registeredAt: string): Candidate => ({
    id: domain, brandId: brand.id, url: `https://${domain}/`, normalizedUrl: `https://${domain}/`, host: domain, registrableDomain: domain, firstSeen: "", lastSeen: "",
    provenance: [{ source: "permutation_dns", query: domain, at: "", detail: "typo" }], retrieval: "unavailable",
    domain: { resolves: true, a: ["192.0.2.10"], mx: false, registeredAt },
    page: { finalUrl: `https://${domain}/`, httpStatus: 403, redirectChain: [], bytes: 0, contentHash: "", brandMentions: 0, officialLinks: 0, shopSignals: [], discountSignals: [], parkedSignals: [], inactiveSignals: [], otherBrandsHint: 0, prices: [], imageUrls: [] },
  });
  const short = BrandProfileSchema.parse({ id: "fixture-short", name: "Fixo", domainTokens: ["fixo"], officialDomains: ["fixo.example"] });

  it("gives no boost to a years-old typo of a short name that blocks us", () => {
    expect(assessDomainCandidate(blocked("fixx.example", "2004-01-01T00:00:00Z"), short, NOW).score).toBeLessThan(30);
  });
  it("still flags a young typo of a short name that blocks us", () => {
    expect(assessDomainCandidate(blocked("fixx.example", "2026-10-01T00:00:00Z"), short, NOW).score).toBeGreaterThanOrEqual(30);
  });
  it("still flags an old typo of a long, distinctive name", () => {
    expect(assessDomainCandidate(blocked("fixturetoy.example", "2022-01-01T00:00:00Z"), brand, NOW).score).toBeGreaterThanOrEqual(30);
  });
  it("reads Polish parking pages as parked", () => {
    const html = "<html><head><title>Domena fixturetoys.pl zaparkowana w SEOHOST.pl</title></head><body>Fixture Toys</body></html>";
    expect(inspectHtml(html, { finalUrl: "https://fixturetoys.pl/", status: 200, chain: [], bytes: html.length }, brand).parkedSignals.length).toBeGreaterThan(0);
  });
});
