import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { UsageRow } from "../discovery/budget";
import { renderReport } from "../discovery/report";
import type { Database } from "../lib/database.types";
import { allPages, brandProfile, candidateFromFinding } from "./mapping";
import { reportFileName } from "./scanReportFile";

/** Discovery (prospect) report for a scan's brand, built only from stored findings. Dismissed findings are left out. */
export async function loadScanReport(db: SupabaseClient<Database>, scanId: string): Promise<{ html: string; fileName: string } | null> {
  const { data: s } = await db.from("scans").select("*, brands(*)").eq("id", scanId).maybeSingle();
  if (!s?.brands) return null;
  // The API returns at most 1,000 rows per request (Supabase max rows), so read in pages: a single .limit(5000) silently
  // cut a 2,384-finding brand to 1,000 rows and dropped half of its review queue from the report.
  const rows = await allPages((from, to) =>
    db
      .from("findings")
      .select("candidate_key, url, normalized_url, registrable_domain, first_seen, last_seen, retrieval, inspected_at, facts, assessment, ai")
      .eq("brand_id", s.brand_id)
      .neq("review_status", "dismissed")
      .order("candidate_key")
      .range(from, to),
  );
  const cands = rows.map((f) => candidateFromFinding(f, s.brand_id));
  const html = renderReport(brandProfile(s.brands), cands, (s.metrics ?? {}) as Record<string, unknown>, (s.usage ?? []) as unknown as UsageRow[]);
  return { html, fileName: reportFileName(s.brands.name, s.finished_at ?? s.created_at) };
}

/** Latest finished scan of an organization (any of its brands). */
export async function latestDoneScanId(db: SupabaseClient<Database>, orgId: string): Promise<string | null> {
  const { data } = await db
    .from("scans")
    .select("id")
    .eq("org_id", orgId)
    .eq("status", "done")
    .order("finished_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

export function scanReportResponse(out: { html: string; fileName: string }, download: boolean): Response {
  return new Response(out.html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'",
      "cache-control": "no-store",
      ...(download ? { "content-disposition": `attachment; filename="${out.fileName}"` } : {}),
    },
  });
}
