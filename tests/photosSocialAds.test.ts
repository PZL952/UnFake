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
    expect(qs.findIndex((q) => q.source === "dataforseo_search_by_image")).toBeLessThan(qs.findIndex((q) => q.q.includes("site:aliexpress.com")));
  });

  it("flags a shop that shows the brand's photo (verified on the page) without naming the brand as copied content", () => {
    const html = `<html><head><title>Cuddly rabbit - Fixture Kidsstore</title></head><body>Cuddly rabbit €12,95 <a href="/cart">winkelwagen</a> -60%</body></html>`;
    const c = page("fixture-kidsstore.example", html, "dataforseo_search_by_image", "https://fixturetoys.example/img/bunny.jpg");
    c.photoCheck = { matched: true, bestDistance: 3, compared: 2, checkedAt: "" };
    const a = assessDomainCandidate(c, brand, NOW);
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
  it("keeps a young typo of a short name that blocks us on the watchlist", () => {
    expect(assessDomainCandidate(blocked("fixx.example", "2026-10-01T00:00:00Z"), short, NOW).score).toBe(29);
  });
  it("still keeps an old typo of a long, distinctive name on the watchlist", () => {
    expect(assessDomainCandidate(blocked("fixturetoy.example", "2022-01-01T00:00:00Z"), brand, NOW).score).toBeGreaterThanOrEqual(25);
  });
  it("reads Polish parking pages as parked", () => {
    const html = "<html><head><title>Domena fixturetoys.pl zaparkowana w SEOHOST.pl</title></head><body>Fixture Toys</body></html>";
    expect(inspectHtml(html, { finalUrl: "https://fixturetoys.pl/", status: 200, chain: [], bytes: html.length }, brand).parkedSignals.length).toBeGreaterThan(0);
  });
});

