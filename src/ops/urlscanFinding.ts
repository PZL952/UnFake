/**
 * Findings whose site refuses our own fetch (403 and the like) are checked once through urlscan.io: their browser
 * visits the page from their infrastructure, we keep the screenshot as evidence and read the rendered page with the
 * same deterministic inspector as any other page, then re-score. Never bypasses CAPTCHAs or logins: when urlscan is
 * blocked too, that is recorded and the finding stays "insufficient evidence".
 */
import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Budget } from "../discovery/budget";
import { inspectHtml } from "../discovery/inspect";
import { isWithinDomains } from "../discovery/normalize";
import { assessDomainCandidate, PLATFORM_DOMAINS } from "../discovery/score";
import { type UrlscanCapture, UrlscanError, urlscanCapture, urlscanConfigured } from "../discovery/sources/urlscan";
import type { Candidate } from "../discovery/types";
import type { Database, Json } from "../lib/database.types";
import { brandProfile, candidateFromFinding } from "./mapping";

type Db = SupabaseClient<Database>;
type Capture = (url: string, budget: Budget) => Promise<UrlscanCapture>;

/** Minimum score for the automatic check (the review queue starts at 30). */
export const URLSCAN_AUTO_MIN_SCORE = 30;

/** Whether a finding (new or on watch) is a blocked domain finding that has not been through urlscan yet. */
export function needsRenderedCheck(f: { category: string | null; facts: Json; review_status?: string }): boolean {
  const c = (f.facts ?? {}) as Partial<Candidate>;
  if (f.category !== "insufficient_evidence") return false;
  if (f.review_status && f.review_status !== "new" && f.review_status !== "watch") return false;
  if (c.urlscan || c.page?.via === "urlscan") return false;
  return Boolean(c.domain?.resolves);
}

export interface RenderedCheckResult {
  ok: boolean;
  note: string;
  score?: number;
  category?: string | null;
}

async function store(db: Db, orgId: string, findingId: string, bytes: Uint8Array, name: string, type: string) {
  const buf = Buffer.from(bytes);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const path = `${orgId}/findings/${findingId}/${randomUUID()}-${name}`;
  const { error } = await db.storage.from("evidence").upload(path, buf, { contentType: type, upsert: false });
  if (error) throw new Error(`upload failed: ${error.message}`);
  return { path, sha256, bytes: buf.length };
}

