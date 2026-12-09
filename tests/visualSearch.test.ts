import { describe, expect, it } from "vitest";
import { Budget, BudgetExceeded } from "../src/discovery/budget";
import { reverseIpStep, SHARED_HOST_DOMAINS } from "../src/discovery/reverseIp";
import { parseLens, parseVision } from "../src/discovery/sources/visualSearch";
import { sscdEnabled, sscdSimilarity } from "../src/discovery/sscd";
import { BrandProfileSchema, type Candidate, isPhotoSource } from "../src/discovery/types";
import { engineVersion } from "../src/discovery/version";

const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Brand", domainTokens: ["fixturebrand"], officialDomains: ["fixturebrand.example"] });
const IMG = "https://fixturebrand.example/p/1.jpg";

describe("visual search providers", () => {
  it("keeps Cloud Vision's four result types apart and skips shared image hosts", () => {
    const r = parseVision(IMG, {
      pagesWithMatchingImages: [
        { url: "https://fixture-fake.example/p", pageTitle: "<b>Fixture</b> sale", fullMatchingImages: [{ url: "https://fixture-fake.example/i.jpg" }] },
        { url: "https://fixture-blog.example/a", partialMatchingImages: [{ url: "https://fixture-blog.example/b.jpg" }] },
        { url: "javascript:alert(1)" },
      ],
      fullMatchingImages: [{ url: "https://fixture-fake.example/i.jpg" }, { url: "https://img.fixture-cdnshop.example/x.jpg" }, { url: "https://cdn.shopify.com/s/x.jpg" }],
      partialMatchingImages: [{ url: "https://fixture-other.example/y.jpg" }],
      visuallySimilarImages: [{ url: "https://fixture-similar.example/z.jpg" }],
    });
    expect(r.hits.map((h) => [h.url, h.match])).toEqual([
      ["https://fixture-fake.example/p", "page_full"],
      ["https://fixture-blog.example/a", "page_partial"],
      ["https://img.fixture-cdnshop.example/", "full_image"],
      ["https://fixture-other.example/", "partial_image"],
      ["https://fixture-similar.example/", "similar_image"],
    ]);
    expect(r.hits[0]).toMatchObject({ title: "Fixture sale", imageUrl: "https://fixture-fake.example/i.jpg", source: "gcv_web_detection", query: IMG });
    expect(r.counts).toEqual({ pages: 3, fullImages: 3, partialImages: 1, similarImages: 1 });
  });

  it("reads Lens exact matches with thumbnail, seller and price, deduplicated and capped", () => {
    const hits = parseLens(
      IMG,
      [
        { link: "https://fixture-fake.example/p", title: "Fixture Brand outlet", source: "Fixture Fake", thumbnail: "https://serpapi.example/t.jpg", price: "€ 9,95", extracted_price: 9.95 },
        { link: "https://fixture-fake.example/p", title: "dup" },
        { link: "ftp://x.example/" },
        { link: "https://fixture-shop2.example/q" },
      ],
      10,
    );
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ source: "serpapi_lens", match: "exact", seller: "Fixture Fake", price: 9.95, currency: "EUR", imageUrl: "https://serpapi.example/t.jpg" });
    expect(parseLens(IMG, [{ link: "https://a.example/" }, { link: "https://b.example/" }], 1)).toHaveLength(1);
  });

  it("treats all photo providers as photo sources", () => {
    expect(["dataforseo_search_by_image", "gcv_web_detection", "serpapi_lens"].every((s) => isPhotoSource(s as never))).toBe(true);
    expect(isPhotoSource("dataforseo_google_organic")).toBe(false);
  });
});

describe("provider budgets", () => {
  it("caps a provider on its own, outside the shared paid limit, still within the USD limit", () => {
    const b = new Budget({ maxPaidRequests: 1, maxAiCalls: 0, maxEstimatedUsd: 0.06, maxFreeRequests: 10 });
    b.setProviderCap("serpapi_lens", 2);
    b.spend("serpapi_lens", "paid", 0.025);
    b.spend("serpapi_lens", "paid", 0.025);
    expect(() => b.spend("serpapi_lens", "paid", 0.025)).toThrow(BudgetExceeded);
    b.spend("dataforseo", "paid", 0.001); // the shared limit is untouched by the capped provider
    expect(() => b.spend("dataforseo", "paid", 0.001)).toThrow(BudgetExceeded);
    b.setProviderCap("google_vision", 5);
    expect(() => b.spend("google_vision", "paid", 0.02)).toThrow(/spend limit/);
    expect(b.remaining("serpapi_lens")).toBe(0);
  });
});

