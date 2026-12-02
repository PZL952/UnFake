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
      shopFacts: { kvk: ["12345678"], vat: [], emailDomains: ["fixture-mail.example"] },
    },
    provenance: [],
  }, { category: "suspected_fake_webshop", score: 80 }),
  row("c", "instagram.com", "https://www.instagram.com/fixture_secret_handle/", { title: "fixture_secret_handle • Instagram", provenance: [] }, { category: "suspected_impersonation", score: 40 }),
  row("d", "alibaba.com", "https://www.alibaba.com/product-detail/fixture-second_1601.html", { provenance: [] }, { score: 60 }),
  row("e", "facebook.com", "https://www.facebook.com/ads/library/?id=fixture1", { ad: { advertiser: "Fixture Secret Advertiser", platforms: ["facebook"], bodies: ["Fixture ad text"], linkTitles: [], linkDomains: ["fixture-ad-shop.example"], lastSeen: "2026-11-21" }, provenance: [] }, { score: 30 }),
];

describe("sales report", () => {
  it("names platforms, not shops", () => {
    expect(platformOf("alibaba.com").name).toBe("Alibaba");
    expect(platformOf("amazon.de").name).toBe("Amazon");
    expect(platformOf("bol.com").name).toBe("bol");
    expect(platformOf("instagram.com").kind).toBe("social");
    expect(platformOf("fixture-shop.example")).toEqual({ name: "Losse webshop", kind: "webshop" });
  });

  it("counts all confirmed findings and labels kinds", () => {
    const r = buildSalesReport("Fixture Brand", rows);
    expect(r.total).toBe(5);
    expect(r.platforms[0]).toEqual(["Alibaba", 2]);
    expect(Object.fromEntries(r.kinds)).toMatchObject({ Nepwebshop: 1, Advertentie: 1, "Imitatie van je merk": 1, Namaakaanbod: 2 });
    expect(r.maxPctBelow).toBe(70);
    const shop = r.items.find((i) => i.id === "b");
    expect(shop).toMatchObject({ platform: "Losse webshop", price: { amount: 12, currency: "EUR" }, pctBelow: 70, pctBelowOf: "official" });
  });

  it("spreads the shown cards over platforms before repeating one", () => {
    const r = buildSalesReport("Fixture Brand", rows, 4);
    expect(r.items.map((i) => i.platform)).toEqual(["Losse webshop", "Alibaba", "Instagram", "Facebook / Instagram"]);
  });

  it("never renders URLs, domains, seller names, handles, titles or image sources", () => {
    const r = buildSalesReport("Fixture Brand", rows);
    const html = renderSalesReport(r, new Map([["a", "data:image/jpeg;base64,AAAA"]]), { generatedAt: new Date("2026-12-02T12:00:00Z"), siteUrl: "https://unfake.example" });
    for (const secret of ["fixture-secret-listing", "FixtureSecretSeller", "fixture-brand-outlet", "fixture_secret_handle", "Fixture Secret Advertiser", "alicdn", "fixture-ad-shop", "12345678", "fixture-mail", "70% korting", "Fixture ad text", "alibaba.com"])
      expect(html).not.toContain(secret);
    expect(html).toContain("Alibaba");
    expect(html).toContain("data:image/jpeg;base64,AAAA");
    expect(html).toContain("We vonden 5 plekken");
    expect(html).toContain("−70%");
  });

  it("re-encodes images to a small JPEG and rejects non-images", async () => {
    const png = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "#ff0000" } }).png().withMetadata().toBuffer();
    const uri = await toDataUri(png);
    expect(uri).toMatch(/^data:image\/jpeg;base64,/);
    const meta = await sharp(Buffer.from((uri as string).split(",")[1] as string, "base64")).metadata();
    expect(meta.width).toBe(640);
    expect(meta.exif).toBeUndefined();
    expect(await toDataUri(Buffer.from("<svg onload=alert(1)>"))).toBeUndefined();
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

describe("sales report with links", () => {
  it("shows URLs (platforms as links, other sites as text) and the number still under review", () => {
    const r = buildSalesReport("Fixture Brand", rows, 12, 37);
    const html = renderSalesReport(r, new Map(), { generatedAt: new Date("2026-12-02T12:00:00Z"), showLinks: true });
    expect(html).toContain('<a href="https://www.alibaba.com/product-detail/fixture-secret-listing_1600.html">');
    expect(html).toContain("fixture-brand-outlet.example/sale");
    expect(html).not.toContain('href="https://fixture-brand-outlet.example');
    expect(html).toContain("nog 37 mogelijke dreigingen staan klaar voor onderzoek");
    expect(html).toContain("+37");
    expect(html).not.toContain("FixtureSecretSeller");
  });
});
