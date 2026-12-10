import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types";
import { normalizeWebsite } from "./csv";
import { nameFromWebAddress } from "./mapping";

/**
 * Bulk prospect import (ops "Import prospects"): one company per line, brand name + official website.
 * Each line becomes a prospect organization with one brand; optional discovery scans are queued one after another.
 */

export const BULK_IMPORT_MAX_LINES = 100;

/** Organizations created by one bulk import share this `source` value; it identifies the import batch. */
export const BULK_SOURCE_PREFIX = "bulk import ";
export const bulkSource = (at: Date) => `${BULK_SOURCE_PREFIX}${at.toISOString().slice(0, 19)}Z`;
export const isBulkSource = (s: string | null | undefined): s is string => !!s && s.startsWith(BULK_SOURCE_PREFIX);
/** When the batch was imported (ISO), from its source value. */
export const bulkSourceTime = (s: string) => s.slice(BULK_SOURCE_PREFIX.length);

export interface BulkLine {
  line: number;
  name: string;
  website: string;
  /** Registrable host of the website ("merrachi.com"), used as the brand's official domain. */
  host: string;
}

export interface BulkParse {
  rows: BulkLine[];
  errors: { line: number; text: string; reason: string }[];
}

const looksLikeSite = (t: string) => /^(https?:\/\/|www\.)/i.test(t) || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(t);

/**
 * Parses pasted lines like "Merrachi, https://merrachi.com", "Little Dutch<TAB>littledutch.com",
 * "Rains rains.com" or just "secrid.com". The last token that looks like a web address is the website; the text
 * before it is the brand name (derived from the address when empty). Duplicate websites in the paste are skipped.
 */