describe("reverse IP", () => {
  const cand = (domain: string, score: number, ip: string, extra: Partial<Candidate> = {}): Candidate => ({
    id: domain, brandId: brand.id, url: `https://${domain}/`, normalizedUrl: `https://${domain}/`, host: domain, registrableDomain: domain, firstSeen: "", lastSeen: "",
    provenance: [{ source: "permutation_dns", query: domain, at: "2026-12-01T00:00:00Z" }], retrieval: "retrieved",
    domain: { resolves: true, a: [ip], mx: false }, assessment: { category: "suspected_fake_webshop", score, signals: [], missingEvidence: [], nextStep: "", lane: "active" }, ...extra,
  }) as Candidate;

  it("looks up only strongly suspicious seeds, skips shared infrastructure and shared hosting, depth 1", async () => {
    const store = new Map<string, Candidate>([
      ["a", cand("fixturebrand-outlet.example", 70, "203.0.113.10")],
      ["b", cand("fixturebrand-cdn.example", 65, "198.51.100.1")],
      ["c", cand("fixturebrand-shared.example", 60, "198.51.100.2")],
      ["d", cand("fixture-low.example", 20, "203.0.113.99")],
      ["e", cand("fixture-found-by-rip.example", 80, "203.0.113.50", { provenance: [{ source: "reverse_ip", query: "203.0.113.10", at: "2026-11-01T00:00:00Z" }] })],
    ]);
    const looked: string[] = [];
    const added: string[] = [];
    const r = await reverseIpStep(brand, store, new Budget(), (d) => {
      added.push(d);
      return true;
    }, {
      networkOf: async (ip) => (ip === "198.51.100.1" ? "CLOUDFLARENET" : "FIXTURE-VPS"),
      lookup: async (ip) => {
        looked.push(ip);
        if (ip === "198.51.100.2") return { domains: Array.from({ length: SHARED_HOST_DOMAINS + 5 }, (_, i) => `site${i}.example`) };
        return { domains: ["fixturebrand-outlet.example", "fixture-shop-de.example", "www.fixture-shop-fr.example"] };
      },
      now: Date.parse("2026-12-08T00:00:00Z"),
    });
    expect(looked).toEqual(["203.0.113.10", "198.51.100.2"]);
    expect(added).toEqual(["fixture-shop-de.example", "fixture-shop-fr.example"]);
    expect(r.skipped.join(" ")).toMatch(/shared infrastructure.*shared hosting/);
  });

  it("does not look up an IP again within the recheck period, and stops at a quota message", async () => {
    const store = new Map<string, Candidate>([
      ["a", cand("fixturebrand-outlet.example", 70, "203.0.113.10")],
      ["x", cand("fixture-earlier.example", 0, "203.0.113.200", { provenance: [{ source: "reverse_ip", query: "203.0.113.10", at: "2026-12-05T00:00:00Z" }] })],
      ["b", cand("fixturebrand-two.example", 69, "203.0.113.11")],
      ["c", cand("fixturebrand-three.example", 68, "203.0.113.12")],
    ]);
    const looked: string[] = [];
    const r = await reverseIpStep(brand, store, new Budget(), () => true, {
      networkOf: async () => "FIXTURE-VPS",
      lookup: async (ip) => {
        looked.push(ip);
        return { domains: [], note: "API count exceeded" };
      },
      now: Date.parse("2026-12-08T00:00:00Z"),
    });
    expect(looked).toEqual(["203.0.113.11"]);
    expect(r.errors[0]).toMatch(/exceeded/);
  });
});

