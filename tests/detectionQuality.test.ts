/**
 * Detection-quality overhaul (2026-12-07): relevance, official properties, availability vs threat, urlscan discovery,
 * social dedup. Fictional fixture data only; each case mirrors the shape of a real benchmark miss or false positive.
 */
import { describe, expect, it } from "vitest";
import { Budget } from "../src/discovery/budget";
import { inspectHtml } from "../src/discovery/inspect";
import { brandLinkedDomains, officialProperties } from "../src/discovery/officialPhotos";
import { domainProductWords, generatePermutations } from "../src/discovery/permutations";
import { isGoodPage, mergeSightings } from "../src/discovery/pipeline";
import { isAmbiguousName, namesBrand, productTerms, relevanceOf } from "../src/discovery/relevance";
import { assessDomainCandidate, assessListing, assessSocial, audienceSize, availabilityOf, laneOf, markDuplicateSocial } from "../src/discovery/score";
import { relevantSighting, urlscanDiscover } from "../src/discovery/sources/urlscanSearch";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";

const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixture Toys",
  domainTokens: ["fixturetoys", "fixture-toys"],
  officialDomains: ["fixturetoys.com"],
  categoryTerms: ["speelgoed", "trein"],
});
/** A brand name made of everyday words, like "air up". */
const everyday = BrandProfileSchema.parse({
  id: "fixture-sip",
  name: "sip on",
  domainTokens: ["sipon", "sip-on"],
  officialDomains: ["sip-on.example"],
  categoryTerms: ["bottle", "fles", "pod"],
});
const NOW = Date.parse("2026-12-01T00:00:00Z");

const cand = (over: Partial<Candidate>): Candidate => ({
  id: "x", brandId: brand.id, url: "https://fixturetoys-outlet.shop/", normalizedUrl: "https://fixturetoys-outlet.shop/",
  host: "fixturetoys-outlet.shop", registrableDomain: "fixturetoys-outlet.shop", firstSeen: "", lastSeen: "",
  provenance: [{ source: "permutation_dns", query: "fixturetoys-outlet.shop", at: "", detail: "affix" }], retrieval: "retrieved", ...over,
});
const live = { resolves: true, a: ["192.0.2.1"], mx: false, registeredAt: "2026-11-20T00:00:00Z" };
const page = (html: string, finalUrl = "https://fixturetoys-outlet.shop/", status = 200) =>
  inspectHtml(html, { finalUrl, status, chain: [finalUrl], bytes: html.length }, brand);
const SHOP = `<html><head><title>Fixture Toys Outlet -70%</title></head><body>Fixture Toys trein €9,95 <a href="/cart">winkelwagen</a> -70% sale</body></html>`;

describe("brand relevance", () => {
  it("matches every written form of the name, word-bounded and without decorations", () => {
    expect(namesBrand("FIXTURE-TOYS houten trein", brand)).toBe(true);
    expect(namesBrand("fixturetoys outlet", brand)).toBe(true);
    expect(namesBrand("F͎i͎x͎t͎u͎r͎e͎ Toys Outlet", brand)).toBe(true);
    expect(namesBrand("𝐅𝐢𝐱𝐭𝐮𝐫𝐞 𝐓𝐨𝐲𝐬", brand)).toBe(true);
    expect(namesBrand("sip on® bottle", everyday)).toBe(true);
    expect(namesBrand("gossip online about phones", everyday)).toBe(false);
  });
  it("flags names made of everyday words as ambiguous", () => {
    expect(isAmbiguousName(everyday)).toBe(true);
    expect(isAmbiguousName(brand)).toBe(false);
  });
  it("ignores the brand name itself when looking for product words", () => {
    expect(productTerms("Fixture Toys sokken", { ...brand, name: "Fixture Trein" })).toEqual([]);
    expect(relevanceOf("sip on bottle 650ml", everyday)).toBe("brand_product");
    expect(relevanceOf("sip on insoles", everyday)).toBe("brand_only");
    expect(relevanceOf("generic bottle 650ml", everyday)).toBe("category_only");
  });
});

