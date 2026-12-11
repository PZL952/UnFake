import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mapLimit } from "../discovery/net";
import type { Database } from "../lib/database.types";
import { COMPANY } from "../lib/site";
import { authorizationValid } from "./caseFlow";
import { REVIEW_SCORE } from "./dashboard";
import { fetchReportImage, toDataUri } from "./reportImage";
import { buildSalesReport, type Lang, type ReportImages, renderSalesReport, type SalesFindingRow, type SalesReport, searchedCountries } from "./salesReport";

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
 * Takedowns are only recommended when the brand has a valid authorisation on file.
 */
export async function loadSalesReport(db: SupabaseClient<Database>, brandId: string, req: SalesReportRequest) {
  const { data: brand } = await db.from("brands").select("id, name, official_domains, countries").eq("id", brandId).maybeSingle();
  if (!brand) return undefined;
  const base = "id, url, normalized_url, registrable_domain, first_seen, last_seen, category, score, facts, assessment, review_note, reviewed_at";
  const confirmedRows = (cols: string) =>
    db.from("findings").select(cols).eq("brand_id", brandId).eq("review_status", "confirmed_threat").order("score", { ascending: false }).limit(1000);
  const [first, { count: watch }, { count: pending }, { data: auths }, { data: lastScan }] = await Promise.all([
    confirmedRows(`${base}, report_note, report_sources, report_conclusion`),
    db.from("findings").select("id", { count: "exact", head: true }).eq("brand_id", brandId).eq("review_status", "watch"),
    db.from("findings").select("id", { count: "exact", head: true }).eq("brand_id", brandId).eq("review_status", "new").gte("score", REVIEW_SCORE),
    db.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", brandId),
    db.from("scans").select("finished_at").eq("brand_id", brandId).eq("status", "done").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  // Before migration 20261211120000_report_fields the report columns do not exist: report without them.
  const rows = first.error ? (await confirmedRows(base)).data : first.data;
  const confirmed = (rows ?? []) as unknown as SalesFindingRow[];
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
    authorised: (auths ?? []).some((a) => authorizationValid(a)),
    scope: {
      officialDomains: brand.official_domains,
      countries: searchedCountries(brand.countries),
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
    if (x.officialPhotoUrl) {
      const uri = await fetchReportImage([x.officialPhotoUrl]);
      if (uri) images.officialPhotos.set(x.id, uri);
    }
    // The detected photo: shown next to the official one (also beside a screenshot), or for listings without a
    // screenshot as the main picture.
    const detected = [
      ...(x.detectedPhotoUrl && images.officialPhotos.has(x.id) ? [x.detectedPhotoUrl] : []),
      ...(!images.screenshots.has(x.id) && x.platformKind !== "webshop" ? x.imageUrls : []),
    ];
    if (detected.length) {
      const uri = await fetchReportImage([...new Set(detected)]);
      if (uri) images.photos.set(x.id, uri);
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
