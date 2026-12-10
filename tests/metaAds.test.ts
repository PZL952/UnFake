import { afterEach, describe, expect, it, vi } from "vitest";

// Fake Graph API: two pages of ads for one search term. Brand, pages, ads and domains are fictional.
const calls: string[] = [];
vi.mock("../src/discovery/net", () => ({
  getJson: async (url: string) => {
    calls.push(url);
    if (url.includes("/debug_token")) {
      if (url.includes("fixture-expired-token")) return { status: 400, json: { error: { code: 190, error_subcode: 463, message: "Error validating access token: Session has expired. access_token=fixture-expired-token" } } };
      return { status: 200, json: { data: { is_valid: true, type: "USER", application: "Fixture App", scopes: ["public_profile"], expires_at: 1798761600, data_access_expires_at: 1801353600 } } };
    }
    if (url.includes("fixture-throw-token")) throw new TypeError(`fetch failed for ${url}`);
    if (url.includes("fixture-bad-token")) return { status: 400, json: { error: { code: 190, message: "Invalid OAuth access token." } } };
    // A brand with many long ads: Graph refuses a page of 100 ("reduce the amount of data") but serves 50.
    if (url.includes("fixture-big-token") && url.includes("limit=100"))
      return { status: 500, json: { error: { code: 1, message: "Please reduce the amount of data you're asking for, then retry your request" } } };
    if (url.includes("fixture-big-token")) return { status: 200, json: { data: [{ id: "9", page_name: "Fixture Brand", ad_creative_link_captions: ["fixturebrand.example"] }] } };
    if (url.includes("after=p2"))
      return { status: 200, json: { data: [{ id: "3", page_name: "Fixture Brand", ad_creative_bodies: ["Onze nieuwe collectie"], ad_creative_link_captions: ["fixturebrand.example"] }] } };
    return {
      status: 200,
      json: {
        data: [
          { id: "1", page_name: "Fixture Brand Outlet NL", ad_creative_bodies: ["Fixture Brand opheffingsuitverkoop -70%! Gratis verzending"], ad_creative_link_titles: ["Fixture Brand sale"], ad_creative_link_captions: ["FIXTURE-GLUNDER.EXAMPLE"], publisher_platforms: ["facebook", "instagram"] },
          { id: "2", page_name: "Fixture Babywinkel", ad_creative_bodies: ["Nu bij ons: Fixture Brand speelgoed"], ad_creative_link_captions: ["fixture-babywinkel.example/merken"] },
        ],
        paging: { next: "https://graph.facebook.com/v27.0/ads_archive?after=p2&access_token=fixture-token" },
      },
    };
  },
}));

const { adToHit, captionDomain, searchMetaAds, MetaAdsError, metaTokenInfo, metaTokenAlert, redactToken } = await import("../src/discovery/sources/metaAds");
const { Budget } = await import("../src/discovery/budget");
const { assessListing } = await import("../src/discovery/score");
const { BrandProfileSchema } = await import("../src/discovery/types");

const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Brand", domainTokens: ["fixturebrand"], officialDomains: ["fixturebrand.example"], authorizedDomains: ["fixture-babywinkel.example"] });

