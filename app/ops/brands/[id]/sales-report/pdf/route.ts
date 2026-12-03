import { requireStaff } from "@/lib/auth";
import { htmlToPdf } from "@/ops/pdf";
import { pdfHeaderFooter, reportParams } from "@/ops/salesReport";
import { loadSalesReport } from "@/ops/salesReportData";

// Chromium start-up plus image loading.
export const maxDuration = 60;

/** The sales report as an A4 PDF, rendered server side (same HTML as the report page, print layout). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { lang, links } = reportParams(req);
  const { db } = await requireStaff();
  const out = await loadSalesReport(db, id, { lang, showLinks: links });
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
