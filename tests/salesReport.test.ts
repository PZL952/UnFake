import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toDataUri } from "../src/ops/reportImage";
import { buildSalesReport, platformOf, renderSalesReport, type SalesFindingRow } from "../src/ops/salesReport";

const row = (id: string, domain: string, url: string, facts: Record<string, unknown>, extra: Partial<SalesFindingRow> = {}): SalesFindingRow => ({
  id,
  url,
  registrable_domain: domain,
  first_seen: "2026-11-20T10:00:00Z",
  category: "suspected_counterfeit_listing",
  score: 50,
  facts: facts as SalesFindingRow["facts"],
  ...extra,
});

const rows: SalesFindingRow[] = [
  row("a", "alibaba.com", "https://www.alibaba.com/product-detail/fixture-secret-listing_1600.html", {
    title: "Fixture Brand baby blanket wholesale by FixtureSecretSeller Co",
    seller: "FixtureSecretSeller Co",
    price: 4.5,
    currency: "USD",
    imageUrl: "https://s.alicdn.example/fixture-photo.jpg",
    provenance: [{ source: "dataforseo_google_organic", query: 'site:alibaba.com "Fixture Brand"', at: "2026-11-20T10:00:00Z" }],
  }, { score: 70 }),
  row("b", "fixture-brand-outlet.example", "https://fixture-brand-outlet.example/sale", {
    title: "Fixture Brand Outlet | 70% korting",
    page: {
      finalUrl: "https://fixture-brand-outlet.example/sale",
      products: [{ name: "Fixture Brand knuffel konijn", price: 12, currency: "EUR", mentionsBrand: true, via: "json-ld", image: "https://fixture-brand-outlet.example/img/k.jpg", official: { name: "Knuffel konijn", price: 40, pctBelow: 70 } }],
      shopFacts: { kvk: [], vat: [], emailDomains: ["fixture-mail.example"], freeMailContact: true, payments: ["iDEAL"], returnPolicy: false, sources: [] },
    },
    domain: { resolves: true, a: [], mx: false, registeredAt: "2026-11-01T00:00:00Z", registrar: "Fixture Registrar", ipCountry: "US"
    },
    provenance: [],
  }, { category: "suspected_fake_webshop", score: 80, assessment: { signals: ["domain contains brand name", "registered 31 days ago", "found via search: x", "discount language: sale, korting"] } as never, review_note: "Fixture analyst note" }),
  row("b2", "fixture-brand-outlet.example", "https://fixture-brand-outlet.example/other", { provenance: [] }, { category: "suspected_fake_webshop", score: 75 }),
  row("c", "instagram.com", "https://www.instagram.com/fixture_secret_handle/", { title: "fixture_secret_handle • Instagram", provenance: [] }, { category: "suspected_impersonation", score: 40 }),
  row("d", "alibaba.com", "https://www.alibaba.com/product-detail/fixture-second_1601.html", { provenance: [] }, { score: 60 }),
  row("e", "facebook.com", "https://www.facebook.com/ads/library/?id=fixture1", { ad: { advertiser: "Fixture Secret Advertiser", platforms: ["facebook"], bodies: ["Fixture ad text"], linkTitles: [], linkDomains: ["fixture-ad-shop.example"], lastSeen: "2026-11-21" }, provenance: [] }, { score: 30 }),
];

const img = () => ({ screenshots: new Map(), photos: new Map(), officialPhotos: new Map() });
const opts = { generatedAt: new Date("2026-12-02T12:00:00Z") };

