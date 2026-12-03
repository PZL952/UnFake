import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake DataForSEO: one advertisers task and one ads task. Advertisers, ids and domains are fictional.
const posted: { path: string; body: unknown }[] = [];
vi.mock("../src/discovery/net", () => ({
  sleep: async () => {},
  getJson: async (url: string, init: { body?: string } = {}) => {
    const path = url.replace("https://api.dataforseo.com/v3/", "");
    if (path.endsWith("/task_post")) {
      posted.push({ path, body: JSON.parse(init.body ?? "[]")[0] });
      return { status: 200, json: { status_code: 20000, tasks: [{ id: path.includes("ads_search") ? "t-ads" : "t-adv", status_code: 20100, status_message: "Task Created." }] } };
    }
    if (path.endsWith("/t-adv"))
      return {
        status: 200,
        json: {
          status_code: 20000,
          tasks: [{ id: "t-adv", status_code: 20000, status_message: "Ok.", result: [{ items: [
            { type: "ads_advertiser", title: "Fixture Brand B.V.", advertiser_id: "AR1", verified: true, approx_ads_count: 120, location: "NL" },
            { type: "ads_multi_account_advertiser", title: "Fixture Brand Outlet", advertisers: [{ advertiser_id: "AR2", verified: false, approx_ads_count: 8 }] },
            { type: "ads_domain", domain: "fixturebrand.example" },
          ] }] }],
        },
      };
    if (path.endsWith("/t-ads"))
      return {
        status: 200,
        json: {
          status_code: 20000,
          tasks: [{ id: "t-ads", status_code: 20000, status_message: "Ok.", result: [{ items: [
            { type: "ads_search", advertiser_id: "AR2", creative_id: "CR1", title: "Fixture Brand Outlet", url: "https://adstransparency.google.com/advertiser/AR2/creative/CR1", verified: false, format: "image", preview_image: { url: "https://tpc.fixture.example/x.jpg" }, first_shown: "2026-11-01 00:00:00 +00:00", last_shown: "2026-12-02 00:00:00 +00:00" },
          ] }] }],
        },
      };
    return { status: 404, json: null };
  },
}));

const { googleAdvertisers, googleAds } = await import("../src/discovery/sources/search");
const { findGoogleAdvertisers } = await import("../src/discovery/pipeline");
const { assessGoogleAdvertiser, assessDomainCandidate } = await import("../src/discovery/score");
const { Budget } = await import("../src/discovery/budget");
const { BrandProfileSchema } = await import("../src/discovery/types");

const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Brand", domainTokens: ["fixturebrand"], officialDomains: ["fixturebrand.example"] });

describe("Google Ads Transparency via DataForSEO", () => {
  beforeEach(() => {
    vi.stubEnv("DATAFORSEO_LOGIN", "fixture-login");
    vi.stubEnv("DATAFORSEO_PASSWORD", "fixture-password");
    posted.length = 0;
  });

  it("reads advertisers (single and multi-account) and charges one normal-priority task", async () => {
    const budget = new Budget();
    const list = await googleAdvertisers("Fixture Brand", budget);
    expect(list.map((a) => [a.advertiserId, a.name, a.verified])).toEqual([["AR1", "Fixture Brand B.V.", true], ["AR2", "Fixture Brand Outlet", false]]);
    expect(posted[0]).toEqual({ path: "serp/google/ads_advertisers/task_post", body: { priority: 1, keyword: "Fixture Brand" } });
    expect(budget.report().find((u) => u.provider === "dataforseo")?.estUsd).toBeCloseTo(0.0006);
  });

  it("reads ads of a domain", async () => {
    const ads = await googleAds({ domain: "fixture-outlet.example" }, new Budget());
    expect(posted[0]?.body).toEqual({ priority: 1, target: "fixture-outlet.example", depth: 40 });
    expect(ads[0]).toMatchObject({ advertiserId: "AR2", creativeId: "CR1", format: "image", previewImage: "https://tpc.fixture.example/x.jpg", verified: false });
  });

  it("keeps advertisers named like the brand and fetches their ads in one task", async () => {
    const r = await findGoogleAdvertisers(brand, new Budget());
    expect(r.named.map((a) => a.advertiserId)).toEqual(["AR1", "AR2"]);
    expect(posted[1]?.body).toEqual({ priority: 1, advertiser_ids: ["AR1", "AR2"], depth: 40 });
    expect(r.creatives).toHaveLength(1);
  });
});

describe("scoring Google advertisers", () => {
  const cand = (name: string, verified?: boolean, creatives = 0) => ({
    id: name, brandId: brand.id, url: "", normalizedUrl: "", host: "adstransparency.google.com", registrableDomain: "google.com", firstSeen: "", lastSeen: "",
    retrieval: "discovered" as const, provenance: [], seller: name,
    googleAds: { advertisers: [{ id: "AR", name, verified }], creatives: Array.from({ length: creatives }, (_, i) => ({ advertiserId: "AR", creativeId: `C${i}` })), checkedAt: "" },
  });

  it("treats the brand's own name (legal form ignored) as probably the brand, below review", () => {
    expect(assessGoogleAdvertiser(cand("Fixture Brand B.V.", true), brand).score).toBeLessThan(30);
  });

  it("queues an unverified advertiser that adds words to the brand name", () => {
    const a = assessGoogleAdvertiser(cand("Fixture Brand Outlet", false, 2), brand);
    expect(a.category).toBe("suspected_impersonation");
    expect(a.score).toBe(50);
  });

  it("adds a Google ads signal to a suspicious domain", () => {
    const c = {
      id: "d", brandId: brand.id, url: "https://fixture-brand-outlet.example/", normalizedUrl: "https://fixture-brand-outlet.example/", host: "fixture-brand-outlet.example", registrableDomain: "fixture-brand-outlet.example",
      firstSeen: "", lastSeen: "", retrieval: "discovered" as const, provenance: [{ source: "permutation_dns" as const, query: "x", at: "" }],
      domain: { resolves: true, a: ["203.0.113.1"], mx: false, registeredAt: new Date(Date.now() - 10 * 86_400_000).toISOString() },
    };
    const base = assessDomainCandidate(c, brand);
    const withAds = assessDomainCandidate({ ...c, googleAds: { advertisers: [{ id: "AR2", name: "Fixture Brand Outlet" }], creatives: [{ advertiserId: "AR2", creativeId: "CR1" }], checkedAt: "" } }, brand);
    if (base.score >= 30) {
      expect(withAds.score).toBe(Math.min(100, base.score + 5));
      expect(withAds.signals.at(-1)).toContain("runs Google ads");
    } else expect(withAds).toEqual(base);
  });
});
