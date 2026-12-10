/**
 * Job runner: Postgres `jobs` table + claim_job() lease (FOR UPDATE SKIP LOCKED).
 * Driven by Vercel Cron (/api/cron/tick) or `pnpm worker` locally. Each tick does bounded work.
 */
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Budget, BudgetExceeded, PILOT_DEFAULTS } from "../discovery/budget";
import { type RefPhoto, runMarketSweep, type SweepPlan } from "../discovery/marketSweep";
import { collectOfficialPhotos } from "../discovery/officialPhotos";
import { nrdDays, PROD_SEARCH_WAIT_MS, reassessCandidates, runDiscovery } from "../discovery/pipeline";
import type { PendingSearch } from "../discovery/sources/search";
import type { Candidate } from "../discovery/types";
import type { Database } from "../lib/database.types";
import { fillCategoryTerms } from "./categoryTerms";
import { markCtForwarded, pendingCtSeeds } from "./ctWatch";
import { brandProfile, candidateFromFinding, findingFromCandidate, jsonSafe } from "./mapping";
import { highScoreFindingsMail, type Mail } from "./notifications";

type Db = SupabaseClient<Database>;

/** Max polling per search task in a cron run (maxDuration 800 s); slower tasks are collected by the next scan. */

export interface ScanOptions {
  search: boolean;
  typos: boolean;
  nrdDays: number;
  /** CT-only scan: inspect just the pending certificate-transparency matches (no search, permutations or pivots). */
  ct?: boolean;
  /** Marketplace sweep only (src/discovery/marketSweep.ts): Google Images per marketplace + AI design check. */
  market?: boolean;
}

const ACTIVE_SCAN = "a scan for this brand is already queued or running";

/** Creates a scan + its job. One active scan job per brand (dedupe key). `runAfter` delays the job (bulk imports). */
export async function enqueueScan(db: Db, p: { orgId: string; brandId: string; kind: "manual" | "prospect" | "monitoring"; options: ScanOptions; requestedBy?: string; runAfter?: string }) {
  const { data: active } = await db.from("jobs").select("id").eq("dedupe_key", `scan:${p.brandId}`).in("status", ["queued", "running"]).maybeSingle();
  if (active) return { error: ACTIVE_SCAN };
  const { data: scan, error } = await db
    .from("scans")
    .insert({ org_id: p.orgId, brand_id: p.brandId, kind: p.kind, options: { ...p.options }, requested_by: p.requestedBy ?? null })
    .select("id")
    .single();
  if (error || !scan) return { error: error?.message ?? "could not create scan" };
  const job = await db.from("jobs").insert({ kind: "scan", payload: { scanId: scan.id }, dedupe_key: `scan:${p.brandId}`, max_attempts: 2, ...(p.runAfter ? { run_after: p.runAfter } : {}) });
  if (job.error) {
    await db.from("scans").update({ status: "cancelled", error: job.error.message }).eq("id", scan.id);
    return { error: job.error.message };
  }
  return { scanId: scan.id };
}

/** Queue monitoring scans for brands whose next_scan_at has passed. */
export async function scheduleMonitoring(db: Db, now = new Date()) {
  const { data: due } = await db
    .from("brands")
    .select("id, org_id, monitoring_interval_hours, next_scan_at, organizations!inner(stage)")
    .eq("monitoring_enabled", true)
    .eq("organizations.stage", "customer")
    .or(`next_scan_at.is.null,next_scan_at.lte.${now.toISOString()}`)
    .limit(20);
  let queued = 0;
  for (const b of due ?? []) {
    const r = await enqueueScan(db, { orgId: b.org_id, brandId: b.id, kind: "monitoring", options: { search: true, typos: true, nrdDays: 2 } });
    if ("scanId" in r) queued++;
    // Another scan of the brand (a CT or marketplace scan) is busy: try again on a later tick instead of skipping a run.
    else if (r.error === ACTIVE_SCAN) continue;
    const next = new Date(now.getTime() + b.monitoring_interval_hours * 3_600_000).toISOString();
    await db.from("brands").update({ next_scan_at: next }).eq("id", b.id);
  }
  return queued;
}

