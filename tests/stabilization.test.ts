/**
 * Regression tests for the bugs confirmed in the detection-engine audit of 2026-12-04 (fictional fixture data only;
 * each case mirrors the shape of a real miss or false positive from the benchmark).
 */
import { describe, expect, it } from "vitest";
import { inspectHtml } from "../src/discovery/inspect";
import { socialAccountLinks } from "../src/discovery/officialPhotos";
import { inspectionRank } from "../src/discovery/pipeline";
import {
  assessDomainCandidate,
  assessGoogleAdvertiser,
  assessListing,
  assessSocial,
  deferredAssessment,
  laneOf,
  listingFacts,
  listingKey,
  markDuplicateListings,
} from "../src/discovery/score";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";

const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixture Toys",
  domainTokens: ["fixturetoys"],
  officialDomains: ["fixturetoys.com"],
  categoryTerms: ["speelgoed", "trein"],
});
const NOW = Date.parse("2026-12-01T00:00:00Z");

const cand = (over: Partial<Candidate>): Candidate => ({
  id: "x", brandId: brand.id, url: "https://fixturetoys-outlet.shop/", normalizedUrl: "https://fixturetoys-outlet.shop/",
  host: "fixturetoys-outlet.shop", registrableDomain: "fixturetoys-outlet.shop", firstSeen: "", lastSeen: "",
  provenance: [{ source: "permutation_dns", query: "fixturetoys-outlet.shop", at: "", detail: "affix" }], retrieval: "retrieved", ...over,
});
const live = { resolves: true, a: ["192.0.2.1"], mx: false, registeredAt: "2026-11-20T00:00:00Z" };
const page = (html: string, finalUrl = "https://fixturetoys-outlet.shop/") =>
  inspectHtml(html, { finalUrl, status: 200, chain: [finalUrl], bytes: html.length }, brand);
const assess = (c: Candidate) => {
  c.assessment = assessDomainCandidate(c, brand, NOW);
  return c.assessment;
};

describe("fix 1: the brand's own advertiser identities and social accounts", () => {
  const adv = (name: string, verified?: boolean) =>
    cand({
      url: "https://adstransparency.google.com/advertiser/AR1", host: "adstransparency.google.com", registrableDomain: "google.com",
      retrieval: "discovered", provenance: [], seller: name, googleAds: { advertisers: [{ id: "AR1", name, verified }], creatives: [], checkedAt: "" },
    });

  it("treats 'Brand International BV' / 'Brand Trading B.V.' (verified) as the brand's company, not impersonation", () => {
    for (const name of ["Fixture Toys International BV", "Fixture Toys Trading B.V."]) {
      const a = assessGoogleAdvertiser(adv(name, true), brand);
      expect(a.category).toBe("authorized_or_brand_owned");
      expect(a.score).toBeLessThan(30);
    }
  });
  it("keeps an unverified company-words advertiser below review but unresolved", () => {
    const a = assessGoogleAdvertiser(adv("Fixture Toys Europe", false), brand);
    expect(a.category).toBe("insufficient_evidence");
    expect(a.score).toBeLessThan(30);
  });
  it("does not flag a different business that shares a word ('Brand Pancakes')", () => {
    expect(assessGoogleAdvertiser(adv("Fixture Toys Pancakes"), brand).category).toBe("insufficient_evidence");
  });
  it("still queues a shop/outlet name, more so when unverified (no legitimate threat excluded)", () => {
    const a = assessGoogleAdvertiser(adv("Fixture Toys Outlet Store", false), brand);
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBeGreaterThanOrEqual(30);
  });

  it("reads the social accounts linked from the official site", () => {
    const html = `<a href="https://www.instagram.com/fixturetoys/">ig</a><a href="https://www.tiktok.com/@FixtureToysUS?lang=en">tt</a>
      <a href="https://www.facebook.com/sharer.php?u=x">share</a><a href="https://instagram.com/p/abc123/">post</a>`;
    expect(socialAccountLinks(html).sort()).toEqual(["instagram.com/fixturetoys", "tiktok.com/fixturetoysus"]);
  });
  it("marks an official social handle as brand-owned and a look-alike handle as not", () => {
    const b = BrandProfileSchema.parse({ ...brand, officialSocial: ["tiktok.com/fixturetoysus"] });
    const social = (url: string) =>
      cand({ url, host: "www.tiktok.com", registrableDomain: "tiktok.com", retrieval: "discovered", provenance: [], title: "Fixture Toys (@x) | TikTok" });
    expect(assessSocial(social("https://www.tiktok.com/@fixturetoysus"), b).category).toBe("authorized_or_brand_owned");
    expect(assessSocial(social("https://www.tiktok.com/@fixturetoys.sale"), b).category).not.toBe("authorized_or_brand_owned");
  });
});

