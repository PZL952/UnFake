/**
 * Detection benchmark on research brands (fixtures/brands, not customers). Scores runs against hand labels in
 * docs/benchmark/labels.json; the engine never reads those labels. Usage:
 *   pnpm benchmark run --brands merrachi,loop-earplugs --out .cache/benchmark/after [--ai]   (paid: ~$0.06 per brand)
 *   pnpm benchmark reassess --in <run dir> --out <dir>   (no network: re-assess saved candidates with the current rules)
 *   pnpm benchmark score --in <dir>                       (metrics table; writes <dir>/summary.json)
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Budget } from "../src/discovery/budget";
import { isWithinDomains } from "../src/discovery/normalize";
import { nrdDays, reassessCandidates, runDiscovery } from "../src/discovery/pipeline";
import { listingKey, MARKETPLACE_DOMAINS } from "../src/discovery/score";
import { dataForSeoBalance } from "../src/discovery/sources/search";
import { type BrandProfile, BrandProfileSchema, type Candidate } from "../src/discovery/types";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { brands: { type: "string" }, out: { type: "string" }, in: { type: "string" }, ai: { type: "boolean", default: false } },
});
const REVIEW = 30;

interface RunFile {
  brand: BrandProfile;
  metrics: Record<string, unknown>;
  usage: ReturnType<Budget["report"]>;
  balanceBefore?: number;
  balanceAfter?: number;
  seconds: number;
  ai: boolean;
  candidates: Candidate[];
}

const loadBrand = async (id: string) => BrandProfileSchema.parse(JSON.parse(await readFile(`fixtures/brands/${id}.json`, "utf8")));

async function run() {
  if (!values.brands || !values.out) throw new Error("--brands and --out required");
  if (!values.ai) for (const k of ["AI_API_KEY", "AI_MODEL", "ANTHROPIC_API_KEY"]) delete process.env[k];
  await mkdir(values.out, { recursive: true });
  for (const id of values.brands.split(",")) {
    const brand = await loadBrand(id);
    const budget = new Budget({ maxPaidRequests: 30, maxAiCalls: values.ai ? 20 : 0, maxEstimatedUsd: 1.1, maxFreeRequests: 8000 });
    const before = await dataForSeoBalance();
    const t0 = Date.now();
    const nrd = await nrdDays(2, budget, ".cache");
    const r = await runDiscovery(brand, new Map(), budget, { typos: true, search: true, nrd, cacheDir: ".cache", maxAiCalls: values.ai ? 20 : 0, log: (m) => console.error(m) });
    const file: RunFile = { brand, metrics: r.metrics, usage: budget.report(), balanceBefore: before, balanceAfter: await dataForSeoBalance(), seconds: Math.round((Date.now() - t0) / 1000), ai: Boolean(values.ai), candidates: r.candidates };
    await writeFile(join(values.out, `${id}.json`), JSON.stringify(file));
    console.error(`${id}: ${r.candidates.length} candidates, ${file.seconds}s`);
  }
}

async function runs(dir: string): Promise<RunFile[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json") && f !== "summary.json");
  return Promise.all(files.map(async (f) => JSON.parse(await readFile(join(dir, f), "utf8")) as RunFile));
}

async function reassess() {
  if (!values.in || !values.out) throw new Error("--in and --out required");
  await mkdir(values.out, { recursive: true });
  for (const r of await runs(values.in)) {
    const brand = BrandProfileSchema.parse({ ...r.brand, officialSocial: r.brand.officialSocial ?? [] });
    r.candidates = reassessCandidates(r.candidates, brand);
    await writeFile(join(values.out, `${brand.id}.json`), JSON.stringify(r));
  }
}

type Labels = Record<string, { knownActive: string[]; labels: Record<string, string> }>;

/** The hand label of a candidate: by exact URL, else by host or registrable domain (never for a platform domain). */
function labelOf(c: Candidate, labels: Record<string, string>): string | undefined {
  if (labels[c.normalizedUrl] ?? labels[c.url]) return labels[c.normalizedUrl] ?? labels[c.url];
  if (isWithinDomains(c.registrableDomain, MARKETPLACE_DOMAINS) || /^(google|facebook|instagram|tiktok)\./.test(c.registrableDomain)) return undefined;
  return labels[c.host] ?? labels[c.registrableDomain];
}

export function scoreRun(r: RunFile, l: Labels[string] | undefined) {
  const labels = l?.labels ?? {};
  const queue = r.candidates.filter((c) => (c.assessment?.score ?? 0) >= REVIEW);
  const lab = (c: Candidate) => labelOf(c, labels);
  const listings = queue.filter((c) => isWithinDomains(c.registrableDomain, MARKETPLACE_DOMAINS));
  const keys = listings.map((c) => listingKey(c.url) ?? c.normalizedUrl);
  const queuedDomains = new Set(queue.map((c) => c.registrableDomain));
  const dfs = r.usage.find((u) => u.provider === "dataforseo");
  const ai = r.usage.find((u) => u.kind === "ai");
  return {
    brand: r.brand.id,
    candidates: r.candidates.length,
    unassessed: r.candidates.filter((c) => !c.assessment).length,
    queue: queue.length,
    queueDomains: queuedDomains.size,
    confirmed: queue.filter((c) => lab(c) === "confirmed_threat").length,
    falsePositives: queue.filter((c) => lab(c) === "false_positive" || lab(c) === "legit").length,
    unresolved: queue.filter((c) => !lab(c) || lab(c) === "unverified").length,
    historicalInQueue: queue.filter((c) => lab(c) === "historical").length,
    missedKnownActive: (l?.knownActive ?? []).filter((d) => !queuedDomains.has(d)),
    listingsInQueue: listings.length,
    duplicateListings: keys.length - new Set(keys).size,
    lanes: r.candidates.reduce<Record<string, number>>((m, c) => {
      const k = c.assessment?.lane ?? "none";
      m[k] = (m[k] ?? 0) + 1;
      return m;
    }, {}),
    queueLanes: queue.reduce<Record<string, number>>((m, c) => {
      const k = c.assessment?.lane ?? "none";
      m[k] = (m[k] ?? 0) + 1;
      return m;
    }, {}),
    dataforseoUsdEstimated: Number((dfs?.estUsd ?? 0).toFixed(4)),
    dataforseoUsdMeasured: r.balanceBefore !== undefined && r.balanceAfter !== undefined ? Number((r.balanceBefore - r.balanceAfter).toFixed(4)) : null,
    aiCalls: ai?.requests ?? 0,
    seconds: r.seconds,
  };
}

async function score() {
  if (!values.in) throw new Error("--in required");
  const labels = JSON.parse(await readFile("docs/benchmark/labels.json", "utf8")) as Labels;
  const rows = (await runs(values.in)).map((r) => scoreRun(r, labels[r.brand.id])).sort((a, b) => a.brand.localeCompare(b.brand));
  await writeFile(join(values.in, "summary.json"), JSON.stringify(rows, null, 1));
  console.log(JSON.stringify(rows, null, 1));
}

const cmd = positionals[0];
(cmd === "run" ? run() : cmd === "reassess" ? reassess() : cmd === "score" ? score() : Promise.reject(new Error("usage: run | reassess | score"))).catch((e) => {
  console.error(e);
  process.exit(1);
});