describe("paid-search review (7 research brands, 2026-12-02)", async () => {
  const { isMarketplaceNonListing, isPlatformSearchPage } = await import("../src/discovery/score");

  it("treats blogs, guides and keyword pages on AliExpress, Alibaba, DHgate and Wish as non-listings", () => {
    expect(isMarketplaceNonListing("https://spanish.alibaba.com/g/fixture-toys.html", "alibaba.com")).toBe(true);
    expect(isMarketplaceNonListing("https://www.alibaba.com/pla/Fixture-Jar_1601.html", "alibaba.com")).toBe(true);
    expect(isMarketplaceNonListing("https://tech.dhgate.com/fixture-toys-vs-other-toys/", "dhgate.com")).toBe(true);
    expect(isMarketplaceNonListing("https://www.dhgate.com/blog/best-fixture-toys/", "dhgate.com")).toBe(true);
    expect(isMarketplaceNonListing("https://uk.dhgate.com/fixture-toys-uk.html", "dhgate.com")).toBe(true);
    expect(isMarketplaceNonListing("https://dutch.alibaba.com/product-detail/Fixture-Bunny_1601.html", "alibaba.com")).toBe(false);
    expect(isMarketplaceNonListing("https://in.dhgate.com/product/fixture-bunny/1133.html", "dhgate.com")).toBe(false);
    expect(isMarketplaceNonListing("https://www.dhgate.com/goods/994000737.html", "dhgate.com")).toBe(false);
    expect(isMarketplaceNonListing("https://www.wish.com/ja/product/fixture-bunny-5fe", "wish.com")).toBe(false);
    expect(isMarketplaceNonListing("https://www.amazon.nl/fixture/dp/B0FIXTURE1", "amazon.nl")).toBe(false);
    const a = assessListing(listing("https://tech.dhgate.com/fixture-toys-decoded/", "Fixture Toys, Decoded"), brand);
    expect(a.score).toBeLessThan(30);
  });

  it("does not count a brand name that is only in Google's snippet of a marketplace listing", () => {
    const a = assessListing(
      listing("https://dutch.alibaba.com/product-detail/Memory-Foam-Pillow_1601.html", "Memory foam kussen op maat", "Fixture Toys speelgoed kussen wholesale"),
      brand,
    );
    expect(a.score).toBeLessThan(30);
    expect(a.signals.join()).toMatch(/only in the search snippet/);
  });

  it("gives no cross-border boost to a listing that names the brand for another kind of product", () => {
    const a = assessListing(listing("https://www.dhgate.com/goods/1.html", "Solo Seat Spring for Fixture Toys Motorcycle"), brand);
    expect(a.score).toBeLessThan(30);
    // "… for Fixture Toys Motorcycle" names the brand to say what the part fits: a compatible accessory.
    expect(a.category).toBe("compatible_accessory");
    const onTopic = assessListing(listing("https://www.dhgate.com/goods/2.html", "Fixture Toys speelgoed konijn"), brand);
    expect(onTopic.score).toBeGreaterThanOrEqual(30);
  });

  it("ignores copy wording in a sponsored listing for another brand", () => {
    const a = assessListing(listing("https://www.amazon.nl/sspa/click?ie=UTF8", "Fixturo Kids Interactief Kopie Knuffel", "", "dataforseo_amazon"), brand);
    expect(a.score).toBeLessThan(30);
    expect(a.signals.join()).not.toMatch(/replica/);
  });

  it("keeps sale, sample-sale and discount-code posts below the review queue", () => {
    const sample = assessListing(listing("https://www.tiktok.com/@fixture_parent/video/1", "Fixture Toys Sample Sale: mijn shoplog", "Tot 70% korting op Fixture Toys speelgoed"), brand);
    expect(sample.score).toBeLessThan(30);
    const code = assessListing(listing("https://www.instagram.com/p/Abc/", "KORTINGSCODE FIXTURE TOYS", "Met mijn code 10% korting op Fixture Toys speelgoed"), brand);
    expect(code.score).toBeLessThanOrEqual(15);
    expect(isPlatformSearchPage("https://www.tiktok.com/discover/fixture-toys-outlet")).toBe(true);
    expect(assessListing(listing("https://www.facebook.com/marketplace/fixture-city/search/?query=fixture+toys", "Fixture Toys for sale"), brand).score).toBeLessThan(30);
  });

  it("reads a Facebook page name from /p/ URLs, also when written in decorated characters", () => {
    const url = "https://www.facebook.com/p/F%CD%8Ei%CD%8Ex%CD%8Et%CD%8Eu%CD%8Er%CD%8Ee%CD%8E-%CD%8ET%CD%8Eo%CD%8Ey%CD%8Es%CD%8E-Outlet-100089000000001/";
    expect(socialHandle(url)).toBe("fixture-toys-outlet");
    const a = assessListing(listing(url, "F͎i͎x͎t͎u͎r͎e͎ ͎T͎o͎y͎s͎ ͎O͎u͎t͎l͎e͎t͎", "Fixture Toys Outlet. Baby goods/kids goods. Follow."), brand);
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBeGreaterThanOrEqual(50);
    expect(a.signals.join()).toMatch(/decorated characters/);
  });

  it("does not treat an account with the brand word in another meaning as impersonation", () => {
    const a = assessListing(listing("https://www.tiktok.com/@fixturetoysfarm/video/1", "Fixture Toys sheep for sale: prices & delivery"), brand);
    expect(a.category).toBe("insufficient_evidence");
    expect(a.score).toBeLessThan(30);
  });

  it("calls a same-name site that only has a WooCommerce plugin and no product words unrelated", () => {
    const html = `<html><head><title>Homepage - Fixture Toys</title></head><body>Fixture Toys fonds voor de glasbranche. Fixture Toys rekentool. <link href="/wp-content/plugins/woocommerce/x.css"></body></html>`;
    const a = assessDomainCandidate(page("fixturetoys-fonds.example", html, "permutation_dns"), brand, NOW);
    expect(a.category).toBe("unrelated_business");
  });
});

describe("photo matches on listings that name the brand", () => {
  const verified = { matched: true, verdict: "near_duplicate" as const, via: "full" as const, bestDistance: 2, bestPDistance: 4, compared: 3, checkedAt: "" };
  it("keeps a branded marketplace listing with the official photo below the review queue (resellers use those photos)", () => {
    const a = assessListing({ ...listing("https://www.bol.com/nl/nl/p/fixture-bunny/9300000000001/", "Fixture Toys Bunny speelgoed", "", "dataforseo_search_by_image"), photoCheck: verified }, brand);
    expect(a.score).toBeLessThan(30);
    expect(a.signals.join()).toMatch(/normal for a listing that names the brand/);
  });

  it("flags an unbranded listing only when it was verified to show the official photo", () => {
    const l = listing("https://www.aliexpress.com/item/1005001234567891.html", "Cute plush rabbit speelgoed", "", "dataforseo_search_by_image");
    expect(assessListing({ ...l, photoCheck: verified }, brand)).toMatchObject({ category: "suspected_copied_content" });
    expect(assessListing({ ...l, photoCheck: verified }, brand).score).toBeGreaterThanOrEqual(30);
    // Google's visual similarity alone (not checked, or checked and not the photo) earns nothing.
    expect(assessListing(l, brand).score).toBeLessThan(30);
    expect(assessListing({ ...l, photoCheck: { matched: false, verdict: "no_copy", compared: 6, bestDistance: 24, checkedAt: "" } }, brand).score).toBeLessThan(30);
  });

  it("a listing whose snippet names the brand but was only found by a similar picture stays out of the queue", () => {
    const l = listing("https://www.bol.com/nl/nl/p/fixture-lamp/9300000000002/", "Nagellamp LED 48W", "Fixture Toys knuffel en meer", "dataforseo_search_by_image");
    expect(assessListing(l, brand).score).toBeLessThan(30);
  });
});