describe("marketplace relevance", () => {
  const base = cand({ registrableDomain: "alibaba.com", host: "www.alibaba.com", url: "https://www.alibaba.com/product-detail/x_1600000000001.html", provenance: [] });
  it("sets aside a listing that uses an everyday-word brand name for another product (insoles for a bottle brand)", () => {
    const a = assessListing({ ...base, title: "Sip On air cushion insoles for running shoes" }, everyday);
    expect(a.category).toBe("unrelated_business");
    expect(laneOf({ ...base, assessment: a })).toBe("dismissed");
  });
  it("sets aside a competing or generic product that does not name the brand in its title", () => {
    const a = assessListing({ ...base, title: "Rose gel polish 15ml", description: "like Fixture Toys" }, brand);
    expect(a.category).toBe("unrelated_business");
    expect(a.score).toBeLessThanOrEqual(5);
  });
  it("keeps a branded listing of the brand's product on a cross-border marketplace for review", () => {
    const a = assessListing({ ...base, title: "Sip On bottle 650ml with 3 pods" }, everyday);
    expect(a.score).toBeGreaterThanOrEqual(30);
  });
  it("keeps replica wording even without product words", () => {
    expect(assessListing({ ...base, title: "Sip On replica" }, everyday).category).toBe("suspected_counterfeit_listing");
  });
});

describe("official properties", () => {
  it("reads brand-named domains the official site links to", () => {
    const html = `<a href="https://fixturetoys-pro.com/">Pro</a><a href="https://other.example/">x</a><a href="https://support.fixturetoys.com/">s</a>`;
    expect(brandLinkedDomains(html, brand)).toEqual(["fixturetoys-pro.com"]);
  });
  it("falls back to the latest archive capture when the official site shows a bot wall", async () => {
    const seen: string[] = [];
    const fetch = async (url: string) => {
      seen.push(url);
      if (url.startsWith("https://web.archive.org/"))
        return { status: 200, finalUrl: url, body: `<a href="https://www.facebook.com/fixturetoys.official/">fb</a><a href="https://fixturetoys-pro.com/">pro</a>` };
      return { status: 429, finalUrl: url, body: "<title>Vercel Security Checkpoint</title>" };
    };
    const r = await officialProperties(brand, new Budget(), { fetch });
    expect(r.social).toEqual(["facebook.com/fixturetoys.official"]);
    expect(r.domains).toEqual(["fixturetoys-pro.com"]);
    expect(r.via).toEqual(["archive"]);
    expect(seen.some((u) => u.includes("web.archive.org/web/"))).toBe(true);
  });
  it("treats a domain linked from the official site as brand-run, not as a look-alike", () => {
    const b = { ...brand, officialLinked: ["fixturetoys-pro.com"] };
    const c = cand({ host: "fixturetoys-pro.com", registrableDomain: "fixturetoys-pro.com", domain: live, page: page(SHOP, "https://fixturetoys-pro.com/") });
    expect(assessDomainCandidate(c, b, NOW).category).toBe("authorized_or_brand_owned");
  });
});

describe("social accounts", () => {
  const fb = (handle: string, title: string, description = "") =>
    cand({ url: `https://www.facebook.com/${handle}/`, host: "www.facebook.com", registrableDomain: "facebook.com", title, description, provenance: [] });
  it("does not queue an account named brand + 'official' on its name alone (authorization unknown)", () => {
    const a = assessSocial(fb("fixturetoys.official", "Fixture Toys | Amsterdam", "Fixture Toys. 210K likes. Speelgoed"), brand);
    expect(a.score).toBeLessThan(30);
    expect(a.signals.join()).toMatch(/authorization unknown/);
  });
  it("the brand's own account (linked from its site) is brand-owned", () => {
    const a = assessSocial(fb("fixturetoys.official", "Fixture Toys"), { ...brand, officialSocial: ["facebook.com/fixturetoys.official"] });
    expect(a.category).toBe("authorized_or_brand_owned");
  });
  it("still queues a look-alike shop account with sale wording", () => {
    const a = assessSocial(fb("fixturetoys.outlet.nl", "F͎i͎x͎t͎u͎r͎e͎ Toys Outlet", "Opheffingsuitverkoop -70% speelgoed"), brand);
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBeGreaterThanOrEqual(30);
  });
  it("reads follower counts from snippets", () => {
    expect(audienceSize("Fixture Toys. 1,2 mln vind-ik-leuks · 3.000 praten hierover")).toBe(1_200_000);
    expect(audienceSize("35K followers")).toBe(35_000);
    expect(audienceSize("1.234 volgers")).toBe(1234);
    expect(audienceSize("no count here")).toBeUndefined();
  });
  it("counts many posts of one account once", () => {
    const posts = [1, 2, 3].map((i) => ({ ...fb("fixturetoys.outlet", "Fixture Toys Outlet"), url: `https://www.facebook.com/fixturetoys.outlet/posts/${i}`, assessment: { category: "suspected_impersonation" as const, score: 40 + i, signals: [], missingEvidence: [], nextStep: "" } }));
    expect(markDuplicateSocial(posts)).toBe(2);
    expect(posts.filter((p) => (p.assessment?.score ?? 0) > 0)).toHaveLength(1);
    expect(posts.find((p) => p.assessment?.score === 43)).toBeDefined();
  });
});