/**
 * What earlier scans of the brand left for the marketplace sweep: the official reference photos the latest full scan
 * read (metrics.referencePhotos) and the latest sweep's plan (metrics.marketPlan: families, phrases, searched queries).
 */
export async function sweepHistory(db: Db, brandId: string, scanId: string): Promise<{ refs?: RefPhoto[]; plan?: SweepPlan }> {
  const { data } = await db.from("scans").select("metrics").eq("brand_id", brandId).eq("status", "done").neq("id", scanId).order("finished_at", { ascending: false }).limit(20);
  const parse = <T>(v: unknown): T | undefined => {
    try {
      return typeof v === "string" ? (JSON.parse(v) as T) : undefined;
    } catch {
      return undefined;
    }
  };
  let refs: RefPhoto[] | undefined;
  let plan: SweepPlan | undefined;
  for (const row of data ?? []) {
    const m = (row.metrics ?? {}) as Record<string, unknown>;
    refs ??= parse<RefPhoto[]>(m.referencePhotos)?.filter((r) => typeof r?.image === "string");
    plan ??= parse<SweepPlan>(m.marketPlan);
    if (refs?.length && plan) break;
  }
  return { refs: refs?.length ? refs : undefined, plan };
}

/** Days between two marketplace sweeps of a brand (MARKET_SWEEP_DAYS, default weekly). */
export const marketSweepDays = () => Number(process.env.MARKET_SWEEP_DAYS ?? 7);

/**
 * Queue a marketplace sweep for customer brands that have it switched on and were not swept in the last
 * MARKET_SWEEP_DAYS. A brand with a scan already queued or running is tried again on a later tick. Without the
 * migration (no market_sweep column) nothing is scheduled.
 */
export async function scheduleMarketSweeps(db: Db, now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - marketSweepDays() * 86_400_000).toISOString();
  const { data: due, error } = await db
    .from("brands")
    .select("id, org_id, organizations!inner(stage)")
    .eq("market_sweep", true)
    .eq("organizations.stage", "customer")
    .or(`market_sweep_at.is.null,market_sweep_at.lte.${before}`)
    .limit(5);
  if (error) return 0;
  let queued = 0;
  for (const b of due ?? []) {
    const r = await enqueueMarketSweep(db, { orgId: b.org_id, brandId: b.id, kind: "monitoring" });
    if ("scanId" in r) queued++;
  }
  return queued;
}

/** One marketplace sweep for a brand (weekly schedule, or an operator's "run now", also for prospects). */
export async function enqueueMarketSweep(db: Db, p: { orgId: string; brandId: string; kind: "manual" | "prospect" | "monitoring"; requestedBy?: string }) {
  const r = await enqueueScan(db, { ...p, options: { search: false, typos: false, nrdDays: 0, market: true } });
  if ("scanId" in r) await db.from("brands").update({ market_sweep_at: new Date().toISOString() }).eq("id", p.brandId);
  return r;
}

/** Minimum score of a NEW finding that triggers an operator mail after a scan (OPS_ALERT_MIN_SCORE). */
export const alertMinScore = () => Number(process.env.OPS_ALERT_MIN_SCORE ?? 60);

/** New findings (not seen before this scan) at or above the alert score, highest first; official sites excluded. */
export function newHighScore<T extends { candidate_key: string; score: number; category: string | null }>(rows: T[], knownBefore: Set<string>, min = alertMinScore()): T[] {
  return rows.filter((r) => !knownBefore.has(r.candidate_key) && r.score >= min && r.category !== "official").sort((a, b) => b.score - a.score);
}

export interface TickNotify {
  /** Sends an operator mail (the cron route wires Resend; the local worker leaves it out). */
  notify?: (m: Mail) => Promise<unknown>;
  /** Public origin for links in mails. */
  origin?: string;
}

/** Saves what was spent when a scan fails, so the scan page shows its usage instead of an empty table. */
async function runDiscoveryKeepingUsage<T>(db: Db, scanId: string, budget: Budget, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    await db.from("scans").update({ usage: JSON.parse(JSON.stringify(budget.report())) }).eq("id", scanId);
    throw e;
  }
}

