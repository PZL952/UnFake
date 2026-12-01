/**
 * Re-checks of submitted cases. A check only records what it observed and, when the target looks gone,
 * PROPOSES "removed": the operator confirms by changing the status. Nothing here changes a case status.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { Budget } from "../discovery/budget";
import { inspectHtml } from "../discovery/inspect";
import { fetchErrorReason, safeFetch } from "../discovery/safeFetch";
import type { BrandProfile } from "../discovery/types";
import type { Database } from "../lib/database.types";
import { brandProfile } from "./mapping";
import { type Mail, removalProposedMail } from "./notifications";

type Db = SupabaseClient<Database>;

export type RecheckOutcome = "online" | "looks_removed" | "inconclusive";

export interface TargetObservation {
  error?: string;
  status?: number;
  finalUrl?: string;
  title?: string;
  brandMentions?: number;
  shopSignals?: number;
  goneSignals?: string[]; // parked / suspended / "no longer available" markers
}

/** Deterministic judgement of one observation. "looks_removed" is a proposal, never a status. */
export function judgeTarget(o: TargetObservation): { outcome: RecheckOutcome; reasons: string[] } {
  if (o.error) {
    if (/does not resolve|dns: not found/i.test(o.error)) return { outcome: "looks_removed", reasons: ["domain no longer resolves"] };
    return { outcome: "inconclusive", reasons: [`unreachable: ${o.error}`] };
  }
  const s = o.status ?? 0;
  if (s === 404 || s === 410) return { outcome: "looks_removed", reasons: [`HTTP ${s}`] };
  if (s === 451) return { outcome: "looks_removed", reasons: ["HTTP 451 (blocked for legal reasons)"] };
  if (s < 200 || s >= 300) return { outcome: "inconclusive", reasons: [`HTTP ${s}`] };
  if (o.goneSignals?.length) return { outcome: "looks_removed", reasons: [`page shows: ${o.goneSignals.slice(0, 3).join(", ")}`] };
  if ((o.brandMentions ?? 0) === 0) return { outcome: "looks_removed", reasons: ["brand no longer mentioned on the page"] };
  return { outcome: "online", reasons: [`brand mentioned ${o.brandMentions} time(s)${o.shopSignals ? `, ${o.shopSignals} shop marker(s)` : ""}`] };
}

export function describeObservation(o: TargetObservation): string {
  if (o.error) return `Target unreachable: ${o.error}`;
  return `HTTP ${o.status} at ${o.finalUrl}; title "${(o.title ?? "").slice(0, 100)}"; brand mentions ${o.brandMentions ?? 0}; shop markers ${o.shopSignals ?? 0}; parked/suspended markers ${o.goneSignals?.length ?? 0}`;
}

/** Fetches the target once via safeFetch and inspects it (free; no JavaScript). */
export async function observeTarget(url: string, brand: BrandProfile, budget: Budget): Promise<TargetObservation> {
  const res = await safeFetch(url, budget).catch((e) => e as Error);
  if (res instanceof Error) return { error: fetchErrorReason(res) };
  const p = inspectHtml(res.body, { finalUrl: res.finalUrl, status: res.status, chain: res.chain, bytes: res.bytes }, brand);
  return { status: res.status, finalUrl: res.finalUrl, title: p.title, brandMentions: p.brandMentions, shopSignals: p.shopSignals.length, goneSignals: [...p.parkedSignals, ...p.inactiveSignals] };
}

export const RECHECK_STATUSES = ["submitted", "acknowledged", "not_removed"] as const;
export const RECHECK_INTERVAL_HOURS = 24;

/** Which of these cases are due: no verification yet, or the latest one is older than the interval. */
export function dueForRecheck(cases: { id: string }[], lastCheck: Map<string, string>, now: Date, intervalHours = RECHECK_INTERVAL_HOURS): string[] {
  const cutoff = now.getTime() - intervalHours * 3_600_000;
  return cases.filter((c) => {
    const last = lastCheck.get(c.id);
    return !last || Date.parse(last) <= cutoff;
  }).map((c) => c.id);
}

export interface RecheckResult {
  checked: number;
  proposedRemoved: { caseId: string; title: string; reasons: string[] }[];
}

/**
 * Daily automatic re-check of submitted cases, a few per cron tick. Records a verification event per case.
 * When a target newly looks removed, the operator gets one mail (via `notify`) to confirm it.
 */
export async function recheckSubmittedCases(
  db: Db,
  opts: { now?: Date; limit?: number; origin?: string; notify?: (m: Mail) => Promise<unknown>; log?: (m: string) => void } = {},
): Promise<RecheckResult> {
  const now = opts.now ?? new Date();
  const log = opts.log ?? (() => {});
  const { data: cases, error } = await db.from("cases").select("id, org_id, title, target_url, brands(*)").in("status", [...RECHECK_STATUSES]).limit(500);
  if (error || !cases?.length) {
    if (error) log(`recheck: ${error.message}`);
    return { checked: 0, proposedRemoved: [] };
  }
  const { data: checks } = await db
    .from("case_events")
    .select("case_id, created_at, data")
    .eq("kind", "verification")
    .in("case_id", cases.map((c) => c.id))
    .order("created_at", { ascending: false })
    .limit(5000);
  const lastCheck = new Map<string, string>();
  const lastOutcome = new Map<string, string | undefined>();
  for (const e of checks ?? []) {
    if (lastCheck.has(e.case_id)) continue;
    lastCheck.set(e.case_id, e.created_at);
    lastOutcome.set(e.case_id, (e.data as { outcome?: string } | null)?.outcome);
  }
  const due = new Set(dueForRecheck(cases, lastCheck, now).slice(0, opts.limit ?? 5));
  const result: RecheckResult = { checked: 0, proposedRemoved: [] };
  for (const c of cases.filter((x) => due.has(x.id))) {
    if (!c.brands) continue;
    const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 10 });
    const o = await observeTarget(c.target_url, brandProfile(c.brands), budget);
    const { outcome, reasons } = judgeTarget(o);
    const note = `Automatic re-check: ${describeObservation(o)}${outcome === "looks_removed" ? `. Looks removed (${reasons.join("; ")}); awaiting operator confirmation.` : ""}`;
    await db.from("case_events").insert({ case_id: c.id, org_id: c.org_id, kind: "verification", note, data: { checkedAt: now.toISOString(), automatic: true, outcome, reasons } });
    result.checked++;
    if (outcome === "looks_removed" && lastOutcome.get(c.id) !== "looks_removed") result.proposedRemoved.push({ caseId: c.id, title: c.title, reasons });
  }
  if (result.proposedRemoved.length && opts.notify) {
    const base = (opts.origin ?? "").replace(/\/$/, "");
    await opts.notify(removalProposedMail(result.proposedRemoved.map((p) => ({ title: p.title, reasons: p.reasons, url: `${base}/ops/cases/${p.caseId}` })))).catch((e) => log(`recheck mail: ${(e as Error).message}`));
  }
  return result;
}