describe("official photos on any shop system", async () => {
  const { collectOfficialPhotos } = await import("../src/discovery/officialPhotos");
  const { Budget } = await import("../src/discovery/budget");
  const { BrandProfileSchema } = await import("../src/discovery/types");
  const b = BrandProfileSchema.parse({ id: "fixture-furniture", name: "Fixture Furniture", domainTokens: ["fixturefurniture"], officialDomains: ["fixturefurniture.example"] });
  const product = (img: string) => `<meta property="og:type" content="product"><meta property="og:image" content="${img}">`;
  const fetchFrom = (site: Record<string, string>) => async (url: string) => (site[url] !== undefined ? { status: 200, finalUrl: url, body: site[url] as string } : { status: 404, finalUrl: url, body: "" });
  const budget = () => new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 100 });

  it("reads leaf .html product pages (Lightspeed) and skips service pages and banners", async () => {
    const site: Record<string, string> = {
      "https://fixturefurniture.example/": `<a href="/eettafel-napoli.html">a</a><a href="/bank-roma.html">b</a><a href="/stoel-nova.html">c</a><a href="/service/contact.html">s</a><a href="/collection/">all</a>`,
      "https://fixturefurniture.example/eettafel-napoli.html": `${product("https://cdn.fixturefurniture.example/napoli.jpg")}<img src="https://cdn.fixturefurniture.example/banner-sale.jpg">`,
      "https://fixturefurniture.example/bank-roma.html": product("https://cdn.fixturefurniture.example/roma.jpg"),
      "https://fixturefurniture.example/stoel-nova.html": product("https://cdn.fixturefurniture.example/nova.jpg"),
    };
    const r = await collectOfficialPhotos(b, budget(), { fetch: fetchFrom(site) });
    expect(r.photos).toEqual(["https://cdn.fixturefurniture.example/napoli.jpg", "https://cdn.fixturefurniture.example/roma.jpg", "https://cdn.fixturefurniture.example/nova.jpg"]);
    expect(r.productPages).toBe(3);
  });

  it("finds product pages through category pages and the sitemap, and says why when the site is unreadable", async () => {
    const site: Record<string, string> = {
      "https://fixturefurniture.example/": `<a href="/nl/tafels/">Tafels</a>`,
      "https://fixturefurniture.example/nl/tafels/": `<a href="/nl/tafels/">Tafels</a><a href="/nl/tafel-oslo/">Oslo</a>`,
      "https://fixturefurniture.example/nl/tafel-oslo/": `<script type="application/ld+json">{"@type":"Product","name":"Oslo","image":["https://cdn.fixturefurniture.example/oslo-1.jpg","https://cdn.fixturefurniture.example/oslo-2.jpg"],"offers":{"price":"499"}}</script>`,
      "https://fixturefurniture.example/sitemap.xml": `<urlset><url><loc>https://fixturefurniture.example/nl/kast-bergen/</loc></url></urlset>`,
      "https://fixturefurniture.example/nl/kast-bergen/": product("https://cdn.fixturefurniture.example/bergen.jpg"),
    };
    const r = await collectOfficialPhotos(b, budget(), { fetch: fetchFrom(site) });
    expect(r.photos).toEqual(expect.arrayContaining(["https://cdn.fixturefurniture.example/oslo-1.jpg", "https://cdn.fixturefurniture.example/bergen.jpg", "https://cdn.fixturefurniture.example/oslo-2.jpg"]));
    // One photo per product first, other angles after.
    expect(r.photos.at(-1)).toBe("https://cdn.fixturefurniture.example/oslo-2.jpg");
    const blocked = await collectOfficialPhotos(b, budget(), { fetch: async (url: string) => ({ status: 200, finalUrl: url, body: "<title>Just a moment...</title>" }) });
    expect(blocked).toMatchObject({ photos: [], reason: expect.stringMatching(/unreadable/) });
  });
});
