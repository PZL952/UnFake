// biome-ignore-all lint: one-off trial helper (docs/MARKET_SWEEP.md), not app code
/**
 * Small targeted marketplace sweep for one research brand, from the container (not prod data):
 *   pnpm tsx scripts/market-bench/sweep-trial.ts <brand-id> <scan-store.json> <out.json>
 * Step 1 checks the AI provider (preflight) and writes the phrases only; step 2 runs a reduced sweep (env
 * MARKET_SWEEP_TOP / MARKET_SWEEP_DESIGN_QUERIES) with the scan's official photos and compares the listings with the
 * listings the full scan already had. Paid calls go through Budget like in prod.
 */
import { readFile, writeFile } from "node:fs/promises";
import { Budget } from "../../src/discovery/budget";
import { AiHealth, aiJudge, aiPhraseWriter, buildSweepPlan, prepareImage, runMarketSweep } from "../../src/discovery/marketSweep";
import { reassessCandidates } from "../../src/discovery/pipeline";
import { listingKey } from "../../src/discovery/score";
import { BrandProfileSchema, type Candidate } from "../../src/discovery/types";

const [id, storeFile, out] = process.argv.slice(2) as [string, string, string];
const brand = BrandProfileSchema.parse(JSON.parse(await readFile(`fixtures/brands/${id}.json`, "utf8")));
brand.products = brand.products.map((p) => ({ ...p, image: undefined }));
brand.marketQuery = undefined;
const scan = JSON.parse(await readFile(storeFile, "utf8")) as { metrics: Record<string, string>; candidates: Candidate[] };
const scanRefs = (JSON.parse(scan.metrics.referencePhotos ?? "[]") as { image: string; page: string }[]).map((r) => ({ image: r.image, page: r.page }));
const budget = new Budget({ maxPaidRequests: 30, maxAiCalls: 400, maxEstimatedUsd: 0.5, maxFreeRequests: 4000 });

// Step 1: preflight and phrases only (no searches).
const health = new AiHealth();
const judge = aiJudge(budget);
const t0 = Date.now();
let preflight = "";
const plan = await buildSweepPlan(brand, budget, {
  scanRefs,
  writer: aiPhraseWriter(budget),
  health,
  log: console.log,
  ready: async (refs) => {
    const img = await prepareImage(refs[0] as string, budget);
    if (!img.data) {
      preflight = `reference not readable: ${img.error}`;
      return false;
    }
    try {
      const j = await judge?.([img.data], img.data, brand);
      preflight = `ok: official photo vs itself -> ${JSON.stringify(j)}`;
      return true;
    } catch (e) {
      preflight = `failed: ${(e as Error).message}`;
      return false;
    }
  },
});
const step1 = { seconds: (Date.now() - t0) / 1000, preflight, families: plan.families, aiCalls: health.calls, aiErrors: health.errorSummary() };
console.log(JSON.stringify(step1, null, 1));
if (!plan.families.some((f) => f.phraseSource === "ai")) {
  await writeFile(out, JSON.stringify({ brand: id, step1 }, null, 1));
  throw new Error("phrase generation failed: not running the sweep");
}

// Step 2: reduced sweep with the stored plan (phrases are reused, not written again).
const store = new Map<string, Candidate>();
const t1 = Date.now();
const r = await runMarketSweep(brand, store, budget, { deadlineAt: Date.now() + 720_000, log: console.log, scanRefs, previousPlan: { ...plan, searched: {}, pending: {} } });
reassessCandidates(r.touched, brand);
const scanKeys = new Set(scan.candidates.map((c) => listingKey(c.url)).filter(Boolean));
const scanUrls = new Set(scan.candidates.map((c) => c.normalizedUrl));
const listings = r.touched.map((c) => ({
  url: c.url,
  title: c.title,
  found: c.provenance.filter((p) => p.source === "market_sweep").map((p) => p.detail),
  thumb: c.listing?.seenThumb ?? c.imageUrl,
  sourceImage: c.listing?.sourceImage,
  seller: c.seller ?? null,
  designCheck: c.designCheck ? { sameDesign: c.designCheck.sameDesign, samePhoto: c.designCheck.samePhoto, brandVisible: c.designCheck.brandVisible, confidence: c.designCheck.confidence, references: c.designCheck.references } : null,
  designCheckError: c.designCheckError?.reason ?? null,
  category: c.assessment?.category,
  score: c.assessment?.score,
  inFullScan: scanUrls.has(c.normalizedUrl) || (listingKey(c.url) ? scanKeys.has(listingKey(c.url)) : false),
}));
const usage = budget.report();
const scanMarket = scan.candidates.filter((c) => listingKey(c.url));
await writeFile(
  out,
  JSON.stringify(
    {
      brand: id,
      step1,
      step2: { seconds: (Date.now() - t1) / 1000, metrics: { ...r.metrics, marketPlan: undefined }, aiStatus: r.aiStatus },
      usage,
      fullScanListings: scanMarket.length,
      fullScanListingsInQueue: scanMarket.filter((c) => (c.assessment?.score ?? 0) >= 30).length,
      listings,
    },
    null,
    1,
  ),
);
console.log(JSON.stringify({ metrics: { ...r.metrics, marketPlan: undefined }, usage }, null, 1));
