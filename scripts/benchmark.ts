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
import { nrdDays, PROD_SEARCH_WAIT_MS, reassessCandidates, runDiscovery } from "../src/discovery/pipeline";
import { listingKey, MARKETPLACE_DOMAINS, PLATFORM_DOMAINS, SOCIAL_DOMAINS, socialHandle } from "../src/discovery/score";
import { dataForSeoBalance } from "../src/discovery/sources/search";
import { type BrandProfile, BrandProfileSchema, type Candidate } from "../src/discovery/types";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { brands: { type: "string" }, out: { type: "string" }, in: { type: "string" }, ai: { type: "boolean", default: false }, paid: { type: "string" }, "prod-timing": { type: "boolean", default: false } },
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
    const budget = new Budget({ maxPaidRequests: Number(values.paid ?? 40), maxAiCalls: values.ai ? 20 : 0, maxEstimatedUsd: 1.1, maxFreeRequests: 8000 });
    const before = await dataForSeoBalance();
    const t0 = Date.now();
    const nrd = await nrdDays(2, budget, ".cache");
    const r = await runDiscovery(brand, new Map(), budget, { typos: true, search: true, nrd, cacheDir: ".cache", maxPaidRequests: Number(values.paid ?? 40), maxAiCalls: values.ai ? 20 : 0, log: (m) => console.error(m),
      // --prod-timing: the cron job's limits (src/ops/jobs.ts: PROD_SEARCH_WAIT_MS, 720 s deadline), so step order and
      // time-based skips behave as in production.
      ...(values["prod-timing"] ? { searchWaitMs: PROD_SEARCH_WAIT_MS, deadlineAt: t0 + 720_000 } : {}),
    });
    const file: RunFile = { brand, metrics: r.metrics, usage: budget.report(), balanceBefore: before, balanceAfter: await dataForSeoBalance(), seconds: Math.round((Date.now() - t0) / 1000), ai: Boolean(values.ai), candidates: r.candidates };
    await writeFile(join(values.out, `${id}.json`), JSON.stringify(file));
    console.error(`${id}: ${r.candidates.length} candidates, ${file.seconds}s`);
  }
}

async function runs(dir: string): Promise<RunFile[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json") && !["summary.json", "trace.json"].includes(f));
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

type Labels = Record<string, { knownActive: string[]; labels: Record<string, string>; external?: { domain: string; source: string }[] }>;

const isPlatform = (d: string) => isWithinDomains(d, PLATFORM_DOMAINS) || d === "google.com";

/**
 * The entity behind a candidate, so many URLs of one thing count once: a marketplace listing id, a social account,
 * an ad advertiser, or the registrable domain of a web page.
 */
export function entityKey(c: Candidate): string {
  const lk = listingKey(c.url);
  if (lk) return lk;
  if (c.host === "adstransparency.google.com") return `gads:${c.externalId ?? c.url}`;
  if (c.provenance.some((p) => p.source === "meta_ad_library")) return `meta-adv:${(c.seller ?? c.url).toLowerCase()}`;
  if (isWithinDomains(c.registrableDomain, SOCIAL_DOMAINS)) {
    const h = socialHandle(c.url, c.title);
    return h ? `${c.registrableDomain.split(".")[0]}:${h}` : c.normalizedUrl;
  }
  if (c.provenance.some((p) => p.source === "dataforseo_google_shopping") && c.externalId) return `gshop:${c.externalId}`;
  if (isPlatform(c.registrableDomain)) return c.normalizedUrl;
  return c.registrableDomain;
}

/** Evidence a reviewer needs before acting on a web finding: live or archived page content, registration date, title. */
const evidenceOf = (c: Candidate) => ({
  page: Boolean(c.page && !c.page.error && c.retrieval === "retrieved") || Boolean(c.lastGoodPage) || Boolean(c.urlscanSeen?.length),
  title: Boolean(c.title || c.page?.title),
  registration: Boolean(c.domain?.registeredAt),
  hosting: Boolean(c.domain?.ipNetwork || c.domain?.a.length),
});

/**
 * Where an externally reported domain got lost (benchmark trace). Stages that need the production database
 * (operator filters in the ops queue, earlier dismissals) cannot be seen from a benchmark run.
 */
export function traceDomain(domain: string, cands: Candidate[]) {
  const hits = cands.filter((c) => c.registrableDomain === domain || c.host === domain || c.host.endsWith(`.${domain}`));
  if (!hits.length) return { domain, stage: "1_never_discovered" as const };
  const best = [...hits].sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0))[0] as Candidate;
  const a = best.assessment;
  const sources = [...new Set(hits.flatMap((c) => c.provenance.map((p) => p.source)))];
  const base = { domain, score: a?.score ?? 0, category: a?.category, lane: a?.lane, retrieval: best.retrieval, sources, urls: hits.length };
  if (best.retrieval === "not_inspected" || /over the cap/.test(best.skipReason ?? "")) return { ...base, stage: "2_discovered_over_cap" as const };
  if (a && ["unrelated_business", "coupon_or_deal_site"].includes(a.category)) return { ...base, stage: "3_rejected_relevance" as const };
  if (a && ["official", "authorized_or_brand_owned", "potential_legitimate_reseller"].includes(a.category) && a.score < 30) return { ...base, stage: "5_classified_legit" as const };
  const unavailable = best.retrieval === "unavailable" || ["no_website", "inactive_or_suspended", "parked_or_for_sale"].includes(a?.category ?? "") || Boolean(best.page?.challengeSignals?.length);
  if ((a?.score ?? 0) >= 30) return { ...base, stage: unavailable ? ("ok_in_queue_unavailable" as const) : ("ok_in_queue" as const) };
  if ((a?.score ?? 0) >= 20 && unavailable && a?.lane !== "dismissed") return { ...base, stage: "ok_watchlist_unavailable" as const };
  return { ...base, stage: unavailable ? ("4_unavailable_low_score" as const) : ("6_low_score" as const) };
}