describe("fix 2: marketplace listing identity and duplicates", () => {
  const listing = (url: string, title = "Fixture Toys houten trein") => {
    const u = new URL(url);
    return cand({ url, normalizedUrl: url, host: u.hostname, registrableDomain: "alibaba.com", retrieval: "discovered", title, provenance: [] });
  };

  it("gives every language/mobile copy of one product the same key", () => {
    const keys = [
      "https://www.alibaba.com/product-detail/Fixture-Toys-Train_1600123456789.html",
      "https://dutch.alibaba.com/product-detail/Fixture-Toys-Trein_1600123456789.html?spm=x",
      "https://m.alibaba.com/product/1600123456789/fixture-toys-train.html",
    ].map(listingKey);
    expect(new Set(keys)).toEqual(new Set(["alibaba:1600123456789"]));
    expect(listingKey("https://nl.aliexpress.com/item/1005001234567.html")).toBe(listingKey("https://www.aliexpress.com/item/1005001234567.html"));
    expect(listingKey("https://www.alibaba.com/showroom/fixture-toys.html")).toBeUndefined();
  });
  it("assesses m.alibaba.com product pages as listings, not as search pages", () => {
    const a = assessListing(listing("https://m.alibaba.com/product/1600123456789/fixture-toys-train.html"), brand);
    expect(a.signals.join(" ")).not.toMatch(/not a single listing/);
  });
  it("counts a duplicate once and says which URL it duplicates; nothing is dropped", () => {
    const a = listing("https://www.alibaba.com/product-detail/Fixture-Toys-Train_1600123456789.html");
    const b = listing("https://german.alibaba.com/product-detail/Fixture-Toys-Zug_1600123456789.html");
    for (const c of [a, b]) {
      c.listing = listingFacts(c);
      c.assessment = assessListing(c, brand);
    }
    expect(markDuplicateListings([a, b])).toBe(1);
    expect(a.listing?.duplicateOf).toBeUndefined();
    expect(b.listing?.duplicateOf).toBe(a.url);
    expect(b.assessment?.score).toBe(0);
    expect(laneOf(b)).toBe("dismissed");
    expect(a.listing?.productId).toBe("1600123456789");
  });
});

describe("fix 3: no infringement inferred from platform, price or wholesale wording alone", () => {
  const al = (title: string, extra: Partial<Candidate> = {}) =>
    cand({ url: "https://www.alibaba.com/product-detail/x_1600123456789.html", host: "www.alibaba.com", registrableDomain: "alibaba.com", retrieval: "discovered", provenance: [], title, ...extra });
  it("keeps a branded cross-border listing at insufficient_evidence, wholesale wording as observation only", () => {
    const c = al("Fixture Toys trein wholesale OEM custom logo");
    const a = assessListing(c, brand);
    expect(a.category).toBe("insufficient_evidence");
    expect(a.signals.join(" ")).toMatch(/who supplies it is unknown/);
    expect(listingFacts(c).wholesaleSignals).toEqual(expect.arrayContaining(["wholesale", "oem"]));
  });
  it("keeps a far-below-list-price listing at insufficient_evidence", () => {
    const b = BrandProfileSchema.parse({ ...brand, products: [{ name: "trein", price: 100 }] });
    expect(assessListing(al("Fixture Toys trein", { price: 20, currency: "EUR" }), b).category).toBe("insufficient_evidence");
  });
});

describe("fix 4: parked, broker, redirect and bot-check pages", () => {
  it("classifies a lookalike that redirects to a domain broker as parked/for sale, below review", () => {
    const c = cand({ domain: live, page: page("<title>Buy now</title><body>Add to cart. Secure checkout.</body>", "https://fruits.co/fixturetoys-outlet.shop") });
    const a = assess(c);
    expect(a.category).toBe("parked_or_for_sale");
    expect(a.score).toBeLessThan(30);
    expect(laneOf(c)).toBe("historical");
  });
  it("classifies a 'domain is for sale' page as parked even with a buy button", () => {
    const html = "<title>fixturetoys-outlet.shop is for sale</title><body>This domain is for sale. Buy now, add to cart.</body>";
    expect(assess(cand({ domain: live, page: page(html) })).category).toBe("parked_or_for_sale");
  });
  it("treats a bot-check page as blocked (content not seen), never as unrelated or inactive", () => {
    const html = "<title>Just a moment...</title><body>Verifying your connection. Enable JavaScript and cookies to continue</body>";
    const c = cand({ domain: live, page: page(html) });
    expect(c.page?.challengeSignals?.length).toBeGreaterThan(0);
    const a = assess(c);
    expect(a.category).toBe("insufficient_evidence");
    expect(a.signals.join(" ")).toMatch(/bot check page/);
    expect(a.score).toBeGreaterThanOrEqual(25); // brand in domain + refused: watchlist (content unseen), not dismissed
    expect(laneOf(c)).toBe("unverified");
  });
  it("judges a redirect by the site it lands on", () => {
    const html = "<title>Garden furniture</title><body>Tables and chairs. Add to cart.</body>";
    const a = assess(cand({ domain: live, page: page(html, "https://fixture-garden.example/") }));
    expect(a.signals.join(" ")).toMatch(/redirects to fixture-garden\.example/);
  });
});

