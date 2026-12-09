import type { UsageRow } from "@/discovery/budget";
import { renderReport } from "@/discovery/report";
import { requireStaff } from "@/lib/auth";
import { allPages, brandProfile, candidateFromFinding } from "@/ops/mapping";

/** Prospect report for a scan's brand, built only from stored findings. Dismissed findings are left out. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireStaff();
  const { data: s } = await db.from("scans").select("*, brands(*)").eq("id", id).maybeSingle();
  if (!s?.brands) return new Response("not found", { status: 404 });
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
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'",
      "cache-control": "no-store",
    },
  });
}
