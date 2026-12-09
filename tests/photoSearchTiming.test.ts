import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

// Regression for the 2026-12-09 production scan: photo search (Cloud Vision / Lens) ran only after the DataForSEO
// search wait, had under 4 minutes left and was skipped, and the skip reason was overwritten with "no reference photos".
// Every provider is faked here; brand, photos and domains are fictional.
const events: string[] = [];
let visionCalled: () => void = () => {};
const visionSeen = new Promise<void>((r) => {
  visionCalled = r;
});

vi.mock("../src/discovery/officialPhotos", async (orig) => ({
  ...(await orig<typeof import("../src/discovery/officialPhotos")>()),
  officialProperties: async () => ({ social: [], domains: [], via: [] }),
  collectOfficialPhotos: async () => ({
    photos: [],
    references: [{ image: "https://fixture-brand.example/a.jpg", page: "https://fixture-brand.example/p/a", reason: "fixture" }],
    productPages: 1,
    pagesFetched: 1,
    dropped: 0,
  }),
}));
vi.mock("../src/discovery/sources/dns", async (orig) => ({
  ...(await orig<typeof import("../src/discovery/sources/dns")>()),
  isDelegated: async () => false,
}));
vi.mock("../src/discovery/sources/visualSearch", async (orig) => ({
  ...(await orig<typeof import("../src/discovery/sources/visualSearch")>()),
  visionConfigured: () => true,
  lensConfigured: () => false,
  visionWebDetection: async () => {
    events.push("vision");
    visionCalled();
    return { hits: [], counts: {} };
  },
}));
vi.mock("../src/discovery/sources/search", async (orig) => ({
  ...(await orig<typeof import("../src/discovery/sources/search")>()),
  dataForSeoConfigured: () => true,
  planQueries: () => [{ source: "dataforseo_google_organic", q: '"Fixture Brand"', country: "NL", language: "nl" }],
  // Queued DataForSEO tasks wait minutes in production; here the task finishes once photo search ran (or after 1 s).
  runSearch: async () => {
    await Promise.race([visionSeen, new Promise((r) => setTimeout(r, 1000))]);
    events.push("search done");
    return [];
  },
}));

const { runDiscovery } = await import("../src/discovery/pipeline");
const { Budget } = await import("../src/discovery/budget");
const { BrandProfileSchema } = await import("../src/discovery/types");

const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Brand", domainTokens: ["fixturebrand"], officialDomains: ["fixture-brand.example"] });
const opts = { typos: false, search: true, urlscanSearch: false, googleAds: false, reverseIp: false, nrd: [], cacheDir: join(tmpdir(), "unfake-test-photo-timing") };

describe("photo search timing in a scan", () => {
  it("runs Cloud Vision while the DataForSEO search waits, not after it", async () => {
    events.length = 0;
    const r = await runDiscovery(brand, new Map(), new Budget(), { ...opts, deadlineAt: Date.now() + 720_000 });
    expect(events).toEqual(["vision", "search done"]);
    expect(r.metrics.visualSearchSkipped).toBeUndefined();
    expect(String(r.metrics.visual_google_vision)).toMatch(/^1 photos searched/);
  });

  it("names the real reason when too little time is left (not 'no reference photos')", async () => {
    events.length = 0;
    const r = await runDiscovery(brand, new Map(), new Budget(), { ...opts, deadlineAt: Date.now() + 100_000 });
    expect(events).not.toContain("vision");
    expect(String(r.metrics.visualSearchSkipped)).toMatch(/less than 4 minutes left/);
  });
});
