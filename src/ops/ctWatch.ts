/**
 * Certificate Transparency watch: reads the enabled public CT logs from their stored checkpoints, matches every
 * certificate hostname against all customer brands at once, stores matches (deduplicated per brand + registrable
 * domain), and queues a light scan that inspects the new domains with the normal pipeline. Runs from the per-minute
 * cron (/api/cron/ct) or `pnpm ct:watch`; each call does bounded work. See docs/CT_MONITOR.md.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { type CtBrand, CtMatcher } from "../discovery/ct/matcher";
import { type CtLogMatch, type CtProcessResult, processLog } from "../discovery/ct/monitor";
import { domainProductWords } from "../discovery/permutations";
import type { Database } from "../lib/database.types";
import { enqueueScan } from "./jobs";
import { brandProfile } from "./mapping";

type Db = SupabaseClient<Database>;

const num = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};
/** Tiles (256 entries each) per log per call: ~10 minutes of a busy log, so a 1-minute cron catches up quickly. */
export const ctMaxTiles = () => num("CT_MAX_TILES_PER_TICK", 400);
/** After an outage, at most this many entries per log are read back (~5 h of a busy log); older ones are skipped. */
export const ctMaxBacklog = () => num("CT_MAX_BACKLOG_ENTRIES", 3_000_000);
/** Processing latency (minutes) above which the operator is warned. */
export const ctAlertLagMinutes = () => num("CT_ALERT_LAG_MINUTES", 30);

/** Percent of registrable domains each log carried in a 10-minute window across 14 logs (2026-12-10 benchmark). */
const COVERAGE_PCT: Record<string, number> = { "google-parcelyard-2027h1": 79.2, "sectigo-statue-2027h1": 60.7, "letsencrypt-sycamore-2027h1": 69.3 };
export const CT_MEASURED_COVERAGE: Record<string, number> = Object.fromEntries(Object.entries(COVERAGE_PCT).map(([k, v]) => [k, v / 100]));

