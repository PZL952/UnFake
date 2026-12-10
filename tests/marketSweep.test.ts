import { describe, expect, it } from "vitest";
import { Budget } from "../src/discovery/budget";
import { runMarketSweep, sweepQueries } from "../src/discovery/marketSweep";
import { reassessCandidates } from "../src/discovery/pipeline";
import type { ImageHit } from "../src/discovery/sources/search";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";

// Fictional brand, fictional listing URLs on real marketplace domains (never fetched: search and images are mocked).
const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixture Toys",
  domainTokens: ["fixturetoys"],
  officialDomains: ["fixturetoys.com"],
  categoryTerms: ["trein"],
  products: [{ name: "Houten trein", image: "https://fixturetoys.com/img/train.jpg" }],
  marketQuery: "wooden pastel toy train",
});

describe("marketplace sweep", () => {
  it("builds a brand query and the operator's design query per marketplace", () => {
    const q = sweepQueries(brand, ["temu.com", "etsy.com"]);
    expect(q.map((x) => x.q)).toEqual([
      'site:temu.com "Fixture Toys" trein',
      "site:temu.com wooden pastel toy train",
      'site:etsy.com "Fixture Toys" trein',
      "site:etsy.com wooden pastel toy train",
    ]);
    expect(sweepQueries({ ...brand, marketQuery: undefined }, ["temu.com"])).toHaveLength(1);
  });

  it("keeps marketplace listings, judges thumbnails and keeps unbranded same-design copies on the watchlist", async () => {
    const hits: Record<string, ImageHit[]> = {
      "site:temu.com wooden pastel toy train": [
        { url: "https://www.temu.com/goods.html?goods_id=601099512345678", title: "Pastel wooden train set", thumb: "https://thumbs.example/a.jpg", rank: 1 },
        { url: "https://www.temu.com/goods.html?goods_id=601099599999999", title: "Plastic car", thumb: "https://thumbs.example/b.jpg", rank: 2 },
        { url: "https://seller.temu.com/help", title: "Help", thumb: "https://thumbs.example/c.jpg", rank: 3 },
      ],
    };
    const store = new Map<string, Candidate>();
    const judged: string[] = [];
    const r = await runMarketSweep(brand, store, new Budget(), {
      deadlineAt: Date.now() + 600_000,
      search: async (q) => hits[q] ?? [],
      image: async (u) => `data:image/jpeg;base64,${Buffer.from(u).toString("base64")}`,
      judge: async (_refs, thumb) => {
        const u = Buffer.from(thumb.split(",")[1] as string, "base64").toString();
        judged.push(u);
        return { sameDesign: u.endsWith("a.jpg"), samePhoto: false, brandVisible: false, confidence: 0.9, model: "fixture-model" };
      },
    });
    // seller.temu.com is a temu.com host too, but help pages are not listings: kept as a candidate, assessed as non-listing.
    expect(r.touched.length).toBe(3);
    expect(judged.sort()).toEqual(["https://thumbs.example/a.jpg", "https://thumbs.example/b.jpg", "https://thumbs.example/c.jpg"]);
    reassessCandidates(r.touched, brand);
    const byUrl = (part: string) => r.touched.find((c) => c.url.includes(part)) as Candidate;
    const copy = byUrl("601099512345678");
    expect(copy.assessment?.category).toBe("suspected_copied_content");
    // Unbranded same design: watchlist (20-29), below the review queue; logo visible would be review.
    expect(copy.assessment?.score).toBeGreaterThanOrEqual(20);
    expect(copy.assessment?.score).toBeLessThan(30);
    expect(copy.assessment?.signals.join(" ")).toContain("AI (advisory): same design");
    const other = byUrl("601099599999999");
    expect(other.assessment?.score).toBeLessThanOrEqual(5);
    expect(r.metrics.marketSameDesign).toBe(1);
  });

  it("does not judge without a product photo, and never twice within 30 days", async () => {
    const store = new Map<string, Candidate>();
    const hit = { url: "https://www.etsy.com/listing/1234567890/fixture-train", title: "Train", thumb: "https://thumbs.example/d.jpg", rank: 1 };
    let calls = 0;
    const judge = async () => {
      calls++;
      return { sameDesign: true, samePhoto: false, brandVisible: true, confidence: 0.8, model: "m" };
    };
    const opts = { deadlineAt: Date.now() + 600_000, search: async () => [hit], image: async () => "data:image/jpeg;base64,AA==", judge };
    const noPhoto = await runMarketSweep({ ...brand, products: [] }, store, new Budget(), opts);
    expect(String(noPhoto.metrics.marketJudge)).toContain("no product photo");
    await runMarketSweep(brand, store, new Budget(), opts);
    await runMarketSweep(brand, store, new Budget(), opts);
    expect(calls).toBe(1);
  });
});
