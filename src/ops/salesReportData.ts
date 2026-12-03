import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mapLimit } from "../discovery/net";
import type { Database } from "../lib/database.types";
import { COMPANY } from "../lib/site";
import { REVIEW_SCORE } from "./dashboard";
import { fetchReportImage, toDataUri } from "./reportImage";
import { buildSalesReport, type Lang, type ReportImages, renderSalesReport, type SalesFindingRow, type SalesReport, sourcesOf } from "./salesReport";

let fontCss: Promise<string> | undefined;
/** Inter (latin 400–800) inlined as data URIs, so screen, download and PDF (server Chromium) use the same font. */
export function reportFonts(): Promise<string> {
  fontCss ??= Promise.all(
    [400, 600, 700, 800].map(async (w) => {
      const file = join(process.cwd(), "node_modules/@fontsource/inter/files", `inter-latin-${w}-normal.woff2`);
      const b64 = (await readFile(file)).toString("base64");
      return `@font-face{font-family:Inter;font-style:normal;font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${b64}) format("woff2")}`;
    }),
  )
    .then((x) => x.join(""))
    .catch(() => "");
  return fontCss;
}

export interface SalesReportRequest {
  lang: Lang;
  showLinks: boolean;
  toolbar?: (r: SalesReport, missingShots: number) => string;
}

/**
 * Loads one brand's findings (RLS-scoped staff client) and renders the sales report HTML.
 * Confirmed = review_status confirmed_threat; watch and unreviewed (score >= REVIEW_SCORE) are only counted.
 */
export async function loadSalesReport(db: SupabaseClient<Database>, brandId: string, req: SalesReportRequest) {
  const { data: brand } = await db.from("brands").select("id, name, official_domains, countries").eq("id", brandId).maybeSingle();
  if (!brand) return undefined;
  const [{ data: rows }, { count: watch }, { count: pending }, { data: prov }, { data: lastScan }] = await Promise.all([
    db
      .from("findings")
      .select("id, url, normalized_url, registrable_domain, first_seen, last_seen, category, score, facts, assessment, review_note, reviewed_at")
      .eq("brand_id", brandId)
      .eq("review_status", "confirmed_threat")
      .order("score", { ascending: false })
      .limit(1000),
    db.from("findings").select("id", { count: "exact", head: true }).eq("brand_id", brandId).eq("review_status", "watch"),
    db.from("findings").select("id", { count: "exact", head: true }).eq("brand_id", brandId).eq("review_status", "new").gte("score", REVIEW_SCORE),
    db.from("findings").select("facts->provenance").eq("brand_id", brandId).limit(5000),
    db.from("scans").select("finished_at").eq("brand_id", brandId).eq("status", "done").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const confirmed = (rows ?? []) as SalesFindingRow[];
  const ids = confirmed.map((r) => r.id);
  const { data: shots } = ids.length
    ? await db.from("evidence").select("finding_id, storage_path, captured_at, created_at").eq("kind", "screenshot").in("finding_id", ids).order("created_at", { ascending: false })
    : { data: [] };
  const latestShot = new Map<string, { path: string; at: string }>();
  for (const s of shots ?? []) if (s.finding_id && !latestShot.has(s.finding_id)) latestShot.set(s.finding_id, { path: s.storage_path, at: s.captured_at ?? s.created_at });

  const report = buildSalesReport({
    brand: brand.name,
    lang: req.lang,
    confirmed,
    watch: watch ?? 0,
    pending: pending ?? 0,
    withScreenshot: new Set(latestShot.keys()),
    scope: {
      officialDomains: brand.official_domains,
      countries: brand.countries,
      sources: sourcesOf((prov ?? []).map((p) => ({ facts: { provenance: (p as { provenance: unknown }).provenance ?? [] } as never }))),
      lastScanAt: lastScan?.finished_at ?? undefined,
    },
  });

  const images: ReportImages = { screenshots: new Map(), photos: new Map(), officialPhotos: new Map() };
  await mapLimit(report.featured, 4, async (x) => {
    const shot = latestShot.get(x.id);
    if (shot) {
      const { data: blob } = await db.storage.from("evidence").download(shot.path);
      const uri = blob ? await toDataUri(new Uint8Array(await blob.arrayBuffer()), { width: 1200, maxHeightRatio: 0.75 }) : undefined;
      if (uri) images.screenshots.set(x.id, { uri, capturedAt: shot.at });
    }
    if (!images.screenshots.has(x.id) && x.platformKind !== "webshop") {
      const uri = await fetchReportImage(x.imageUrls);
      if (uri) images.photos.set(x.id, uri);
    }
    if (x.officialPhotoUrl) {
      const uri = await fetchReportImage([x.officialPhotoUrl]);
      if (uri) images.officialPhotos.set(x.id, uri);
    }
  });
  const missingShots = report.featured.filter((x) => x.platformKind === "webshop" && !images.screenshots.has(x.id)).length;
  const html = renderSalesReport(report, images, {
    generatedAt: new Date(),
    fontCss: await reportFonts(),
    showLinks: req.showLinks,
    toolbar: req.toolbar?.(report, missingShots),
    contact: { name: COMPANY.contactName, email: COMPANY.email, phone: COMPANY.phone, bookingUrl: COMPANY.bookingUrl, website: COMPANY.website, legalName: COMPANY.legalName, kvk: COMPANY.kvk },
  });
  return { html, report, brandName: brand.name };
}