describe("Meta Ad Library source", () => {
  afterEach(() => {
    calls.length = 0;
    vi.unstubAllEnvs();
  });

  it("reads link captions as domains", () => {
    expect(captionDomain("FIXTURE-GLUNDER.EXAMPLE")).toBe("fixture-glunder.example");
    expect(captionDomain("https://shop.fixture-glunder.example/sale")).toBe("fixture-glunder.example");
    expect(captionDomain("Shop now")).toBeNull();
  });

  it("never keeps the token: the hit links to the public Ad Library page", () => {
    const h = adToHit({ id: "123", page_name: "Fixture Page", ad_creative_link_captions: ["fixture-shop.example"] }, "Fixture Brand");
    expect(h.url).toBe("https://www.facebook.com/ads/library/?id=123");
    expect(h.linkDomains).toEqual(["fixture-shop.example"]);
  });

  it("asks again with a smaller page when Graph says to reduce the amount of data (HTTP 500, code 1)", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-big-token");
    const budget = new Budget();
    const hits = await searchMetaAds(brand, budget, { maxPages: 1 });
    expect(hits.map((h) => h.adId)).toEqual(["9"]);
    expect(calls.map((u) => new URL(u).searchParams.get("limit"))).toEqual(["100", "50"]);
  });

  it("does nothing without a token", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "");
    expect(await searchMetaAds(brand, new Budget())).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("searches active ads EU-wide (brand countries first) by exact phrase and follows one page", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-token");
    const hits = await searchMetaAds(brand, new Budget());
    expect(hits.map((h) => h.adId)).toEqual(["1", "2", "3"]);
    const first = new URL(calls[0] as string);
    expect(first.pathname).toBe("/v27.0/ads_archive");
    expect(first.searchParams.get("search_terms")).toBe("Fixture Brand");
    expect(first.searchParams.get("search_type")).toBe("KEYWORD_EXACT_PHRASE");
    const reached = JSON.parse(first.searchParams.get("ad_reached_countries") ?? "[]") as string[];
    // Brand countries first, then the rest of the EU (fake shops advertise in every market).
    expect(reached.slice(0, 2)).toEqual(["NL", "BE"]);
    expect(reached).toContain("DE");
    expect(reached).toHaveLength(27);
    expect(first.searchParams.get("ad_active_status")).toBe("ACTIVE");
    expect(JSON.stringify(hits)).not.toContain("fixture-token");
  });

  it("reports an API error without the token", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-bad-token");
    const err = await searchMetaAds(brand, new Budget()).catch((e) => e);
    expect(err).toBeInstanceOf(MetaAdsError);
    expect(err.message).toBe("HTTP 400: 190 Invalid OAuth access token.");
    expect(err.message).not.toContain("fixture-bad-token");
  });
});

describe("Meta token", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("redacts tokens in text and pagination URLs", () => {
    expect(redactToken("https://graph.facebook.com/v27.0/ads_archive?after=x&access_token=EAAfixture123&limit=100", "")).toBe("https://graph.facebook.com/v27.0/ads_archive?after=x&access_token=[redacted]&limit=100");
    expect(redactToken("token EAAfixture123 leaked", "EAAfixture123")).toBe("token [redacted] leaked");
  });

  it("keeps the token out of network errors and reports pages", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-throw-token");
    const err = await searchMetaAds(brand, new Budget()).catch((e) => e);
    expect(err).toBeInstanceOf(MetaAdsError);
    expect(err.message).not.toContain("fixture-throw-token");
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-token");
    const pages: unknown[] = [];
    await searchMetaAds(brand, new Budget(), { onPage: (p) => pages.push(p) });
    expect(pages).toEqual([{ term: "Fixture Brand", page: 1, ads: 2, hasNext: true }, { term: "Fixture Brand", page: 2, ads: 1, hasNext: false }]);
  });

  it("reads expiry and permissions from debug_token, without the token", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-good-token");
    const info = await metaTokenInfo();
    expect(info).toMatchObject({ valid: true, type: "USER", scopes: ["public_profile"], expiresAt: "2027-01-01T00:00:00.000Z", dataAccessExpiresAt: "2027-01-31T00:00:00.000Z" });
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-expired-token");
    const bad = await metaTokenInfo();
    expect(bad?.valid).toBe(false);
    expect(JSON.stringify(bad)).not.toContain("fixture-expired-token");
    expect(bad?.error).toContain("190/463");
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "");
    expect(await metaTokenInfo()).toBeNull();
  });

  it("alerts from 7 days before the earliest end, and on an invalid token", () => {
    const info = { valid: true, scopes: [], expiresAt: "2027-01-01T00:00:00.000Z", dataAccessExpiresAt: "2027-01-31T00:00:00.000Z" };
    expect(metaTokenAlert(info, new Date("2026-12-23T23:00:00Z"))).toBeNull();
    expect(metaTokenAlert(info, new Date("2026-12-25T00:00:00Z"))).toMatchObject({ daysLeft: 7, endsAt: "2027-01-01T00:00:00.000Z" });
    expect(metaTokenAlert({ ...info, dataAccessExpiresAt: "2026-12-28T00:00:00.000Z" }, new Date("2026-12-25T00:00:00Z"))?.reason).toContain("data access");
    expect(metaTokenAlert({ ...info, expiresAt: null, dataAccessExpiresAt: null }, new Date())).toBeNull();
    expect(metaTokenAlert({ ...info, valid: false }, new Date())?.daysLeft).toBe(0);
  });
});