describe("availability is separate from threat", () => {
  const good = { ...page(SHOP), seenAt: "2026-11-25T10:00:00Z" };
  it("keeps the earlier evidence when the site now refuses us (403)", () => {
    const blocked = page("<html><title>403 Forbidden</title></html>", "https://fixturetoys-outlet.shop/", 403);
    const c = cand({ domain: live, page: blocked, retrieval: "unavailable", lastGoodPage: good });
    const a = assessDomainCandidate(c, brand, NOW);
    expect(c.availability).toBe("blocked");
    expect(a.category).toBe("suspected_fake_webshop");
    expect(a.score).toBeGreaterThanOrEqual(60);
    expect(a.signals[0]).toMatch(/now: the site refuses/);
    expect(a.signals.join()).toMatch(/read by us on 2026-11-25/);
    expect(laneOf({ ...c, assessment: a })).toBe("unverified");
  });
  it("a threat seen earlier on a domain that is gone now is historical, not cleared", () => {
    const c = cand({ domain: { ...live, resolves: false, a: [] }, retrieval: "unavailable", lastGoodPage: good });
    const a = assessDomainCandidate(c, brand, NOW);
    expect(c.availability).toBe("no_dns");
    expect(a.score).toBeGreaterThanOrEqual(30);
    expect(laneOf({ ...c, assessment: a })).toBe("historical");
  });
  it("uses a public urlscan.io sighting whose title named the brand when we never read the site ourselves", () => {
    const c = cand({
      domain: live,
      page: page("<title>Just a moment...</title>Verifying your connection"),
      urlscanSeen: [{ at: "2026-10-01T00:00:00Z", url: "https://fixturetoys-outlet.shop/", title: "Fixture Toys Outlet | Official Store", resultUrl: "https://urlscan.io/result/fixture-1/", domainAgeDays: 20 }],
    });
    const a = assessDomainCandidate(c, brand, NOW);
    expect(c.availability).toBe("bot_check");
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBeGreaterThanOrEqual(30);
    expect(a.signals.join()).toMatch(/urlscan\.io public scan on 2026-10-01/);
  });
  it("never treats a bot wall, 403 or blank page as content worth keeping", () => {
    expect(isGoodPage(page("<title>Just a moment...</title>Verifying your connection"))).toBe(false);
    expect(isGoodPage(page("<title>Forbidden</title>", undefined, 403))).toBe(false);
    expect(isGoodPage(page(SHOP))).toBe(true);
  });
  it("names the state of a site from observed facts", () => {
    expect(availabilityOf(cand({ domain: live, page: page("<title>Vercel Security Checkpoint</title>") }))).toBe("bot_check");
    expect(availabilityOf(cand({ domain: live, page: page("", undefined, 404) }))).toBe("removed");
    expect(availabilityOf(cand({ domain: live, page: page(SHOP) }))).toBe("online");
  });
});

describe("urlscan discovery", () => {
  const r = (domain: string, title: string, ip = "198.51.100.7", asn = "FIXTURE-HOSTING", time = "2026-11-01T00:00:00Z") => ({
    _id: `id-${domain}`, task: { time, url: `https://${domain}/`, domain }, page: { url: `https://${domain}/`, domain, title, ip, asnname: asn, status: "200" }, screenshot: `https://urlscan.io/screenshots/id-${domain}.png`,
  });
  it("keeps brand-named hosts and brand-titled pages, drops official and unrelated ones", () => {
    expect(relevantSighting("fixturetoys-nl.shop", "Home", brand)).toMatch(/host name/);
    expect(relevantSighting("kidsdeals.example", "Fixture Toys -70% | Outlet", brand)).toMatch(/title/);
    expect(relevantSighting("news.example", "Sip on this: weekend news", everyday)).toBeUndefined();
    expect(relevantSighting("bottles.example", "sip on bottle starter set", everyday)).toMatch(/product/);
  });
  it("expands brand-named hosts to brand-relevant hosts on the same dedicated IP, never on a CDN", async () => {
    const queries: string[] = [];
    const searchFn = async (q: string) => {
      queries.push(q);
      if (q.startsWith("page.title")) return [r("fixturetoys.com", "Fixture Toys"), r("kidsdeals.example", "Fixture Toys Outlet")];
      if (q === "page.domain:fixturetoys*") return [r("fixturetoys-belgium.example", "Fixture Toys BE"), r("fixturetoys-cdn.example", "x", "203.0.113.9", "CLOUDFLARENET")];
      if (q.startsWith("page.ip")) return [r("fixture-toys-portugal.example", "Loja"), r("unrelated-blog.example", "Recipes")];
      return [];
    };
    const out = await urlscanDiscover(brand, new Budget(), { searchFn });
    const hosts = out.hits.map((h) => h.host);
    expect(hosts).toContain("kidsdeals.example");
    expect(hosts).toContain("fixturetoys-belgium.example");
    expect(hosts).toContain("fixture-toys-portugal.example");
    expect(hosts).not.toContain("fixturetoys.com");
    expect(hosts).not.toContain("unrelated-blog.example");
    expect(queries.filter((q) => q.startsWith("page.ip"))).toEqual(['page.ip:"198.51.100.7"']);
  });
  it("keeps the newest three sightings per host", () => {
    const s = (d: string) => ({ at: d, url: "u", resultUrl: d });
    expect(mergeSightings([s("2026-01-01"), s("2026-03-01")], [s("2026-02-01"), s("2026-04-01")]).map((x) => x.at)).toEqual(["2026-04-01", "2026-03-01", "2026-02-01"]);
  });
});