describe("fix 5: inspection budget goes to relevant pages first", () => {
  it("ranks brand-named pages before photo hits, new pages, stale pages and the brand's own sites", () => {
    const own = new Set(["fixture-own.example"]);
    const web = (host: string, over: Partial<Candidate> = {}) =>
      cand({ host, registrableDomain: host, url: `https://${host}/x`, provenance: [{ source: "dataforseo_google_organic", query: "q", at: "" }], ...over });
    const order = [
      web("fixture-own.example", { title: "Fixture Toys" }),
      web("old.example", { inspectedAt: "2026-01-01" }),
      web("new.example"),
      web("photo.example", { provenance: [{ source: "dataforseo_search_by_image", query: "q", at: "" }] }),
      web("blog.example", { title: "Fixture Toys review" }),
      web("fixturetoys-sale.example"),
    ]
      .sort((a, b) => inspectionRank(a, brand, own) - inspectionRank(b, brand, own))
      .map((c) => c.host);
    expect(order).toEqual(["fixturetoys-sale.example", "blog.example", "photo.example", "new.example", "old.example", "fixture-own.example"]);
  });
});

describe("fix 6 + 7: explicit reasons and separate lanes", () => {
  it("gives a page over the fetch cap an explicit 'not inspected' assessment", () => {
    const c = cand({ retrieval: "not_inspected", title: "Fixture Toys sale" });
    c.assessment = deferredAssessment(c, "over the cap of 40 page fetches");
    expect(c.assessment.signals[0]).toMatch(/^not inspected: over the cap/);
    expect(c.assessment.category).toBe("insufficient_evidence");
    expect(laneOf(c)).toBe("unverified");
  });
  it("records a registrar hold without calling it fraud or removal, and files the domain as historical", () => {
    const c = cand({ retrieval: "discovered", domain: { resolves: false, a: [], mx: false, registeredAt: "2026-07-30T00:00:00Z", eppStatus: ["client hold"] } });
    const a = assess(c);
    expect(a.category).toBe("no_website");
    expect(a.signals.join(" ")).toMatch(/client hold .*not proof of fraud, nor of removal/);
    expect(laneOf(c)).toBe("historical");
  });
  it("labels a refused TLS handshake (shop removed from its platform) without calling it removed", () => {
    const c = cand({ domain: live, page: { ...page(""), error: "ssl3_read_bytes:sslv3 alert handshake failure" } });
    const a = assess(c);
    expect(a.signals.join(" ")).toMatch(/TLS handshake refused.*not proof of removal/);
    expect(laneOf(c)).toBe("unverified");
  });
  it("never dismisses a possible reseller: it stays reviewable", () => {
    const c = cand({ assessment: { category: "potential_legitimate_reseller", score: 35, signals: [], missingEvidence: [], nextStep: "" } });
    expect(laneOf(c)).toBe("unverified");
  });
  it("puts only a live, read page with a suspected category in the active lane", () => {
    const html = "<title>Fixture Toys Outlet - 70% korting</title><body>Fixture Toys trein €9,95. Add to cart. Checkout. Fixture Toys sale</body>";
    const c = cand({ domain: live, page: page(html) });
    assess(c);
    expect(c.assessment?.category).toMatch(/^suspected_/);
    expect(laneOf(c)).toBe("active");
  });
});

describe("saving findings", () => {
  it("makes text cut in the middle of an emoji, and NUL, acceptable for Postgres jsonb", async () => {
    const { jsonSafe } = await import("../src/ops/mapping");
    const cut = "Fixture Toys 🚂".slice(0, -1); // half a surrogate pair
    const out = JSON.stringify(jsonSafe({ title: cut, list: [`a\u0000b`], ok: "trein 🚂" }));
    expect(out).not.toMatch(/\\ud[89ab][0-9a-f]{2}(?!\\udc)/i);
    expect(out).not.toContain("\\u0000");
    expect(JSON.parse(out)).toEqual({ title: "Fixture Toys �", list: ["ab"], ok: "trein 🚂" });
  });
  it("never cuts an emoji in half in a 'not inspected' assessment", () => {
    const c = cand({ title: `${"x".repeat(119)}🚂 trein` });
    const signal = deferredAssessment(c, "cap").signals[1] ?? "";
    expect(signal.endsWith("🚂")).toBe(true);
  });
});