describe("SSCD and version", () => {
  it("compares normalised descriptors and can be switched off", () => {
    expect(sscdSimilarity(Float32Array.from([0.6, 0.8]), Float32Array.from([0.6, 0.8]))).toBeCloseTo(1);
    const before = process.env.SSCD_ENABLED;
    process.env.SSCD_ENABLED = "0";
    expect(sscdEnabled()).toBe(false);
    process.env.SSCD_ENABLED = before;
  });

  it("names the engine version and commit", () => {
    process.env.GIT_COMMIT_SHA = "0123456789abcdef";
    expect(engineVersion()).toMatch(/\(0123456789ab\)$/);
    delete process.env.GIT_COMMIT_SHA;
  });
});

describe("SSCD second stage on real model", () => {
  // A textured synthetic picture (shapes and gradients), a zoomed copy on a new background, and a different picture.
  const scene = (seed: number) => {
    const shapes = Array.from({ length: 14 }, (_, i) => {
      const x = (i * 97 + seed * 31) % 560, y = (i * 53 + seed * 17) % 380, c = ["#c0392b", "#2980b9", "#27ae60", "#8e44ad", "#f39c12", "#16a085"][(i + seed) % 6];
      return i % 2 ? `<circle cx="${x + 20}" cy="${y + 20}" r="${18 + (i % 5) * 6}" fill="${c}"/>` : `<rect x="${x}" y="${y}" width="${30 + (i % 4) * 15}" height="${25 + (i % 3) * 12}" fill="${c}" transform="rotate(${i * 13} ${x} ${y})"/>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="420"><defs><linearGradient id="g"><stop offset="0" stop-color="#fafafa"/><stop offset="1" stop-color="#d8d8d8"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${shapes}</svg>`;
  };
  it.runIf(sscdEnabled())("finds a zoomed copy on a new background that hashes miss, not a different picture", async () => {
    const sharp = (await import("sharp")).default;
    const { compareImages, checkPagePhoto, fingerprint } = await import("../src/discovery/photoMatch");
    const { sscdEmbedding, SSCD_MIN } = await import("../src/discovery/sscd");
    const orig = await sharp(Buffer.from(scene(1))).png().toBuffer();
    const zoom = await sharp(orig).extract({ left: 45, top: 30, width: 510, height: 357 }).extend({ top: 24, bottom: 24, left: 30, right: 30, background: "#1b3a5b" }).jpeg({ quality: 70 }).toBuffer();
    const rings = Array.from({ length: 9 }, (_, i) => `<circle cx="300" cy="210" r="${200 - i * 22}" fill="${i % 2 ? "#f4f1ea" : "#2d2a26"}"/>`).join("");
    const other = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="420"><rect width="100%" height="100%" fill="#f4f1ea"/>${rings}</svg>`)).png().toBuffer();
    const o = await fingerprint(orig, { windows: true });
    const [fz, fo] = [await fingerprint(zoom), await fingerprint(other)];
    if (!o || !fz || !fo) throw new Error("fingerprint failed");
    const [eo, ez, ex] = [await sscdEmbedding(orig), await sscdEmbedding(zoom), await sscdEmbedding(other)];
    if (!eo || !ez || !ex) throw new Error("sscd failed");
    expect(sscdSimilarity(eo, ez)).toBeGreaterThanOrEqual(SSCD_MIN);
    expect(sscdSimilarity(eo, ex)).toBeLessThan(SSCD_MIN);
    const prints: Record<string, typeof fz> = { "https://fixture-shop.example/z.jpg": fz, "https://fixture-shop.example/o.jpg": fo };
    const embeds: Record<string, Float32Array> = { "https://fixture-shop.example/z.jpg": ez, "https://fixture-shop.example/o.jpg": ex };
    const hashOnly = compareImages(o, fz).verdict;
    const check = await checkPagePhoto(o, Object.keys(prints), new Budget(), {
      fingerprint: async (u) => prints[u],
      officialSscd: async () => eo,
      sscd: async (u) => embeds[u],
    });
    expect(check.matched).toBe(true);
    if (hashOnly === "no_copy") expect(check.via).toBe("sscd");
    expect(check.bestImage).toBe("https://fixture-shop.example/z.jpg");
  }, 60000);
});
