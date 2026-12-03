import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { htmlToPdf } from "../src/ops/pdf";
import { toDataUri } from "../src/ops/reportImage";
import { buildSalesReport, pdfHeaderFooter, renderSalesReport, type SalesFindingRow } from "../src/ops/salesReport";
import { reportFonts } from "../src/ops/salesReportData";

/**
 * Layout check for the sales report with clearly fictional fixture data (fixture-* domains, synthetic
 * "screenshots"): writes HTML and the server-side A4 PDF. Usage: `pnpm report:preview [nl|en] [outDir]`.
 * Locally set PDF_CHROMIUM_PATH to a Chrome/Chromium binary, or the bundled @sparticuz/chromium is used.
 */
const lang = (process.argv[2] ?? "nl") as "nl" | "en";
const outDir = process.argv[3] ?? tmpdir();
const shop = (id: string, d: string, score: number, extra: Record<string, unknown>, more: Partial<SalesFindingRow> = {}): SalesFindingRow => ({
  id, url: `https://${d}/`, normalized_url: `https://${d}/`, registrable_domain: d, first_seen: "2026-12-02T15:10:00Z", last_seen: "2026-12-03T09:00:00Z",
  category: "suspected_fake_webshop", score, reviewed_at: "2026-12-02T17:00:00Z",
  facts: { provenance: [{ source: "dataforseo_google_organic", query: '"Fixture Earplugs" sale', at: "" }], ...extra } as never, ...more,
});
const sf = (o: object) => ({ kvk: [], vat: [], emailDomains: [], freeMailContact: false, payments: [], returnPolicy: false, sources: [], ...o });
const rows: SalesFindingRow[] = [
  shop("a", "fixture-earplugs-outlet.example", 85, {
    domain: { resolves: true, a: [], mx: true, registeredAt: "2026-10-28T00:00:00Z", registrar: "Fixture Registrar Ltd", ipCountry: "US", ipNetwork: "FIXTURE-CDN" },
    page: { products: [{ name: "Fixture Earplugs Quiet 2", price: 23.89, oldPrice: 34.13, discountPct: 30, currency: "EUR", mentionsBrand: true, via: "json-ld", official: { name: "Quiet 2", price: 34.95, pctBelow: 32 } }], shopFacts: sf({ payments: ["iDEAL", "Credit card"], freeMailContact: true }) },
  }, { assessment: { signals: ["domain contains brand name", "registered 36 days ago", "brand mentioned 48x on page", "brand name in page title", "12 links/assets point to official domain (possible copied content or hotlinking)", "discount language: sale, -30%, op=op"] } as never, review_note: "Kopie van de officiële shop: zelfde productfoto's en teksten, geen bedrijfsgegevens, betaling naar een onbekende ontvanger." }),
  shop("b", "fixture-earplugs-nl.example", 80, {
    domain: { resolves: true, a: [], mx: false, registeredAt: "2026-11-19T00:00:00Z", registrar: "Fixture Domains Inc", ipCountry: "NL" },
    page: { products: [{ name: "Fixture Earplugs Engage", price: 27.95, currency: "EUR", mentionsBrand: true, via: "card" }], shopFacts: sf({ payments: ["iDEAL"], returnPolicy: true }) },
  }, { assessment: { signals: ["domain is a typo-variant of brand name", "registered 14 days ago", "brand mentioned 20x on page", "discount language: uitverkoop"] } as never }),
  shop("c", "fixture-eraplugs.example", 70, { domain: { resolves: true, a: [], mx: false, registeredAt: "2026-09-02T00:00:00Z", registrar: "Fixture Registrar Ltd" } },
    { assessment: { signals: ["domain is a typo-variant of brand name", "registered 92 days ago"] } as never }),
  shop("d", "fixture-earplugs-shop.example", 65, {}, { assessment: { signals: ["domain contains brand name"] } as never }),
  { ...shop("e", "bol.com", 60, { price: 12.5, currency: "EUR" }), url: "https://www.bol.com/nl/nl/p/fixture-earplugs-quiet-2-oordopjes-met-heel-lange-producttitel-die-moet-afbreken/9300000000000/", normalized_url: "https://www.bol.com/nl/nl/p/fixture/9300000000000/", category: "suspected_counterfeit_listing" },
];
const fakeShot = async (title: string, color: string) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1800"><rect width="1440" height="1800" fill="#fff"/><rect width="1440" height="90" fill="${color}"/><text x="40" y="58" font-size="34" font-family="sans-serif" fill="#fff">${title}</text><rect x="40" y="140" width="1360" height="520" fill="#eef1f3"/><text x="80" y="420" font-size="64" font-family="sans-serif" fill="#889">FIXTURE SCREENSHOT</text>${[0, 1, 2, 3].map((i) => `<rect x="${40 + i * 345}" y="720" width="320" height="320" fill="#dfe4e8"/><text x="${60 + i * 345}" y="1090" font-size="26" font-family="sans-serif" fill="#333">Product ${i + 1}  € 23,89</text>`).join("")}</svg>`;
  return (await toDataUri(await sharp(Buffer.from(svg)).png().toBuffer(), { width: 1200, maxHeightRatio: 0.75 })) as string;
};
const report = buildSalesReport({ brand: "Fixture Earplugs", lang, confirmed: rows, watch: 2, pending: 40, withScreenshot: new Set(["a", "b"]),
  scope: { officialDomains: ["fixture-earplugs.example"], countries: ["NL", "BE"], sources: ["search", "shopping", "amazon", "marketplaces", "social", "image", "domains"], lastScanAt: "2026-12-02T15:10:00Z" } });
const images = { screenshots: new Map([["a", { uri: await fakeShot("fixture-earplugs-outlet.example", "#1d3557"), capturedAt: "2026-12-02T16:20:00Z" }], ["b", { uri: await fakeShot("fixture-earplugs-nl.example", "#6a1b9a"), capturedAt: "2026-12-02T16:24:00Z" }]]), photos: new Map(), officialPhotos: new Map() };
const html = renderSalesReport(report, images, { fontCss: await reportFonts(), generatedAt: new Date("2026-12-03T14:00:00Z"), showLinks: true, contact: { name: "Fixture Contact", email: "hallo@unfake.example", phone: "+31 6 00000000", bookingUrl: "https://cal.example/unfake/15min", website: "https://unfake.example", legalName: "Fixture B.V.", kvk: "00000000" } });
writeFileSync(join(outDir, `sales-report-${lang}.html`), html);
writeFileSync(join(outDir, `sales-report-${lang}.pdf`), await htmlToPdf(html, pdfHeaderFooter(report.brand, lang)));
console.log(`wrote ${join(outDir, `sales-report-${lang}.{html,pdf}`)}`);