const missingTable = (e: { code?: string; message?: string } | null) =>
  Boolean(e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" || e.code === "42883" || /does not exist|Could not find/i.test(e.message ?? "")));

let cached: { key: string; at: number; matcher: CtMatcher; brands: CtBrand[] } | undefined;

/** All customer brands as matcher input (tokens, own domains, product words). Cached for 10 minutes. */
export async function ctBrands(db: Db): Promise<{ matcher: CtMatcher; brands: CtBrand[] }> {
  // Customers and prospects: prospects' matches are only stored (see forwardCtMatches), so a later scan of a prospect
  // shows the lookalikes registered since it entered the pipeline. Matching more brands costs almost nothing.
  const { data, error } = await db.from("brands").select("*, organizations!inner(stage)").in("organizations.stage", ["customer", "prospect"]);
  if (error) throw new Error(`loading brands: ${error.message}`);
  const brands: CtBrand[] = (data ?? []).map((b) => {
    const p = brandProfile(b);
    return { id: b.id, orgId: b.org_id, tokens: p.domainTokens, excludeDomains: [...p.officialDomains, ...p.authorizedDomains], words: domainProductWords(p.categoryTerms) };
  });
  const key = JSON.stringify(brands);
  if (!cached || cached.key !== key || Date.now() - cached.at > 600_000) cached = { key, at: Date.now(), matcher: new CtMatcher(brands), brands };
  return { matcher: cached.matcher, brands: cached.brands };
}

export interface CtLogTickResult {
  log: string;
  tiles: number;
  entries: number;
  mb: number;
  backlog: number;
  lagSeconds: number | null;
  matches: number;
  newMatches: number;
  skipped: number;
  cpuMs: number;
  error?: string;
}

export interface CtTickResult {
  skipped?: string;
  logs: CtLogTickResult[];
  forwarded: number;
}

/** One bounded pass over every enabled log, then forwarding of pending matches. */
export async function ctTick(db: Db, o: { deadlineMs: number; owner: string; log?: (m: string) => void }): Promise<CtTickResult> {
  const log = o.log ?? (() => {});
  const start = Date.now();
  const { data: logs, error } = await db.rpc("ct_claim_logs", { p_owner: o.owner, p_lease_seconds: Math.ceil(o.deadlineMs / 1000) + 60 });
  if (error) return { skipped: missingTable(error) ? "ct tables missing (migration 20261210120000_ct_monitor.sql)" : error.message, logs: [], forwarded: 0 };
  if (!logs?.length) return { skipped: "no enabled log free (another run holds them, or none enabled)", logs: [], forwarded: 0 };
  const release = () => db.from("ct_logs").update({ lease_owner: null, lease_until: null }).in("id", logs.map((l) => l.id));
  let ctx: Awaited<ReturnType<typeof ctBrands>>;
  try {
    ctx = await ctBrands(db);
  } catch (e) {
    await release();
    return { skipped: (e as Error).message, logs: [], forwarded: 0 };
  }
  // No customer brands: nothing to match, so nothing is downloaded. Checkpoints stay; the backlog cap bounds the
  // catch-up once the first customer arrives.
  if (!ctx.brands.length) {
    await release();
    return { skipped: "no customer or prospect brands", logs: [], forwarded: 0 };
  }

  const results = await Promise.all(
    logs.map(async (l): Promise<CtLogTickResult> => {
      const r = await processLog({ id: l.id, name: l.name, url: l.url }, { nextIndex: l.next_index }, ctx.matcher, {
        deadlineAt: start + o.deadlineMs,
        maxTiles: ctMaxTiles(),
        concurrency: 8,
        maxBacklogEntries: ctMaxBacklog(),
      });
      return saveLogResult(db, l, r, log);
    }),
  );
  const forwarded = await forwardCtMatches(db, log).catch((e) => {
    log(`ct forward: ${(e as Error).message}`);
    return 0;
  });
  return { logs: results, forwarded };
}

type CtLogRow = Database["public"]["Tables"]["ct_logs"]["Row"];

/** Matches first, checkpoint second: a crash between them repeats one batch (deduplicated), never skips one. */
async function saveLogResult(db: Db, l: CtLogRow, r: CtProcessResult, log: (m: string) => void): Promise<CtLogTickResult> {
  const brandOrg = new Map<string, string>();
  const rows = r.matches.map((m: CtLogMatch) => {
    if (m.orgId) brandOrg.set(m.brandId, m.orgId);
    return {
      brand_id: m.brandId, org_id: m.orgId, registrable_domain: m.registrableDomain, hostname: m.hostname, token: m.token,
      match_kind: m.kind, log_id: m.logId, entry_index: m.entryIndex, entry_at: new Date(m.entryAt).toISOString(),
    };
  });
  let newMatches = 0;
  let error = r.error;
  if (rows.length) {
    const { data, error: e } = await db.rpc("ct_record_matches", { p_matches: rows });
    if (e) {
      // Not stored: keep the old checkpoint so the next run reads these tiles again.
      error = `saving matches: ${e.message}`;
      log(`ct ${l.id}: ${error}`);
      await db.from("ct_logs").update({ last_error: error, last_run_at: new Date().toISOString(), lease_owner: null, lease_until: null }).eq("id", l.id);
      return summary(l, r, 0, error, l.next_index);
    }
    newMatches = data ?? 0;
  }
  const { error: e2 } = await db
    .from("ct_logs")
    .update({
      next_index: r.nextIndex,
      tree_size: r.treeSize || l.tree_size,
      last_entry_at: r.lastEntryAt ? new Date(r.lastEntryAt).toISOString() : l.last_entry_at,
      last_run_at: new Date().toISOString(),
      last_error: error ?? null,
      entries_total: (l.entries_total ?? 0) + r.entries,
      bytes_total: (l.bytes_total ?? 0) + r.bytes,
      skipped_total: (l.skipped_total ?? 0) + r.skipped,
      lease_owner: null,
      lease_until: null,
    })
    .eq("id", l.id);
  if (e2) log(`ct ${l.id}: saving checkpoint: ${e2.message}`);
  await db.rpc("ct_add_daily", {
    p_log: l.id, p_entries: r.entries, p_bytes: r.bytes, p_tiles: r.tiles, p_cpu_ms: r.cpuMs, p_matches: rows.length, p_skipped: r.skipped, p_errors: error ? 1 : 0,
  });
  if (r.skipped) log(`ct ${l.id}: backlog over the cap, ${r.skipped} entries skipped (coverage gap)`);
  return summary(l, r, newMatches, error, r.nextIndex);
}

function summary(l: CtLogRow, r: CtProcessResult, newMatches: number, error: string | undefined, nextIndex: number | null): CtLogTickResult {
  const last = r.lastEntryAt ?? (l.last_entry_at ? Date.parse(l.last_entry_at) : null);
  return {
    log: l.id, tiles: r.tiles, entries: r.entries, mb: Math.round(r.bytes / 1e5) / 10,
    backlog: Math.max(0, (r.treeSize || l.tree_size || 0) - (nextIndex ?? 0)),
    lagSeconds: last ? Math.round((Date.now() - last) / 1000) : null,
    matches: r.matches.length, newMatches, skipped: r.skipped, cpuMs: r.cpuMs, error,
  };
}

/** Pending matches become a light scan per brand (inspection only; no search, no permutations). */
export async function forwardCtMatches(db: Db, log: (m: string) => void = () => {}, maxBrands = 5): Promise<number> {
  // Only customers get automatic inspection; a prospect's matches wait for a scan someone starts (they are its seeds).
  const { data, error } = await db.from("ct_matches").select("brand_id, org_id, organizations!inner(stage)").eq("status", "pending").eq("organizations.stage", "customer").limit(500);
  if (error) {
    if (!missingTable(error)) log(`ct pending: ${error.message}`);
    return 0;
  }
  let brands = [...new Map((data ?? []).map((m) => [m.brand_id, m.org_id])).entries()];
  if (!brands.length) return 0;
  const ids = brands.map(([id]) => id);
  // Brands whose regular scan is due within 10 minutes: that scan inspects the matches (and is not blocked by ours).
  const soon = new Date(Date.now() + 600_000).toISOString();
  const { data: due } = await db.from("brands").select("id").in("id", ids).eq("monitoring_enabled", true).or(`next_scan_at.is.null,next_scan_at.lte.${soon}`);
  // A CT scan that failed in the last hour is not retried every minute (the matches stay pending).
  const { data: failed } = await db.from("scans").select("brand_id").in("brand_id", ids).eq("status", "failed").filter("options->>ct", "eq", "true").gte("finished_at", new Date(Date.now() - 3_600_000).toISOString());
  const hold = new Set([...(due ?? []).map((b) => b.id), ...(failed ?? []).map((f) => f.brand_id)]);
  brands = brands.filter(([id]) => !hold.has(id)).slice(0, maxBrands);
  let queued = 0;
  for (const [brandId, orgId] of brands) {
    // A brand with a scan already queued or running is skipped: that scan picks the pending matches up itself.
    const r = await enqueueScan(db, { orgId, brandId, kind: "monitoring", options: { search: false, typos: false, nrdDays: 0, ct: true } });
    if ("scanId" in r) queued++;
  }
  return queued;
}

/** Pending CT matches of a brand, as scan seeds (any scan of the brand inspects them). */
export async function pendingCtSeeds(db: Db, brandId: string, limit = 60) {
  const { data, error } = await db
    .from("ct_matches")
    .select("id, registrable_domain, hostname, token, match_kind, first_log_id, entry_at")
    .eq("brand_id", brandId)
    .eq("status", "pending")
    .order("first_seen_at")
    .limit(limit);
  if (error) return { ids: [] as string[], seeds: [] };
  return {
    ids: (data ?? []).map((m) => m.id),
    seeds: (data ?? []).map((m) => ({
      domain: m.registrable_domain,
      query: m.token,
      at: m.entry_at ?? new Date().toISOString(),
      detail: `certificate for ${m.hostname} in ${m.first_log_id}${m.match_kind === "typo" ? " (typo of the brand)" : ""}`,
    })),
  };
}

export async function markCtForwarded(db: Db, ids: string[], scanId: string) {
  if (!ids.length) return;
  await db.from("ct_matches").update({ status: "forwarded", scan_id: scanId, forwarded_at: new Date().toISOString() }).in("id", ids);
}

/** Per-log checkpoint, backlog, latency, volume, unique contribution, and match counts. */
export async function ctStatus(db: Db) {
  const { data: logs, error } = await db.from("ct_logs").select("*").order("id");
  if (error) return { error: missingTable(error) ? "ct tables missing" : error.message };
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const { data: daily } = await db.from("ct_log_daily").select("*").gte("day", since).order("day", { ascending: false });
  const { data: matches } = await db.from("ct_matches").select("status, logs, first_log_id").gte("first_seen_at", new Date(Date.now() - 30 * 86_400_000).toISOString()).limit(10000);
  const unique = new Map<string, number>();
  for (const m of matches ?? []) if (m.logs.length === 1) unique.set(m.logs[0] as string, (unique.get(m.logs[0] as string) ?? 0) + 1);
  const now = Date.now();
  return {
    alertLagMinutes: ctAlertLagMinutes(),
    logs: (logs ?? []).map((l) => {
      const lag = l.last_entry_at ? Math.round((now - Date.parse(l.last_entry_at)) / 1000) : null;
      return {
        id: l.id, enabled: l.enabled, nextIndex: l.next_index, treeSize: l.tree_size,
        backlog: l.tree_size !== null && l.next_index !== null ? l.tree_size - l.next_index : null,
        lagSeconds: lag, lagging: lag !== null && lag > ctAlertLagMinutes() * 60,
        lastRunAt: l.last_run_at, lastError: l.last_error, entriesTotal: l.entries_total, gbTotal: Math.round(l.bytes_total / 1e8) / 10,
        skippedTotal: l.skipped_total, measuredCoverage: CT_MEASURED_COVERAGE[l.id] ?? null,
        uniqueDomains30d: unique.get(l.id) ?? 0,
      };
    }),
    daily: daily ?? [],
    matches30d: {
      total: (matches ?? []).length,
      pending: (matches ?? []).filter((m) => m.status === "pending").length,
      forwarded: (matches ?? []).filter((m) => m.status === "forwarded").length,
    },
  };
}

/** Enabled logs whose processing latency is over the alert threshold (or that never ran), for the operator mail. */
export function laggingLogs(status: Awaited<ReturnType<typeof ctStatus>>): string[] {
  if ("error" in status) return [];
  return status.logs.filter((l) => l.enabled && (l.lagging || (l.lastError && l.lagSeconds === null))).map((l) => `${l.id}: ${l.lagSeconds === null ? "never processed" : `${Math.round(l.lagSeconds / 60)} min behind`}${l.lastError ? ` (${l.lastError})` : ""}`);
}
