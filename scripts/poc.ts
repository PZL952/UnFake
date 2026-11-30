/**
 * Discovery proof of concept. Usage:
 *   pnpm poc --brand little-dutch [--nrd-days 7] [--no-typos] [--max-free 8000]
 *   pnpm poc --nrd-only dopper,secrid,...   (cheap shared-feed match across many brands)
 * Writes poc-output/<brand>/{candidates.json,report.html,metrics.json}. Never submits anything anywhere.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Budget, PILOT_DEFAULTS } from "../src/discovery/budget";
import { matchesBrandToken } from "../src/discovery/permutations";
import { nrdDays as nrdDaysCached, runDiscovery } from "../src/discovery/pipeline";
import { renderReport } from "../src/discovery/report";
import { type BrandProfile, BrandProfileSchema, type Candidate } from "../src/discovery/types";

const { values } = parseArgs({
  options: {
    brand: { type: "string" },
    "nrd-only": { type: "string" },
    "nrd-days": { type: "string", default: "7" },
    "no-typos": { type: "boolean", default: false },
    "max-free": { type: "string", default: "8000" },
    reinspect: { type: "boolean", default: false },
  },
});

const OUT = "poc-output";
const CACHE = ".cache";

async function loadBrand(id: string): Promise<BrandProfile> {
  return BrandProfileSchema.parse(JSON.parse(await readFile(`fixtures/brands/${id}.json`, "utf8")));
}

const nrdDays = (days: number, budget: Budget) => nrdDaysCached(days, budget, CACHE);

async function loadStore(brandId: string): Promise<Map<string, Candidate>> {
  try {
    const arr = JSON.parse(await readFile(join(OUT, brandId, "candidates.json"), "utf8")) as Candidate[];
    return new Map(arr.map((c) => [c.id, c]));
  } catch {
    return new Map();
  }
}

async function runBrand(brand: BrandProfile, nrd: { date: string; names: string[] }[], budget: Budget, opts: { typos: boolean }) {
  const store = await loadStore(brand.id);
  const { metrics, candidates: all } = await runDiscovery(brand, store, budget, {
    typos: opts.typos, reinspect: values.reinspect, nrd, cacheDir: CACHE, log: (m) => console.error(m),
  });
  const dir = join(OUT, brand.id);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "candidates.json"), JSON.stringify(all, null, 1));
  await writeFile(join(dir, "metrics.json"), JSON.stringify({ metrics, usage: budget.report() }, null, 1));
  await writeFile(join(dir, "report.html"), renderReport(brand, all, metrics, budget.report()));
  console.log(JSON.stringify({ metrics, usage: budget.report() }, null, 1));
}

async function main() {
  const limits = { ...PILOT_DEFAULTS, maxFreeRequests: Number(values["max-free"]) };
  if (values["nrd-only"]) {
    const budget = new Budget(limits);
    const nrd = await nrdDays(Number(values["nrd-days"]), budget);
    const rows: Record<string, string[]> = {};
    for (const id of values["nrd-only"].split(",")) {
      const b = await loadBrand(id);
      rows[b.name] = nrd.flatMap((d) => d.names.filter((n) => matchesBrandToken(n, b.domainTokens)).map((n) => `${d.date} ${n}`));
    }
    console.log(JSON.stringify({ days: nrd.map((d) => `${d.date}:${d.names.length}`), matches: rows }, null, 1));
    return;
  }
  if (!values.brand) throw new Error("--brand <id> required");
  const brand = await loadBrand(values.brand);
  const budget = new Budget(limits);
  const nrd = await nrdDays(Number(values["nrd-days"]), budget);
  await runBrand(brand, nrd, budget, { typos: !values["no-typos"] });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
