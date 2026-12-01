import { afterEach, describe, expect, it, vi } from "vitest";

// Fake Graph API: two pages of ads for one search term. Brand, pages, ads and domains are fictional.
const calls: string[] = [];
vi.mock("../src/discovery/net", () => ({
  getJson: async (url: string) => {
    calls.push(url);
    if (url.includes("fixture-bad-token")) return { status: 400, json: { error: { code: 190, message: "Invalid OAuth access token." } } };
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

const { adToHit, captionDomain, searchMetaAds, MetaAdsError } = await import("../src/discovery/sources/metaAds");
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

  it("does nothing without a token", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "");
    expect(await searchMetaAds(brand, new Budget())).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("searches active ads in the brand's countries by exact phrase and follows one page", async () => {
    vi.stubEnv("META_AD_LIBRARY_TOKEN", "fixture-token");
    const hits = await searchMetaAds(brand, new Budget());
    expect(hits.map((h) => h.adId)).toEqual(["1", "2", "3"]);
    const first = new URL(calls[0] as string);
    expect(first.pathname).toBe("/v27.0/ads_archive");
    expect(first.searchParams.get("search_terms")).toBe("Fixture Brand");
    expect(first.searchParams.get("search_type")).toBe("KEYWORD_EXACT_PHRASE");
    expect(first.searchParams.get("ad_reached_countries")).toBe('["NL","BE"]');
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

  it("keeps an ordinary third-party ad below the review threshold", () => {
    const a = assessListing(cand(adToHit({ id: "4", page_name: "Fixture Speelgoedhuis", ad_creative_bodies: ["Fixture Brand houten speelgoed"] }, "Fixture Brand")), brand);
    expect(a.score).toBeLessThan(30);
  });
});