describe("sales report", () => {
  it("names platforms; other domains are stand-alone websites", () => {
    expect(platformOf("alibaba.com").name).toBe("Alibaba");
    expect(platformOf("amazon.de").name).toBe("Amazon");
    expect(platformOf("bol.com").name).toBe("bol");
    expect(platformOf("instagram.com").kind).toBe("social");
    expect(platformOf("fixture-shop.example")).toEqual({ name: "", kind: "webshop" });
  });

  it("dedupes per site, counts statuses separately and picks strongest findings", () => {
    const r = buildSalesReport({ brand: "Fixture Brand", confirmed: rows, watch: 3, pending: 37, withScreenshot: new Set(["c"]) });
    expect(r.confirmed).toBe(5); // b and b2 are one site
    expect([r.watch, r.pending]).toEqual([3, 37]);
    expect(r.featured).toHaveLength(4);
    expect(r.featured[0]?.id).toBe("c"); // has a screenshot
    const shop = r.featured.find((x) => x.id === "b");
    expect(shop).toMatchObject({ kind: "webshop", price: { amount: 12, currency: "EUR" }, officialPrice: { amount: 40 }, analystNote: "Fixture analyst note" });
    expect(shop?.reasons.map((x) => x.key)).toEqual(["domainContainsBrand", "registeredRecently", "discountLanguage", "noCompanyIds", "freeMail", "noReturns"]);
    expect(r.featured.length + r.others.length).toBe(5);
  });

  it("teaser hides URLs and never renders sellers, handles, titles or image sources", () => {
    const r = buildSalesReport({ brand: "Fixture Brand", confirmed: rows, pending: 37 });
    const html = renderSalesReport(r, img(), opts);
    for (const secret of ["fixture-secret-listing", "FixtureSecretSeller", "fixture-brand-outlet", "fixture_secret_handle", "Fixture Secret Advertiser", "alicdn", "Fixture ad text", "70% korting"])
      expect(html).not.toContain(secret);
    expect(html).toContain("We vonden 5 plekken");
    expect(html).toContain("37 mogelijke dreigingen wachten nog op onderzoek");
    expect(html).not.toMatch(/−\d+%/);
  });

  it("with links: platform URLs are links, other sites plain text; English text; contact only when set", () => {
    const r = buildSalesReport({ brand: "Fixture Brand", lang: "en", confirmed: rows });
    const html = renderSalesReport(r, img(), { ...opts, showLinks: true, contact: { email: "hello@unfake.example", bookingUrl: "https://cal.example/unfake" } });
    expect(html).toContain('<a class="url" href="https://www.alibaba.com/product-detail/fixture-secret-listing_1600.html">');
    expect(html).toContain("fixture-brand-outlet.example/sale");
    expect(html).not.toContain('href="https://fixture-brand-outlet.example');
    expect(html).toContain("You built the brand. Let's protect it.".replace("'", "&#39;"));
    expect(html).toContain('href="https://cal.example/unfake"');
    expect(html).not.toContain("tel:");
    expect(renderSalesReport(r, img(), opts)).not.toContain('class="btn"');
  });

  it("re-encodes images to a small JPEG and rejects non-images", async () => {
    const png = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "#ff0000" } }).png().withMetadata().toBuffer();
    const uri = await toDataUri(png);
    expect(uri).toMatch(/^data:image\/jpeg;base64,/);
    const meta = await sharp(Buffer.from((uri as string).split(",")[1] as string, "base64")).metadata();
    expect(meta.width).toBe(640);
    expect(meta.exif).toBeUndefined();
    expect(await toDataUri(Buffer.from("<svg onload=alert(1)>"))).toBeUndefined();
    const tall = await sharp({ create: { width: 1600, height: 6000, channels: 3, background: "#fff" } }).png().toBuffer();
    const shot = await sharp(Buffer.from((await toDataUri(tall, { width: 1200, maxHeightRatio: 0.75 }))?.split(",")[1] as string, "base64")).metadata();
    expect([shot.width, shot.height]).toEqual([1200, 900]);
  });
});

describe("platform links", async () => {
  const { isPlatformUrl } = await import("../src/lib/platformLink");
  it("makes only big-platform URLs clickable", () => {
    expect(isPlatformUrl("https://www.bol.com/nl/nl/p/fixture/123/")).toBe(true);
    expect(isPlatformUrl("https://www.instagram.com/fixture_handle/")).toBe(true);
    expect(isPlatformUrl("https://fixture-fake-shop.example/")).toBe(false);
    expect(isPlatformUrl("https://bol.com.fixture-fake.example/")).toBe(false);
    expect(isPlatformUrl("javascript:alert(1)")).toBe(false);
  });
});

