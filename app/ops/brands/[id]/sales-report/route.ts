import { createHash } from "node:crypto";
import { mapLimit } from "@/discovery/net";
import { requireStaff } from "@/lib/auth";
import { COMPANY } from "@/lib/site";
import { SITE_URL } from "@/lib/siteUrl";
import { REVIEW_SCORE } from "@/ops/dashboard";
import { fetchReportImage } from "@/ops/reportImage";
import { buildSalesReport, PRINT_HANDLER, renderSalesReport } from "@/ops/salesReport";

// Product photos are fetched from the platforms and re-encoded per request.
export const maxDuration = 60;

/**
 * Sales (teaser) report for a prospect brand: confirmed findings only, without URLs, domains or seller names.
 * `?download=1` returns the same self-contained HTML as a file to email; print it to PDF from the browser.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sp = new URL(req.url).searchParams;
  const download = sp.has("download");
  // Default: with the finding URLs. `?teaser=1`: without links (platform, photo, kind and price only).
  const teaser = sp.has("teaser");
  const { db } = await requireStaff();
  const { data: brand } = await db.from("brands").select("id, name").eq("id", id).maybeSingle();
  if (!brand) return new Response("not found", { status: 404 });
  const { data: rows } = await db
    .from("findings")
    .select("id, url, registrable_domain, first_seen, category, score, facts")
    .eq("brand_id", id)
    .eq("review_status", "confirmed_threat")
    .order("score", { ascending: false })
    .limit(2000);
  const { count: pending } = await db
    .from("findings")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", id)
    .in("review_status", ["new", "watch"])
    .gte("score", REVIEW_SCORE);
  const report = buildSalesReport(brand.name, rows ?? [], 12, pending ?? 0);
  const images = new Map<string, string>();
  await mapLimit(report.items, 6, async (item) => {
    const uri = await fetchReportImage(item.imageUrls);
    if (uri) images.set(item.id, uri);
  });
  const html = renderSalesReport(report, images, {
    generatedAt: new Date(),
    contactEmail: COMPANY.email,
    siteUrl: SITE_URL,
    downloadHref: download ? undefined : teaser ? "?teaser=1&download=1" : "?download=1",
    showLinks: !teaser,
  });
  const printHash = createHash("sha256").update(PRINT_HANDLER).digest("base64");
  const slug = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "merk";
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'unsafe-hashes' 'sha256-${printHash}'`,
      "cache-control": "no-store",
      ...(download ? { "content-disposition": `attachment; filename="unfake-scanrapport-${slug}.html"` } : {}),
    },
  });
}