/** The hand label of a candidate: by exact URL, else by host or registrable domain (never for a platform domain). */
function labelOf(c: Candidate, labels: Record<string, string>): string | undefined {
  if (labels[c.normalizedUrl] ?? labels[c.url]) return labels[c.normalizedUrl] ?? labels[c.url];
  if (isWithinDomains(c.registrableDomain, SOCIAL_DOMAINS)) {
    const h = socialHandle(c.url, c.title);
    return h ? labels[`${c.registrableDomain}/${h}`] : undefined;
  }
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
    queueEntities: new Set(queue.map(entityKey)).size,
    /** Sites nobody could read (blocked, bot check, error) kept just under the queue (20-29): re-checked, screenshot first. */
    watchlist: r.candidates.filter((c) => (c.assessment?.score ?? 0) >= 20 && (c.assessment?.score ?? 0) < REVIEW && c.assessment?.lane !== "dismissed" && c.availability && !["online", "unknown"].includes(c.availability)).length,
    candidateEntities: new Set(r.candidates.map(entityKey)).size,
    urlsPerEntity: Number((r.candidates.length / Math.max(1, new Set(r.candidates.map(entityKey)).size)).toFixed(2)),
    officialInQueue: queue.filter((c) => lab(c) === "legit" && /official|own/.test(c.assessment?.signals.join(" ") ?? "") ).length,
    evidenceComplete: (() => {
      const web = queue.filter((c) => !isPlatform(c.registrableDomain));
      const full = web.filter((c) => Object.values(evidenceOf(c)).every(Boolean)).length;
      return `${full}/${web.length}`;
    })(),
    external: (l?.external ?? []).length
      ? (() => {
          const t = (l?.external ?? []).map((e) => traceDomain(e.domain, r.candidates));
          return {
            total: t.length,
            discovered: t.filter((x) => x.stage !== "1_never_discovered").length,
            inQueue: t.filter((x) => x.stage.startsWith("ok_in_queue")).length,
            onWatchlist: t.filter((x) => x.stage === "ok_watchlist_unavailable").length,
          };
        })()
      : undefined,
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

/** Per externally reported domain: the pipeline stage where it was lost (or that it reached the review queue). */
async function trace() {
  if (!values.in) throw new Error("--in required");
  const labels = JSON.parse(await readFile("docs/benchmark/labels.json", "utf8")) as Labels;
  const out: Record<string, unknown> = {};
  for (const r of await runs(values.in)) {
    const ext = labels[r.brand.id]?.external ?? [];
    if (!ext.length) continue;
    out[r.brand.id] = ext.map((e) => ({ ...traceDomain(e.domain, r.candidates), reportedBy: e.source }));
  }
  await writeFile(join(values.in, "trace.json"), JSON.stringify(out, null, 1));
  for (const [b, rows] of Object.entries(out)) {
    console.log(`\n${b}`);
    for (const x of rows as ReturnType<typeof traceDomain>[]) console.log(`  ${x.stage.padEnd(26)} ${x.domain.padEnd(34)} ${"score" in x ? `score ${x.score} ${x.category} via ${x.sources.join("+")}` : ""}`);
  }
}

const cmd = positionals[0];
(cmd === "run" ? run() : cmd === "reassess" ? reassess() : cmd === "score" ? score() : cmd === "trace" ? trace() : Promise.reject(new Error("usage: run | reassess | score | trace"))).catch((e) => {
  console.error(e);
  process.exit(1);
});