export function parseBulkLines(text: string, maxLines = BULK_IMPORT_MAX_LINES): BulkParse {
  const rows: BulkLine[] = [];
  const errors: BulkParse["errors"] = [];
  const seen = new Set<string>();
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  let counted = 0;
  for (const [i, raw] of lines.entries()) {
    const line = i + 1;
    const t = raw.trim();
    if (!t || t.startsWith("#")) continue;
    if (++counted > maxLines) {
      errors.push({ line, text: t.slice(0, 120), reason: `only the first ${maxLines} companies are imported per run` });
      break;
    }
    const tokens = t.split(/[\s,;|]+/).filter(Boolean);
    const at = tokens.findLastIndex(looksLikeSite);
    if (at < 0) {
      errors.push({ line, text: t.slice(0, 120), reason: "no website found" });
      continue;
    }
    const website = normalizeWebsite(tokens[at] ?? "");
    if (!website) {
      errors.push({ line, text: t.slice(0, 120), reason: "invalid website" });
      continue;
    }
    // Name = everything before the website, without separators ("Merrachi -", "Merrachi:", "\"Merrachi\"").
    const idx = t.lastIndexOf(tokens[at] ?? "");
    const typed = t
      .slice(0, idx)
      .replace(/[\s,;|\t:–—-]+$/u, "")
      .replace(/^["']|["']$/g, "")
      .trim();
    const name = (typed && (nameFromWebAddress(typed) ?? typed)) || nameFromWebAddress(website) || "";
    if (!name) {
      errors.push({ line, text: t.slice(0, 120), reason: "no brand name" });
      continue;
    }
    if (seen.has(website)) {
      errors.push({ line, text: t.slice(0, 120), reason: `duplicate of an earlier line (${website.replace("https://", "")})` });
      continue;
    }
    seen.add(website);
    rows.push({ line, name: name.slice(0, 200), website, host: website.replace("https://", "") });
  }
  return { rows, errors };
}

export interface Existing {
  /** Normalized websites of existing organizations. */
  websites: Set<string>;
  /** Lowercase names of existing organizations. */
  names: Set<string>;
  /** Official domains of existing brands. */
  domains: Set<string>;
}

/** Splits parsed lines into new prospects and ones that already exist (any stage), with the reason. */
export function splitExisting(rows: BulkLine[], ex: Existing) {
  const fresh: BulkLine[] = [];
  const skipped: { row: BulkLine; reason: string }[] = [];
  for (const r of rows) {
    const reason = ex.websites.has(r.website)
      ? "website already exists"
      : ex.domains.has(r.host)
        ? "domain is already an official domain of a brand"
        : ex.names.has(r.name.toLowerCase())
          ? "an organization with this name already exists"
          : null;
    if (reason) skipped.push({ row: r, reason });
    else fresh.push(r);
  }
  return { fresh, skipped };
}

/** Minutes between two queued import scans, so customer scans can run in between (BULK_SCAN_SPACING_MINUTES). */
export const bulkScanSpacingMinutes = () => Math.max(0, Number(process.env.BULK_SCAN_SPACING_MINUTES ?? 10));

/**
 * Start times for n import scans: one every `spacingMin` minutes, after `start` and after the last scan job that is
 * already waiting (`lastQueued`), so a second import queues behind the first instead of beside it. The job runner
 * takes jobs in run_after order, so a customer's scan queued meanwhile runs before the next import scan.
 */
export function staggeredRunAfter(n: number, start: Date, lastQueued: Date | null, spacingMin = bulkScanSpacingMinutes()): string[] {
  const step = spacingMin * 60_000;
  const first = Math.max(start.getTime(), lastQueued ? lastQueued.getTime() + step : 0);
  return Array.from({ length: n }, (_, i) => new Date(first + i * step).toISOString());
}

export type ImportScanState = "not scanned" | "queued" | "running" | "done" | "failed" | "cancelled";

/** State of a brand's scan for the progress table: its latest scan, or "not scanned". */
export function scanState(latest: { status: string } | undefined): ImportScanState {
  if (!latest) return "not scanned";
  return (["queued", "running", "done", "failed", "cancelled"] as const).find((s) => s === latest.status) ?? "queued";
}

export function batchCounts(states: ImportScanState[]) {
  const c: Record<ImportScanState, number> = { "not scanned": 0, queued: 0, running: 0, done: 0, failed: 0, cancelled: 0 };
  for (const s of states) c[s]++;
  return c;
}

type Db = SupabaseClient<Database>;

export interface BatchRow {
  orgId: string;
  name: string;
  website: string | null;
  stage: string;
  createdAt: string;
  brandId: string | null;
  brandName: string | null;
  scan: { id: string; status: string; error: string | null; created_at: string; options: unknown; kind: string } | undefined;
  state: ImportScanState;
}

/** The prospects of the given import batches with each brand's latest scan (newest batch first). */
export async function loadBatchRows(db: Db, sources: string[]): Promise<BatchRow[]> {
  if (!sources.length) return [];
  const { data: orgs } = await db
    .from("organizations")
    .select("id, name, website, stage, source, created_at, brands(id, name)")
    .in("source", sources)
    .order("created_at", { ascending: true })
    .limit(1000);
  const brandIds = (orgs ?? []).flatMap((o) => (o.brands ?? []).map((b) => b.id));
  const latest = new Map<string, NonNullable<BatchRow["scan"]>>();
  for (let i = 0; i < brandIds.length; i += 200) {
    const { data } = await db
      .from("scans")
      .select("id, brand_id, status, error, created_at, options, kind")
      .in("brand_id", brandIds.slice(i, i + 200))
      .order("created_at", { ascending: false })
      .limit(2000);
    for (const s of data ?? []) if (!latest.has(s.brand_id)) latest.set(s.brand_id, s);
  }
  return (orgs ?? []).flatMap((o) => {
    const brands = o.brands?.length ? o.brands : [null];
    return brands.map((b) => {
      const scan = b ? latest.get(b.id) : undefined;
      return { orgId: o.id, name: o.name, website: o.website, stage: o.stage, createdAt: o.created_at, brandId: b?.id ?? null, brandName: b?.name ?? null, scan, state: scanState(scan) };
    });
  });
}

/** Import batches (source values), newest first. */
export async function recentBatches(db: Db, limit = 10): Promise<string[]> {
  const { data } = await db.from("organizations").select("source").like("source", `${BULK_SOURCE_PREFIX}%`).order("created_at", { ascending: false }).limit(2000);
  return [...new Set((data ?? []).map((o) => o.source).filter(isBulkSource))].slice(0, limit);
}