async function runScan(db: Db, scanId: string, log: (m: string) => void, n: TickNotify = {}) {
  const { data: scan } = await db.from("scans").select("*, brands(*)").eq("id", scanId).single();
  if (!scan?.brands) throw new Error(`scan ${scanId} not found`);
  if (scan.status === "done" || scan.status === "cancelled") return;
  const b = scan.brands;
  await db.from("scans").update({ status: "running", started_at: new Date().toISOString(), error: null }).eq("id", scanId);

  const profile = brandProfile(b);
  const store = new Map<string, Candidate>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("findings")
      .select("candidate_key, url, normalized_url, registrable_domain, first_seen, last_seen, retrieval, inspected_at, facts, assessment, ai")
      .eq("brand_id", b.id)
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const f of data ?? []) store.set(f.candidate_key, candidateFromFinding(f, b.id));
    if (!data || data.length < 1000) break;
  }
  const knownBefore = new Set(store.keys());

  const opts = (scan.options ?? {}) as Partial<ScanOptions>;
  // A marketplace sweep has its own limits: ~20 site: queries and a few hundred cheap image comparisons.
  const budget = new Budget(
    opts.market
      ? {
          maxPaidRequests: Number(process.env.MARKET_SWEEP_MAX_QUERIES ?? 30),
          maxAiCalls: Number(process.env.MARKET_SWEEP_MAX_AI ?? 400),
          maxEstimatedUsd: Number(process.env.MARKET_SWEEP_MAX_USD ?? 0.5),
          maxFreeRequests: Number(process.env.MAX_FREE_REQUESTS_PER_RUN ?? 8000),
        }
      : {
          maxPaidRequests: b.max_paid_requests_per_run,
          maxAiCalls: b.max_ai_calls_per_run,
          maxEstimatedUsd: Number(b.max_usd_per_run),
          maxFreeRequests: Number(process.env.MAX_FREE_REQUESTS_PER_RUN ?? 8000),
        },
  );
  const cacheDir = process.env.DISCOVERY_CACHE_DIR ?? join(tmpdir(), "unfake-cache");
  // Brands without product words (made before this existed, or from a free scan) get AI-suggested ones once.
  if (!profile.categoryTerms.length) {
    const t = await fillCategoryTerms(db, b, budget, { onlyIfEmpty: true });
    if ("terms" in t) profile.categoryTerms = t.terms;
    log("terms" in t ? `product words suggested by AI: ${t.terms.join(", ")}` : `no product words: ${t.reason}`);
  }
  // Domains the CT monitor matched for this brand; every scan of the brand inspects them (empty without the CT tables).
  const ct = opts.market ? { ids: [] as string[], seeds: [] } : await pendingCtSeeds(db, b.id);
  if (ct.seeds.length) log(`CT monitor: ${ct.seeds.length} certificate domains to inspect`);
  const nrd = opts.ct || opts.market ? [] : await nrdDays(opts.nrdDays ?? 2, budget, cacheDir);
  // Paid search tasks that the brand's previous scan could not collect in time.
  const { data: prev } = await db
    .from("scans")
    .select("pending_search")
    .eq("brand_id", b.id)
    .eq("status", "done")
    .neq("id", scanId)
    .order("finished_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const visual = await visualHistory(db, b.id);
  const result = opts.market
    ? await runDiscoveryKeepingUsage(db, scanId, budget, async () => {
        const history = await sweepHistory(db, b.id, scanId);
        const sweep = await runMarketSweep(profile, store, budget, {
          deadlineAt: Date.now() + 720_000,
          log,
          scanRefs: history.refs,
          previousPlan: history.plan,
          // No scan has read official photos yet: read them from the site now (free page fetches, same rules as a scan).
          collect: async () => (await collectOfficialPhotos(profile, budget, { max: 6 })).references.map((r) => ({ image: r.image, page: r.page })),
        });
        // Only the listings this sweep saw are assessed and saved; the brand's other findings stay as they are.
        reassessCandidates(sweep.touched, profile);
        return { candidates: sweep.touched, metrics: sweep.metrics, pendingSearch: (prev?.pending_search ?? []) as unknown as PendingSearch[] };
      })
    : await runDiscoveryKeepingUsage(db, scanId, budget, () => runDiscovery(profile, store, budget, {
    typos: opts.typos ?? true,
    search: opts.search ?? false,
    nrd,
    maxPaidRequests: b.max_paid_requests_per_run ?? PILOT_DEFAULTS.maxPaidRequests,
    maxAiCalls: b.max_ai_calls_per_run,
    pendingSearch: (prev?.pending_search ?? []) as unknown as PendingSearch[],
    visualMonthUsed: visual.monthUsed,
    visualSearchedRecently: visual.recent,
    // A cron tick may run 800 s; leave room for inspection and saving after search.
    searchWaitMs: PROD_SEARCH_WAIT_MS,
    // Leave ~80 s of the 800 s function for saving results.
    deadlineAt: Date.now() + 720_000,
    cacheDir,
    seedDomains: ct.seeds,
    ...(opts.ct ? { permutations: false, urlscanSearch: false, reverseIp: false, googleAds: false, visualSearch: false, inspectOnly: ct.seeds.map((s) => s.domain) } : {}),
    log,
  }));

  // Upsert discovery columns only; human review columns are never overwritten by a scan.
  const rows = result.candidates.map((c) => findingFromCandidate(c, { orgId: scan.org_id, brandId: b.id, scanId }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from("findings").upsert(rows.slice(i, i + 500), { onConflict: "brand_id,candidate_key" });
    if (error) throw new Error(`saving findings: ${error.message}`);
  }
  const { error: doneError } = await db
    .from("scans")
    .update({ status: "done", finished_at: new Date().toISOString(), metrics: jsonSafe(result.metrics), pending_search: jsonSafe(result.pendingSearch), usage: jsonSafe(budget.report()) })
    .eq("id", scanId);
  if (doneError) throw new Error(`saving scan result: ${doneError.message}`);
  await markCtForwarded(db, ct.ids, scanId);

  // One operator mail per scan with new high-score findings. A mail failure never fails the scan.
  const alerts = newHighScore(rows, knownBefore);
  if (alerts.length && n.notify) {
    const { data: ids } = await db.from("findings").select("id, candidate_key").eq("brand_id", b.id).in("candidate_key", alerts.slice(0, 10).map((r) => r.candidate_key));
    const idOf = new Map((ids ?? []).map((f) => [f.candidate_key, f.id]));
    const base = (n.origin ?? "").replace(/\/$/, "");
    const mail = highScoreFindingsMail({
      brand: b.name,
      total: alerts.length,
      minScore: alertMinScore(),
      items: alerts.slice(0, 10).map((r) => ({ domain: r.registrable_domain, score: r.score, category: r.category, url: `${base}/ops/findings/${idOf.get(r.candidate_key) ?? ""}` })),
      scanUrl: `${base}/ops/scans/${scanId}`,
    });
    await n.notify(mail).catch((e) => log(`alert mail: ${(e as Error).message}`));
  }
}

/** Retention promised in the privacy statement: free-scan leads that did not convert are deleted after 12 months. */
export const SCAN_REQUEST_RETENTION_DAYS = 365;

async function purgeOldScanRequests(db: Db, log: (m: string) => void) {
  const cutoff = new Date(Date.now() - SCAN_REQUEST_RETENTION_DAYS * 86_400_000).toISOString();
  const { error } = await db.from("scan_requests").delete().lt("created_at", cutoff).neq("status", "converted");
  // Housekeeping must never block scans; a failure is logged and retried on the next tick.
  if (error) log(`purging scan requests failed: ${error.message}`);
}

export interface TickResult {
  monitoringQueued: number;
  marketQueued: number;
  exhausted: number;
  ran: { id: number; kind: string; ok: boolean; error?: string }[];
}

/** Runs up to `maxJobs` jobs or until `deadlineMs` passes (checked between jobs). */
export async function tick(
  db: Db,
  opts: { worker: string; maxJobs?: number; deadlineMs?: number; log?: (m: string) => void } & TickNotify = { worker: "tick" },
): Promise<TickResult> {
  const log = opts.log ?? (() => {});
  const deadline = Date.now() + (opts.deadlineMs ?? 60_000);
  const { data: exhausted } = await db.rpc("fail_exhausted_jobs");
  await failScansOfDeadJobs(db);
  await purgeOldScanRequests(db, log);
  const monitoringQueued = await scheduleMonitoring(db);
  const marketQueued = await scheduleMarketSweeps(db).catch(() => 0);
  const ran: TickResult["ran"] = [];
  while (ran.length < (opts.maxJobs ?? 1) && Date.now() < deadline) {
    const { data: jobs, error } = await db.rpc("claim_job", { p_worker: opts.worker, p_lease_seconds: 900 });
    if (error) throw new Error(error.message);
    const job = jobs?.[0];
    if (!job) break;
    try {
      if (job.kind === "scan") await runScan(db, String((job.payload as { scanId: string }).scanId), log, opts);
      else throw new Error(`unknown job kind ${job.kind}`);
      await db.from("jobs").update({ status: "done", finished_at: new Date().toISOString(), locked_until: null }).eq("id", job.id);
      ran.push({ id: job.id, kind: job.kind, ok: true });
    } catch (e) {
      const msg = (e as Error).message.slice(0, 1000);
      // A budget stop is final: a retry would pay for the same requests again.
      const final = job.attempts >= job.max_attempts || e instanceof BudgetExceeded;
      await db
        .from("jobs")
        .update({ status: final ? "failed" : "queued", last_error: msg, locked_until: null, run_after: new Date(Date.now() + 5 * 60_000).toISOString(), finished_at: final ? new Date().toISOString() : null })
        .eq("id", job.id);
      if (job.kind === "scan") {
        const scanId = String((job.payload as { scanId: string }).scanId);
        await db.from("scans").update(final ? { status: "failed", error: msg, finished_at: new Date().toISOString() } : { status: "queued", error: `retrying: ${msg}` }).eq("id", scanId);
      }
      ran.push({ id: job.id, kind: job.kind, ok: false, error: msg });
    }
  }
  return { monitoringQueued, marketQueued, exhausted: exhausted ?? 0, ran };
}

/** Scans whose job failed by lease expiry (worker crash) are marked failed too. */
async function failScansOfDeadJobs(db: Db) {
  const { data } = await db.from("jobs").select("payload").eq("kind", "scan").eq("status", "failed").gte("finished_at", new Date(Date.now() - 86_400_000).toISOString());
  const ids = (data ?? []).map((j) => String((j.payload as { scanId?: string }).scanId)).filter(Boolean);
  if (ids.length) await db.from("scans").update({ status: "failed", error: "job failed (lease expired)", finished_at: new Date().toISOString() }).in("id", ids).eq("status", "running");
}

/** Photos searched again by a visual provider for the same brand only after this many days (incremental scanning). */
const VISUAL_RESEARCH_DAYS = Number(process.env.VISUAL_RESEARCH_DAYS ?? 14);

/**
 * Visual search history: requests per visual provider this calendar month over all scans (for the monthly hard
 * limit), and the photos this brand's scans searched in the last VISUAL_RESEARCH_DAYS days.
 */
export async function visualHistory(db: Db, brandId: string): Promise<{ monthUsed: Record<string, number>; recent: string[] }> {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthUsed: Record<string, number> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("scans").select("usage").gte("started_at", monthStart.toISOString()).range(from, from + 999);
    if (error) break;
    for (const s of data ?? [])
      for (const u of (Array.isArray(s.usage) ? s.usage : []) as { provider?: string; requests?: number }[])
        if (u.provider === "google_vision" || u.provider === "serpapi_lens") monthUsed[u.provider] = (monthUsed[u.provider] ?? 0) + (u.requests ?? 0);
    if (!data || data.length < 1000) break;
  }
  const since = new Date(Date.now() - VISUAL_RESEARCH_DAYS * 86_400_000).toISOString();
  const { data: recentScans } = await db.from("scans").select("metrics").eq("brand_id", brandId).gte("started_at", since).limit(50);
  const recent = new Set<string>();
  for (const s of recentScans ?? []) {
    const v = (s.metrics as Record<string, unknown> | null)?.visualSearched;
    if (typeof v === "string")
      try {
        for (const k of JSON.parse(v) as string[]) recent.add(k);
      } catch {
        /* cut off */
      }
  }
  return { monthUsed, recent: [...recent] };
}