describe("look-alike names", () => {
  it("adds country names and product words used by international fake-shop networks", () => {
    const set = new Set(generatePermutations(["fixturetoys"], { typos: false, productWords: domainProductWords(["trein", "speelgoed", "gel polish"]) }).map((p) => p.domain));
    for (const d of ["fixturetoys-belgium.com", "fixturetoysschweiz.com", "fixturetoys-portugal.com", "fixturetoystreinuk.com", "fixturetoys-trein.shop"]) expect(set.has(d)).toBe(true);
    expect(domainProductWords(["gel polish", "trein"])).toEqual(["trein"]);
  });
});

describe("noise from benchmark scans (2026-12-07)", () => {
  const rainy = BrandProfileSchema.parse({ id: "fixture-rainy", name: "Drip", domainTokens: ["drip"], officialDomains: ["drip.example"], categoryTerms: ["jas", "raincoat", "bag"] });
  const site = (host: string, html: string, b = rainy) =>
    assessDomainCandidate(cand({ host, registrableDomain: host, url: `https://${host}/`, domain: live, page: inspectHtml(html, { finalUrl: `https://${host}/`, status: 200, chain: [], bytes: html.length }, b) }), b, NOW);
  it("reads 'example.com for sale' titles as for-sale pages even with a checkout", () => {
    expect(site("dripstorm.example", "<title>DripStorm.com for sale | Registrar</title><body>Drip Buy now checkout sale</body>").category).toBe("parked_or_for_sale");
  });
  it("sets aside an everyday-word brand on a shop that sells something else", () => {
    expect(site("dripplumbing.example", "<title>Drip Plumbing | Plumber in Texas</title><body>Drip plumbing services. Book now. Add to cart</body>").category).toBe("unrelated_business");
  });
  it("does not read short product words inside other words ('jas' in 'Jason')", () => {
    expect(productTerms("Jason Drip", rainy)).toEqual([]);
    expect(productTerms("Drip jassen sale", rainy)).toEqual(["jas"]);
  });
  it("keeps unverified image-search-only listings that do not name the brand below review", () => {
    const l = cand({ registrableDomain: "amazon.com", host: "www.amazon.com", url: "https://www.amazon.com/dp/B000000001", title: "Smartphone 128GB unlocked", provenance: [{ source: "dataforseo_search_by_image", query: "https://drip.example/a.jpg", at: "" }] });
    // Not verified (Amazon could not be read): unable to verify, watchlist at most.
    const a = assessListing(l, rainy);
    expect(a.category).toBe("insufficient_evidence");
    expect(a.score).toBeLessThan(30);
    // Verified not to show the official photo: a similar picture of another product.
    const b = assessListing({ ...l, photoCheck: { matched: false, verdict: "no_copy", compared: 5, checkedAt: "" } }, rainy);
    expect(b.category).toBe("unrelated_business");
  });
  it("reads a listing's URL words when the image search gave no title, and never calls an unknown title brand-less", () => {
    const photo = { matched: true, verdict: "modified_copy" as const, via: "crop" as const, compared: 1, checkedAt: "", source: "provider_image" as const };
    const viaLens = [{ source: "serpapi_lens" as const, query: "https://fixturetoys.com/a.jpg", at: "" }];
    // Reseller listing that names the brand in its URL: the official photo is normal there.
    const named = assessListing(cand({ registrableDomain: "amazon.nl", host: "www.amazon.nl", url: "https://www.amazon.nl/Fixture-Toys-Houten-Trein/dp/B000000001", provenance: viaLens, photoCheck: photo }), brand);
    expect(named.score).toBeLessThan(30);
    expect(named.signals).toContain("brand name in listing title");
    // No title and nothing in the URL: unknown, below review until a scan reads it.
    const unknown = assessListing(cand({ registrableDomain: "amazon.nl", host: "www.amazon.nl", url: "https://www.amazon.nl/dp/B000000002", provenance: viaLens, photoCheck: photo }), brand);
    expect(unknown.category).toBe("insufficient_evidence");
    expect(unknown.score).toBeLessThan(30);
    // A known title without the brand stays a possible photo copy.
    const copy = assessListing(cand({ registrableDomain: "amazon.nl", host: "www.amazon.nl", url: "https://www.amazon.nl/dp/B000000003", title: "Houten trein set", provenance: viaLens, photoCheck: photo }), brand);
    expect(copy.category).toBe("suspected_copied_content");
    // Amazon best-seller lists and brand stores, TikTok Shop keyword pages: not listings.
    for (const url of ["https://www.amazon.nl/gp/bestsellers/sports/16545740031", "https://www.amazon.nl/stores/FixtureToys/page/8AFDB8B3", "https://www.amazon.co.uk/Best-Sellers-Toys/zgbs/toys/1", "https://shop.tiktok.com/us/k/fixture-toys"])
      expect(assessListing(cand({ registrableDomain: new URL(url).hostname.replace(/^(www|shop)\./, ""), host: new URL(url).hostname, url, title: "Fixture Toys trein", provenance: viaLens, photoCheck: photo }), brand).score).toBeLessThan(20);
    // bol.com category lists are not listings.
    expect(assessListing(cand({ registrableDomain: "bol.com", host: "www.bol.com", url: "https://www.bol.com/nl/nl/l/houten-treinen/36815/4268583886/", title: "Houten trein kopen? - Bol", provenance: viaLens, photoCheck: photo }), brand).score).toBeLessThan(20);
  });
  it("treats second-hand marketplace brand pages abroad as platform pages, not shops", () => {
    const l = cand({ registrableDomain: "vinted.de", host: "www.vinted.de", url: "https://www.vinted.de/catalog/248-wallets/brand/1-fixture-toys", title: "Wallets Fixture Toys | Vinted", provenance: [] });
    expect(assessListing(l, brand).score).toBeLessThan(30);
  });
});

