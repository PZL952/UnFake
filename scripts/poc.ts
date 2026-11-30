/**
 * Discovery proof of concept. Usage:
 *   pnpm poc --brand little-dutch [--nrd-days 7] [--no-typos] [--max-free 8000]
 *   pnpm poc --nrd-only dopper,secrid,...   (cheap shared-feed match across many brands)
 * Writes poc-output/<brand>/{candidates.json,report.html,metrics.json}. Never submits anything anywhere.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Budget, BudgetExceeded, PILOT_DEFAULTS } from "../src/discovery/budget.js";
import { aiConfigured, classifyCandidate } from "../src/discovery/classify.js";
import { clusterHints } from "../src/discovery/cluster.js";
import { inspectHtml } from "../src/discovery/inspect.js";
import { mapLimit } from "../src/discovery/net.js";
import { candidateId, isWithinDomains, normalizeUrl, registrableDomain } from "../src/discovery/normalize.js";
import { generatePermutations, matchesBrandToken } from "../src/discovery/permutations.js";
import { renderReport } from "../src/discovery/report.js";
import { fetchErrorReason, safeFetch, UnsafeUrlError } from "../src/discovery/safeFetch.js";
import { assessDomainCandidate, assessListing, PLATFORM_DOMAINS } from "../src/discovery/score.js";
import { isDelegated, resolve } from "../src/discovery/sources/dns.js";
import { fetchNrdDay } from "../src/discovery/sources/nrdFeed.js";
import { rdapDomain, rdapIp, waybackSnapshot } from "../src/discovery/sources/rdap.js";
import { dataForSeoConfigured, planQueries, runSearch } from "../src/discovery/sources/search.js";
import { type BrandProfile, BrandProfileSchema, type Candidate, type Provenance } from "../src/discovery/types.js";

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
const now = () => new Date().toISOString();

async function loadBrand(id: string): Promise<BrandProfile> {
  return BrandProfileSchema.parse(JSON.parse(await readFile(`fixtures/brands/${id}.json`, "utf8")));
}

async function nrdDays(days: number, budget: Budget) {
  const out: { date: string; names: string[] }[] = [];
  for (let i = 1; i <= days; i++) {
    const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const names = await fetchNrdDay(date, CACHE, budget).catch(() => null);
    if (names) out.push({ date, names });
  }
  return out;
}

async function loadStore(brandId: string): Promise<Map<string, Candidate>> {
  try {
    const arr = JSON.parse(await readFile(join(OUT, brandId, "candidates.json"), "utf8")) as Candidate[];
    return new Map(arr.map((c) => [c.id, c]));
  } catch {
    return new Map();
  }
}

function upsert(store: Map<string, Candidate>, brandId: string, url: string, prov: Provenance, extra: Partial<Candidate> = {}) {
  const n = normalizeUrl(url);
  if (!n) return null;
  const host = new URL(n).hostname;
  const reg = registrableDomain(host);
  if (!reg) return null;
  const id = candidateId(n);
  const existing = store.get(id);
  if (existing) {
    existing.lastSeen = prov.at;
    if (!existing.provenance.some((p) => p.source === prov.source && p.query === prov.query)) existing.provenance.push(prov);
    return existing;
  }
  const c: Candidate = {
    id, brandId, url, normalizedUrl: n, host, registrableDomain: reg, firstSeen: prov.at, lastSeen: prov.at,
    provenance: [prov], retrieval: "discovered", ...extra,
  };
  store.set(id, c);
  return c;
}

async function runBrand(brand: BrandProfile, nrd: { date: string; names: string[] }[], budget: Budget, opts: { typos: boolean }) {
  const t0 = Date.now();
  const store = await loadStore(brand.id);
  const metrics: Record<string, number | string> = { brand: brand.name, startedAt: now() };

  // 1. Lookalike domain generation -> registered? (NS delegation)
  const perms = generatePermutations(brand.domainTokens, { typos: opts.typos });
  metrics.permutationsGenerated = perms.length;
  const registered: { domain: string; kind: string }[] = [];
  let dnsErrors = 0;
  await mapLimit(perms, 16, async (p) => {
    try {
      const r = await isDelegated(p.domain, budget);
      if (r === null) dnsErrors++;
      else if (r) registered.push(p);
    } catch (e) {
      if (e instanceof BudgetExceeded) throw e;
      dnsErrors++;
    }
  });
  metrics.permutationsRegistered = registered.length;
  metrics.dnsErrors = dnsErrors;
  for (const p of registered)
    upsert(store, brand.id, `https://${p.domain}/`, { source: "permutation_dns", query: p.domain, at: now(), detail: p.kind });

  // 2. Shared newly-registered-domain feed
  let nrdMatches = 0;
  for (const day of nrd) {
    for (const name of day.names) {
      if (matchesBrandToken(name, brand.domainTokens)) {
        nrdMatches++;
        upsert(store, brand.id, `https://${name}/`, { source: "nrd_feed", query: `whoisds ${day.date}`, at: now() });
      }
    }
  }
  metrics.nrdDaysScanned = nrd.length;
  metrics.nrdNamesScanned = nrd.reduce((n, d) => n + d.names.length, 0);
  metrics.nrdMatches = nrdMatches;

  // 3. Search APIs (only when credentials exist)
  let searchHits = 0;
  if (dataForSeoConfigured()) {
    // Queued tasks take minutes; run them concurrently (bounded) instead of one by one.
    let stoppedBy: string | undefined;
    await mapLimit(planQueries(brand, PILOT_DEFAULTS.maxPaidRequests), 6, async (q) => {
      if (stoppedBy) return;
      try {
        const hits = await runSearch(q, budget);
        searchHits += hits.length;
        for (const h of hits)
          upsert(store, brand.id, h.url, { source: h.source, query: h.query, at: now() }, {
            title: h.title, description: h.description, imageUrl: h.imageUrl, seller: h.seller, price: h.price, currency: h.currency, externalId: h.externalId,
          });
      } catch (e) {
        if (e instanceof BudgetExceeded) stoppedBy = e.message;
        else {
          budget.error("dataforseo");
          console.error(`search failed: ${q.source} ${q.q}: ${(e as Error).message}`);
        }
      }
    });
    if (stoppedBy) metrics.searchStoppedBy = stoppedBy;
  } else metrics.searchSkipped = "no DATAFORSEO_LOGIN/PASSWORD configured";
  metrics.searchHits = searchHits;

  // 4. Enrich + inspect domain-level candidates (incremental: skip if inspected in last 24h)
  const isDomainSrc = (c: Candidate) => c.provenance.some((p) => p.source === "permutation_dns" || p.source === "nrd_feed");
  const isListing = (c: Candidate) => isWithinDomains(c.registrableDomain, PLATFORM_DOMAINS);
  const listings = [...store.values()].filter((c) => !isDomainSrc(c) && isListing(c));
  // Search-found web pages (not marketplaces): inspect the found URL itself; cap to keep runs bounded.
  const webHits = [...store.values()]
    .filter((c) => !isDomainSrc(c) && !isListing(c) && !isWithinDomains(c.registrableDomain, brand.officialDomains))
    .slice(0, 60);
  const officialHits = [...store.values()].filter((c) => !isDomainSrc(c) && isWithinDomains(c.registrableDomain, brand.officialDomains));
  const domainCands = [...store.values()].filter(isDomainSrc).concat(webHits);
  const fetchTarget = (c: Candidate, scheme: "https" | "http") =>
    isDomainSrc(c) ? `${scheme}://${c.host}/` : c.url.replace(/^https?:/, `${scheme}:`);
  metrics.marketplaceListings = listings.length;
  metrics.searchWebPagesInspected = webHits.length;
  const fresh = (c: Candidate) =>
    !values.reinspect && c.inspectedAt !== undefined && Date.now() - Date.parse(c.inspectedAt) < 86_400_000;
  let skippedFresh = 0;
  await mapLimit(domainCands, 6, async (c) => {
    if (fresh(c)) {
      skippedFresh++;
      return;
    }
    c.inspectedAt = now();
    try {
      const a = (await resolve(c.host, "A", budget)) ?? [];
      const mx = ((await resolve(c.registrableDomain, "MX", budget)) ?? []).length > 0;
      const rd = await rdapDomain(c.registrableDomain, budget);
      c.domain = { resolves: a.length > 0, a: a.slice(0, 4), mx, registeredAt: rd.registeredAt, registrar: rd.registrar, rdapStatus: rd.status };
      if (a.length === 0) {
        c.retrieval = "unavailable";
        return;
      }
      const reason = (e: Error) => (e instanceof UnsafeUrlError ? `unsafe: ${e.message}` : fetchErrorReason(e));
      let res = await safeFetch(fetchTarget(c, "https"), budget).catch((e) => e as Error);
      let httpsError: string | undefined;
      if (res instanceof Error && !(res instanceof UnsafeUrlError)) {
        httpsError = reason(res);
        if (httpsError.startsWith("tls")) res = await safeFetch(fetchTarget(c, "https"), budget, { allowInvalidTls: true }).catch((e) => e as Error);
        if (res instanceof Error) res = await safeFetch(fetchTarget(c, "http"), budget).catch((e) => e as Error);
      }
      if (res instanceof Error) {
        c.retrieval = "unavailable";
        c.page = { finalUrl: c.url, httpStatus: 0, redirectChain: [], bytes: 0, contentHash: "", brandMentions: 0, officialLinks: 0, shopSignals: [], discountSignals: [], parkedSignals: [], otherBrandsHint: 0, prices: [], imageUrls: [], inactiveSignals: [], error: httpsError ? `https ${httpsError}; http ${reason(res)}` : reason(res) };
        return;
      }
      c.page = inspectHtml(res.body, { finalUrl: res.finalUrl, status: res.status, chain: res.chain, bytes: res.bytes }, brand);
      c.retrieval = res.status < 400 ? "retrieved" : "unavailable";
      c.title = c.page.title ?? c.title;
      c.description = c.page.description ?? c.description;
      (c as Candidate & { _text?: string })._text = res.body;
    } catch (e) {
      if (e instanceof BudgetExceeded) {
        c.retrieval = "not_inspected";
        return;
      }
      c.retrieval = "unavailable";
    }
  });
  metrics.skippedAlreadyInspected = skippedFresh;

  // 5. Deterministic assessment; historical context for non-official candidates; re-assess
  for (const c of domainCands) c.assessment = assessDomainCandidate(c, brand);
  const needHistory = domainCands.filter((c) => (c.assessment?.score ?? 0) >= 10 && c.domain && !c.domain.archivedSnapshot);
  await mapLimit(needHistory.slice(0, 40), 3, async (c) => {
    const snap = await waybackSnapshot(c.registrableDomain, budget).catch(() => undefined);
    if (snap && c.domain) c.domain.archivedSnapshot = snap;
  });
  for (const c of domainCands) c.assessment = assessDomainCandidate(c, brand);
  const hints = clusterHints(domainCands);
  for (const c of domainCands) {
    c.clusterHints = hints.get(c.id);
    c.assessment = assessDomainCandidate(c, brand);
  }
  for (const c of listings) c.assessment = assessListing(c, brand);
  for (const c of officialHits) c.assessment = { category: "official", score: 0, signals: ["official domain"], missingEvidence: [], nextStep: "none" };
  const queue = [...domainCands, ...listings].filter((c) => (c.assessment?.score ?? 0) >= 30).sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0));
  await mapLimit(queue.slice(0, 25), 4, async (c) => {
    const ip = c.domain?.a[0];
    if (ip && /^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
      const info = await rdapIp(ip, budget).catch(() => ({}) as { network?: string; country?: string });
      if (c.domain) Object.assign(c.domain, { ipNetwork: info.network, ipCountry: info.country });
    }
  });
  let aiCalls = 0;
  if (aiConfigured()) {
    for (const c of queue.slice(0, PILOT_DEFAULTS.maxAiCalls)) {
      try {
        c.ai = await classifyCandidate(c, brand, (c as Candidate & { _text?: string })._text ?? "", budget, CACHE);
        aiCalls++;
      } catch (e) {
        if (e instanceof BudgetExceeded) break;
      }
    }
  } else metrics.aiSkipped = "no AI_API_KEY/AI_MODEL configured";
  metrics.aiCalls = aiCalls;
  for (const c of store.values()) delete (c as Candidate & { _text?: string })._text;

  // 6. Metrics + output
  const all = [...store.values()];
  const byCat: Record<string, number> = {};
  for (const c of all) {
    const k = c.assessment?.category ?? "unassessed";
    byCat[k] = (byCat[k] ?? 0) + 1;
  }
  Object.assign(metrics, {
    uniqueCandidates: all.length,
    uniqueRegistrableDomains: new Set(all.map((c) => c.registrableDomain)).size,
    retrieved: all.filter((c) => c.retrieval === "retrieved").length,
    unavailable: all.filter((c) => c.retrieval === "unavailable").length,
    notInspected: all.filter((c) => c.retrieval === "not_inspected" || c.retrieval === "discovered").length,
    reviewQueue: queue.length,
    byCategory: JSON.stringify(byCat),
    durationSec: Math.round((Date.now() - t0) / 1000),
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