describe("scoring Meta ads", () => {
  const cand = (h: ReturnType<typeof adToHit>) => ({
    id: h.adId, brandId: brand.id, url: h.url, normalizedUrl: h.url, host: "www.facebook.com", registrableDomain: "facebook.com", firstSeen: "", lastSeen: "",
    title: h.title, description: h.text, seller: h.advertiser, retrieval: "discovered" as const,
    provenance: [{ source: "meta_ad_library" as const, query: h.query, at: "", detail: h.linkDomains.length ? `links to: ${h.linkDomains.join(", ")}` : undefined }],
  });

  it("puts a lookalike advertiser that sends people to an unknown shop with heavy discounts in the queue", () => {
    const a = assessListing(cand(adToHit({ id: "1", page_name: "Fixture Brand Outlet NL", ad_creative_bodies: ["Fixture Brand opheffingsuitverkoop -70%!"], ad_creative_link_captions: ["fixture-glunder.example"] }, "Fixture Brand")), brand);
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBeGreaterThanOrEqual(60);
    expect(a.signals.join(" ")).toContain("fixture-glunder.example");
  });

  it("leaves the brand's own page and authorized sellers alone", () => {
    expect(assessListing(cand(adToHit({ id: "3", page_name: "Fixture Brand", ad_creative_bodies: ["Fixture Brand -50%"] }, "Fixture Brand")), brand).score).toBe(0);
    const reseller = assessListing(cand(adToHit({ id: "2", page_name: "Fixture Babywinkel", ad_creative_bodies: ["Fixture Brand speelgoed"], ad_creative_link_captions: ["fixture-babywinkel.example"] }, "Fixture Brand")), brand);
    expect(reseller.category).toBe("potential_legitimate_reseller");
  });

  it("keeps agency or tool ads that name the brand as a client below the review threshold", () => {
    const a = assessListing(cand(adToHit({ id: "5", page_name: "Fixture Agency", ad_creative_bodies: ["Inside Fixture Brand's creator-to-paid setup"], ad_creative_link_captions: ["fixture-agency.example"] }, "Fixture Brand")), brand);
    expect(a.score).toBeLessThan(30);
    const shop = assessListing(cand(adToHit({ id: "6", page_name: "Fixture Deals", ad_creative_bodies: ["Fixture Brand -60% uitverkoop"], ad_creative_link_captions: ["fixture-deals.example"] }, "Fixture Brand")), brand);
    expect(shop.score).toBeGreaterThanOrEqual(30);
  });

  it("keeps an ordinary third-party ad below the review threshold", () => {
    const a = assessListing(cand(adToHit({ id: "4", page_name: "Fixture Speelgoedhuis", ad_creative_bodies: ["Fixture Brand houten speelgoed"] }, "Fixture Brand")), brand);
    expect(a.score).toBeLessThan(30);
  });
});

describe("Meta ad countries", () => {
  it("limits to the brand's countries with META_AD_COUNTRIES=brand", async () => {
    const { metaAdCountries } = await import("../src/discovery/sources/metaAds");
    const before = process.env.META_AD_COUNTRIES;
    process.env.META_AD_COUNTRIES = "brand";
    expect(metaAdCountries({ countries: ["nl", "be"] })).toEqual(["NL", "BE"]);
    process.env.META_AD_COUNTRIES = before;
    if (before === undefined) delete process.env.META_AD_COUNTRIES;
  });
});
