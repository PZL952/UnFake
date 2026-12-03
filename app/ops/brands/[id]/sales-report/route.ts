import { requireStaff } from "@/lib/auth";
import { type Lang, reportParams, type SalesReport } from "@/ops/salesReport";
import { loadSalesReport } from "@/ops/salesReportData";

// Screenshots and product photos are loaded and re-encoded per request.
export const maxDuration = 60;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/** Staff-only toolbar: PDF/HTML downloads, language and links switches, and what to fix before sending. */
function toolbar(params: URLSearchParams, lang: Lang, links: boolean) {
  const q = (over: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    p.delete("download");
    for (const [k, v] of Object.entries(over)) v === null ? p.delete(k) : p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "?";
  };
  return (r: SalesReport, missingShots: number) => `<nav class="toolbar">
<a href="pdf${q({})}">Download PDF</a>
<a class="alt" href="${q({ download: "1" })}">Download HTML</a>
<a class="alt" href="${q({ lang: lang === "nl" ? "en" : null })}">${lang === "nl" ? "English" : "Nederlands"}</a>
<a class="alt" href="${q({ teaser: links ? "1" : null })}">${links ? "Without links" : "With links"}</a>
${r.confirmed === 0 ? `<span class="warn">No confirmed findings yet: confirm findings in the review queue first.</span>` : ""}
${missingShots ? `<span class="warn">${missingShots} featured website${missingShots === 1 ? " has" : "s have"} no screenshot. Open the finding and use "Screenshot + read page via urlscan.io", then reload.</span>` : ""}
</nav>`.replace(/href="([^"]*)"/g, (_m, h: string) => `href="${esc(h)}"`);
}

/** Sales report for a prospect brand (HTML). `?lang=en`, `?teaser=1` (no URLs), `?download=1` (HTML file). PDF: ./pdf */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sp, lang, links, download } = reportParams(req);
  const { db } = await requireStaff();
  const out = await loadSalesReport(db, id, { lang, showLinks: links, toolbar: download ? undefined : toolbar(sp, lang, links) });
  if (!out) return new Response("not found", { status: 404 });
  const slug = out.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "brand";
  return new Response(out.html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:",
      "cache-control": "no-store",
      ...(download ? { "content-disposition": `attachment; filename="unfake-${lang === "nl" ? "rapport" : "report"}-${slug}.html"` } : {}),
    },
  });
}
