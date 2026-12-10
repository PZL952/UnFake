import { describe, expect, it } from "vitest";
import { Budget } from "../src/discovery/budget";
import { brandless, DESIGN_MARKETS, familyKey, planFamilies, runMarketSweep, sweepQueries } from "../src/discovery/marketSweep";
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
  it("builds a brand query per marketplace and brandless design queries on the cross-border ones", () => {
    const plan = { families: [{ key: "trein", refs: ["https://fixturetoys.com/img/train.jpg"], page: "", phrases: ["wooden pastel toy train"], phraseSource: "manual" as const }] };
    const q = sweepQueries(brand, plan, ["temu.com", "etsy.com"]);
    expect(q.map((x) => x.q)).toEqual(['site:temu.com "Fixture Toys" trein', 'site:etsy.com "Fixture Toys" trein', "site:temu.com wooden pastel toy train"]);
    expect(q[2]?.refs).toEqual(["https://fixturetoys.com/img/train.jpg"]);
    expect(sweepQueries(brand, undefined, ["temu.com"])).toHaveLength(1);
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

  it("does not judge without any product photo, and never twice within 30 days", async () => {
    const store = new Map<string, Candidate>();
    const hit = { url: "https://www.etsy.com/listing/1234567890/fixture-train", title: "Train", thumb: "https://thumbs.example/d.jpg", rank: 1 };
    let calls = 0;
    const judge = async () => {
      calls++;
      return { sameDesign: true, samePhoto: false, brandVisible: true, confidence: 0.8, model: "m" };
    };
    const opts = { deadlineAt: Date.now() + 600_000, search: async () => [hit], image: async () => "data:image/jpeg;base64,AA==", judge, writer: null };
    const noPhoto = await runMarketSweep({ ...brand, products: [] }, store, new Budget(), opts);
    expect(String(noPhoto.metrics.marketJudge)).toContain("no official product photos");
    await runMarketSweep(brand, store, new Budget(), opts);
    await runMarketSweep(brand, store, new Budget(), opts);
    expect(calls).toBe(1);
  });
});

describe("marketplace sweep without manual input", () => {
  // No photos and no phrases entered: everything comes from the last scan's official photos and AI phrases.
  const auto = { ...brand, products: [], marketQuery: undefined };
  const scanRefs = [
    { image: "https://fixturetoys.com/img/train-1.jpg", page: "https://fixturetoys.com/nl-nl/fixturetoys-houten-trein-pastel/" },
    { image: "https://fixturetoys.com/img/train-2.jpg", page: "https://fixturetoys.com/nl-nl/trein-blauw-PM0001.html" },
    { image: "https://fixturetoys.com/img/rabbit.jpg", page: "https://fixturetoys.com/nl-nl/knuffel-konijn/" },
    { image: "https://fixturetoys.com/img/train-3.jpg", page: "https://fixturetoys.com/nl-nl/trein-rood/" },
  ];

  it("groups the official photos into core product families, most photographed first", () => {
    expect(familyKey("https://fixturetoys.com/nl-nl/fixturetoys-houten-trein-pastel/", auto)).toBe("houten");
    expect(familyKey("https://fixturetoys.com/us-en/strollers/fixturetoys-fox-5-renew-2-in-1-stroller-PM007634.html", auto)).toBe("fox");
    expect(familyKey("https://fixturetoys.com/en-nl/miniwallet-vintage-oak/", auto)).toBe("miniwallet");
    const f = planFamilies(scanRefs, auto);
    expect(f[0]).toMatchObject({ key: "trein", refs: ["https://fixturetoys.com/img/train-2.jpg", "https://fixturetoys.com/img/train-3.jpg"] });
    expect(f.map((x) => x.key)).toEqual(["trein", "houten", "knuffel"]);
  });

  it("strips the brand from AI phrases", () => {
    expect(brandless("Fixture Toys wooden pastel train", auto)).toBe("wooden pastel train");
    expect(brandless("fixturetoys", auto)).toBeUndefined();
  });

  it("writes phrases once per set of photos, reuses searches made in the last days and lets the operator override", async () => {
    const store = new Map<string, Candidate>();
    const searched: string[] = [];
    let writes = 0;
    const opts = {
      deadlineAt: Date.now() + 600_000,
      scanRefs,
      search: async (q: string) => {
        searched.push(q);
        return [{ url: `https://www.temu.com/goods.html?goods_id=${601099500000000 + searched.length}`, title: "Pastel wooden train", thumb: `https://thumbs.example/${searched.length}.jpg`, rank: 1 }];
      },
      image: async (u: string) => `data:image/jpeg;base64,${Buffer.from(u).toString("base64")}`,
      judge: async () => ({ sameDesign: true, samePhoto: false, brandVisible: false, confidence: 0.9, model: "m" }),
      writer: async (_b: unknown, family: string) => {
        writes++;
        return [`Fixture Toys ${family} pastel wooden toy`, `${family} pull along wooden toy`, "x"];
      },
    };
    const first = await runMarketSweep(auto, store, new Budget(), opts);
    expect(writes).toBe(3);
    expect(first.plan.refSource).toBe("scan");
    expect(first.plan.families[0]?.phrases[0]).toBe("trein pastel wooden toy");
    const design = searched.filter((q) => q.includes("pastel wooden toy") || q.includes("pull along"));
    expect(design.length).toBeGreaterThan(0);
    expect(design.every((q) => DESIGN_MARKETS.some((m) => q.startsWith(`site:${m} `)))).toBe(true);
    expect(new Set(searched).size).toBe(searched.length);
    // A listing found by a design query is compared with that family's photos.
    const copy = first.touched.find((c) => c.provenance.some((p) => p.query.includes("trein pastel")));
    expect(copy?.designCheck?.references).toEqual(["https://fixturetoys.com/img/train-2.jpg", "https://fixturetoys.com/img/train-3.jpg"]);

    // Next sweep, same photos, within the cache window: no new phrases, no paid searches, listings reused.
    const before = searched.length;
    const second = await runMarketSweep(auto, store, new Budget(), { ...opts, previousPlan: first.plan });
    expect(writes).toBe(3);
    expect(searched.length).toBe(before);
    expect(second.touched.length).toBe(first.touched.length);
    expect(String(second.metrics.marketQueriesCached)).toMatch(/not paid again/);

    // Operator override lines replace the AI phrases.
    const manual = await runMarketSweep({ ...auto, marketQuery: "Fixture Toys rainbow stacking train\nwooden train pastel" }, new Map(), new Budget(), { ...opts, previousPlan: first.plan });
    expect(manual.plan.families.every((f) => f.phraseSource === "manual" && f.phrases[0] === "rainbow stacking train")).toBe(true);
  });

  it("reads the official site when no scan has read photos yet", async () => {
    let collected = 0;
    const r = await runMarketSweep(auto, new Map(), new Budget(), {
      deadlineAt: Date.now() + 600_000,
      search: async () => [],
      judge: null,
      writer: null,
      collect: async () => {
        collected++;
        return scanRefs.slice(0, 1);
      },
    });
    expect(collected).toBe(1);
    expect(r.plan.refSource).toBe("site");
    // The next sweep keeps those photos instead of reading the site again.
    const again = await runMarketSweep(auto, new Map(), new Budget(), {
      deadlineAt: Date.now() + 600_000,
      search: async () => [],
      judge: null,
      writer: null,
      previousPlan: r.plan,
      collect: async () => {
        collected++;
        return [];
      },
    });
    expect(collected).toBe(1);
    expect(again.plan.refSource).toBe("site");
    expect(again.plan.refsKey).toBe(r.plan.refsKey);
  });
});