describe("shop titles with 'kaufen' are shops, not domain sales", () => {
  it("keeps 'Brand Sale | Flasche kaufen' as a shop", () => {
    const html = `<html><head><title>Fixture Toys Sale | Trein kaufen</title></head><body>Fixture Toys trein €9,95 <a href="/cart">Warenkorb</a> checkout -50%</body></html>`;
    const a = assessDomainCandidate(cand({ domain: live, page: page(html) }), brand, NOW);
    expect(a.category).not.toBe("parked_or_for_sale");
  });
});

describe("external security warnings", () => {
  it("treats a host's own phishing warning on a brand-named domain as an external warning", () => {
    const warn = page("<title>Suspected Phishing | Cloudflare</title><body>This website has been reported for potential phishing.</body>", undefined, 403);
    const a = assessDomainCandidate(cand({ domain: live, page: warn, retrieval: "unavailable" }), brand, NOW);
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBeGreaterThanOrEqual(45);
    expect(a.signals.join()).toMatch(/external security warning/);
  });
});

describe("brand names that end in a product word", () => {
  it("counts 'Loop Switch oordopjes' as naming 'Loop Earplugs', but not 'Loop' alone or another product", async () => {
    const { namesBrandOrCore } = await import("../src/discovery/relevance");
    const loop = BrandProfileSchema.parse({ id: "fixture-loop", name: "Fixture Earplugs", domainTokens: ["fixtureearplugs"], officialDomains: ["fixtureearplugs.example"], categoryTerms: ["oordop", "earplug", "ear plug"] });
    expect(namesBrandOrCore("Fixture Switch 2 Aanpasbare Oordopjes", loop)).toBe(true);
    expect(namesBrandOrCore("Fixture Experience 2 | Reusable Ear Plugs", loop)).toBe(true);
    expect(namesBrandOrCore("Fixture furniture sale", loop)).toBe(false);
    expect(namesBrandOrCore("Fixtures and fittings earplug", loop)).toBe(false);
    // A name without product words is unchanged.
    expect(namesBrandOrCore("Fixture trein", brand)).toBe(false);
  });
});
