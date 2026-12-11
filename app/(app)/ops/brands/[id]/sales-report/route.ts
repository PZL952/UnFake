import { requireStaff } from "@/lib/auth";
import { type Lang, reportParams, type SalesReport } from "@/ops/salesReport";
import { loadSalesReport, type RecheckSummary } from "@/ops/salesReportData";
import { SITE_STATUS_LABEL } from "@/ops/siteStatus";

// Screenshots and product photos are loaded and re-encoded per request; websites not checked in 24 hours are
// rechecked first (up to ~90 s).
export const maxDuration = 300;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/** Staff-only toolbar: PDF/HTML downloads, language and links switches, and what to fix before sending. */
function toolbar(params: URLSearchParams, lang: Lang, links: boolean, historical: boolean) {
  const q = (over: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    p.delete("download");
    for (const [k, v] of Object.entries(over)) v === null ? p.delete(k) : p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : "?";
  };
  return (r: SalesReport, missingShots: number, rc?: RecheckSummary) => `<nav class="toolbar">
<a href="pdf${q({})}">Download PDF</a>
<a class="alt" href="${q({ download: "1" })}">Download HTML</a>
<a class="alt" href="${q({ lang: lang === "nl" ? "en" : null })}">${lang === "nl" ? "English" : "Nederlands"}</a>
<a class="alt" href="${q({ teaser: links ? "1" : null })}">${links ? "Without links" : "With links"}</a>
<a class="alt" href="${q({ historical: historical ? null : "1" })}">${historical ? "Without historical findings" : `Include historical findings (${r.historicalCount})`}</a>
<a class="alt" href="${q({ recheck: "1" })}">Recheck websites now</a>
${rc?.missingColumns ? `<span class="warn">Website availability is not active yet: run migration 20261211160000_site_availability.sql in the Supabase SQL Editor. Until then every website is treated as active.</span>` : ""}
${rc && !rc.missingColumns && (rc.checked || rc.failed) ? `<span class="warn">Websites rechecked just now: ${rc.checked}${rc.failed ? `; ${rc.failed} could not be checked in time (reload to try again)` : ""}.</span>` : ""}
${r.historicalCount ? `<span class="warn">${r.historicalCount} confirmed website${r.historicalCount === 1 ? " is" : "s are"} offline, parked, suspended or redirected elsewhere and ${historical ? "listed separately as historical" : "left out of the active findings"}. Not a takedown result.</span>` : ""}
${r.unverified.length ? `<span class="warn"><b>Availability not verified</b> for ${r.unverified.length} website${r.unverified.length === 1 ? "" : "s"} in this report: ${r.unverified.map((x) => `${esc(x.domain)} (${x.site ? `${SITE_STATUS_LABEL[x.site.status]}${x.site.warning && x.site.status !== "blocked" ? ", last check inconclusive" : ""}` : "never checked"})`).join(", ")}. Open them in a normal browser before sending.</span>` : ""}
${r.confirmed === 0 ? `<span class="warn">No confirmed findings yet: confirm findings in the review queue first.</span>` : ""}
${missingShots ? `<span class="warn">${missingShots} featured website${missingShots === 1 ? " has" : "s have"} no screenshot. Open the finding and use "Screenshot + read page via urlscan.io", then reload.</span>` : ""}
</nav>`.replace(/href="([^"]*)"/g, (_m, h: string) => `href="${esc(h)}"`);
}

/** Sales report for a prospect brand (HTML). `?lang=en`, `?teaser=1` (no URLs), `?download=1` (HTML file). PDF: ./pdf */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sp, lang, links, download, historical, recheckNow } = reportParams(req);
  const { db } = await requireStaff();
  const out = await loadSalesReport(db, id, {
    lang,
    showLinks: links,
    includeHistorical: historical,
    recheck: { maxAgeMinutes: recheckNow ? 0 : 24 * 60 },
    toolbar: download ? undefined : toolbar(new URLSearchParams([...sp].filter(([k]) => k !== "recheck")), lang, links, historical),
  });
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
