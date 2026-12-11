import { requireStaff } from "@/lib/auth";
import { htmlToPdf } from "@/ops/pdf";
import { pdfHeaderFooter, reportParams } from "@/ops/salesReport";
import { loadSalesReport } from "@/ops/salesReportData";

// Rechecking the report's websites (up to ~2 minutes), Chromium start-up plus image loading.
export const maxDuration = 300;

/** The sales report as an A4 PDF, rendered server side (same HTML as the report page, print layout). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { lang, links, historical } = reportParams(req);
  const { db } = await requireStaff();
  // Websites are rechecked right before the PDF is made (unless checked in the last hour, e.g. from the HTML view).
  const out = await loadSalesReport(db, id, { lang, showLinks: links, includeHistorical: historical, recheck: { maxAgeMinutes: 60, deadlineMs: 120_000 } });
  if (!out) return new Response("not found", { status: 404 });
  const pdf = await htmlToPdf(out.html, pdfHeaderFooter(out.brandName, lang));
  const slug = out.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";
  return new Response(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="unfake-${lang === "nl" ? "rapport" : "report"}-${slug}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