/** Runs one urlscan check for a finding, stores the evidence and re-scores. Records failures on the finding too. */
export async function renderedCheck(db: Db, findingId: string, opts: { actor?: string; now?: Date; capture?: Capture } = {}): Promise<RenderedCheckResult> {
  const now = opts.now ?? new Date();
  const { data: f } = await db.from("findings").select("*, brands(*)").eq("id", findingId).maybeSingle();
  if (!f?.brands) return { ok: false, note: "finding not found" };
  const brand = brandProfile(f.brands);
  const cand = candidateFromFinding(f, f.brand_id);
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 40 });
  const cap = await (opts.capture ?? urlscanCapture)(f.url, budget).catch((e) => e as Error);
  const checkedAt = now.toISOString();
  if (cap instanceof Error) {
    const reason = cap instanceof UrlscanError ? cap.message : "urlscan request failed";
    cand.urlscan = { uuid: "", resultUrl: "", checkedAt, error: reason.slice(0, 200) };
    const { assessment: _a, ai: _ai, id: _id, brandId: _b, ...facts } = cand;
    await db.from("findings").update({ facts: JSON.parse(JSON.stringify(facts)) }).eq("id", f.id);
    return { ok: false, note: `urlscan check failed: ${reason}` };
  }

  const stamp = checkedAt.slice(0, 19).replace(/:/g, "");
  const where = `${cap.finalUrl ?? f.url}${cap.status ? ` (HTTP ${cap.status})` : ""}${cap.ip ? `, IP ${cap.ip}${cap.country ? ` ${cap.country}` : ""}` : ""}`;
  const shot = await store(db, f.org_id, f.id, cap.screenshot, `screenshot-${stamp}.png`, "image/png");
  await db.from("evidence").insert({
    org_id: f.org_id, finding_id: f.id, kind: "screenshot", storage_path: shot.path, file_name: `screenshot-${stamp}.png`, content_type: "image/png", bytes: shot.bytes, sha256: shot.sha256,
    source_url: cap.finalUrl ?? f.url, captured_at: checkedAt, description: `Screenshot by urlscan.io (${cap.visibility} scan ${cap.resultUrl}) of ${where}`, uploaded_by: opts.actor ?? null,
  });
  cand.urlscan = { uuid: cap.uuid, resultUrl: cap.resultUrl, checkedAt, status: cap.status };

  // Ads, social posts and marketplace listings: the screenshot is the evidence. Their pages are not read or re-scored
  // (the assessment comes from the Ad Library / search data).
  if (isWithinDomains(f.registrable_domain, PLATFORM_DOMAINS)) {
    const { assessment: _a, ai: _ai, id: _id, brandId: _b, ...facts } = cand;
    await db.from("findings").update({ facts: JSON.parse(JSON.stringify(facts)) }).eq("id", f.id);
    return { ok: true, note: `urlscan.io screenshot saved (platform page; assessment unchanged). ${cap.resultUrl}`, score: f.score, category: f.category };
  }

  let read = false;
  if (cap.dom && (cap.status ?? 200) < 400) {
    const header = `<!-- Rendered DOM captured by urlscan.io scan ${cap.uuid} for Unfake ${checkedAt}; page ${where} -->\n`;
    const domBytes = new TextEncoder().encode(header + cap.dom);
    const dom = await store(db, f.org_id, f.id, domBytes, `rendered-dom-${stamp}.html`, "text/html");
    await db.from("evidence").insert({
      org_id: f.org_id, finding_id: f.id, kind: "html", storage_path: dom.path, file_name: `rendered-dom-${stamp}.html`, content_type: "text/html", bytes: dom.bytes, sha256: dom.sha256,
      source_url: cap.finalUrl ?? f.url, captured_at: checkedAt, description: `Rendered page (after JavaScript) from urlscan.io scan ${cap.resultUrl}`, uploaded_by: opts.actor ?? null,
    });
    cand.page = { ...inspectHtml(cap.dom, { finalUrl: cap.finalUrl ?? f.url, status: cap.status ?? 200, chain: [], bytes: domBytes.length }, brand), via: "urlscan" };
    cand.retrieval = "retrieved";
    cand.title = cand.page.title ?? cand.title;
    cand.inspectedAt = checkedAt;
    read = true;
  }
  const assessment = assessDomainCandidate(cand, brand, now.getTime());
  const { assessment: _a, ai: _ai, id: _id, brandId: _b, ...facts } = cand;
  await db
    .from("findings")
    .update({ facts: JSON.parse(JSON.stringify(facts)), retrieval: cand.retrieval, inspected_at: cand.inspectedAt ?? f.inspected_at, score: assessment.score, category: assessment.category, assessment: assessment as unknown as Json })
    .eq("id", f.id);
  const note = read
    ? `urlscan.io read the page: ${assessment.category}, score ${f.score} → ${assessment.score}. ${cap.resultUrl}`
    : `urlscan.io made a screenshot but could not read the page${cap.status ? ` (HTTP ${cap.status})` : ""}. ${cap.resultUrl}`;
  return { ok: true, note, score: assessment.score, category: assessment.category };
}

/** Cron: at most `limit` blocked findings per tick get the urlscan check (free plan, ~30 s each). */
export async function renderedCheckBlockedFindings(db: Db, opts: { limit?: number; log?: (m: string) => void; capture?: Capture } = {}) {
  if (!opts.capture && !urlscanConfigured()) return { checked: 0 };
  const { data, error } = await db
    .from("findings")
    .select("id, category, facts, review_status, score")
    .eq("category", "insufficient_evidence")
    .in("review_status", ["new", "watch"])
    .gte("score", URLSCAN_AUTO_MIN_SCORE)
    .order("score", { ascending: false })
    .limit(50);
  if (error) {
    opts.log?.(`urlscan auto: ${error.message}`);
    return { checked: 0 };
  }
  const due = (data ?? []).filter(needsRenderedCheck).slice(0, opts.limit ?? 1);
  const notes: string[] = [];
  for (const f of due) {
    const r = await renderedCheck(db, f.id, { capture: opts.capture }).catch((e) => ({ ok: false, note: (e as Error).message }));
    notes.push(`${f.id}: ${r.note}`);
  }
  return { checked: due.length, notes };
}
