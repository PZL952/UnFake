import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toDataUri } from "../src/ops/reportImage";
import { buildSalesReport, parseExternalSources, platformOf, renderSalesReport, reportLevel, type SalesFindingRow, searchedCountries } from "../src/ops/salesReport";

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
    // Only b (suspected fake shop) is more than an observation: the other four have no observed reasons.
    expect(html).toContain("We vonden een plek waar Fixture Brand wordt misbruikt.");
    expect(r.levels).toEqual({ infringement: 0, fraud: 1, observation: 4 });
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

describe("evidence levels, takedown advice and report fields", () => {
  const photoOnly = row("p", "aliexpress.com", "https://www.aliexpress.com/item/1.html", {
    imageUrl: "https://fixture-cdn.example/p.jpg",
    provenance: [{ source: "dataforseo_search_by_image", query: "https://fixture-brand.example/official.jpg", at: "" }],
  }, { assessment: { signals: ["found via Google image search; its images could not be checked (similar picture only until verified; no points)"] } as never });

  it("never presents a search-engine image match alone as confirmed infringement", () => {
    for (const report_conclusion of [null, "infringement"]) {
      const r = buildSalesReport({ brand: "Fixture Brand", confirmed: [{ ...photoOnly, report_conclusion }] });
      expect(r.featured[0]).toMatchObject({ level: "observation", photoVerified: false, officialPhotoUrl: "https://fixture-brand.example/official.jpg", detectedPhotoUrl: "https://fixture-cdn.example/p.jpg" });
      expect(r.featured[0]?.reasons.map((x) => x.key)).toEqual(["officialPhoto"]);
    }
    // Our own comparison, an analyst note or another observed reason can support the analyst's conclusion.
    expect(reportLevel({ conclusion: "infringement", kind: "listing", reasons: [{ key: "officialPhoto" }], photoVerified: true, hasNote: false, sources: 0 })).toBe("infringement");
    expect(reportLevel({ conclusion: "infringement", kind: "listing", reasons: [], photoVerified: false, hasNote: false, sources: 1 })).toBe("infringement");
    expect(reportLevel({ kind: "listing", reasons: [{ key: "listingTitle" }], photoVerified: false, hasNote: false, sources: 0 })).toBe("infringement");
    expect(reportLevel({ kind: "webshop", reasons: [{ key: "domainTypo" }], photoVerified: false, hasNote: false, sources: 0 })).toBe("fraud");
    expect(reportLevel({ conclusion: "observation", kind: "webshop", reasons: [{ key: "domainTypo" }], photoVerified: false, hasNote: true, sources: 0 })).toBe("observation");
    const html = renderSalesReport(buildSalesReport({ brand: "Fixture Brand", confirmed: [photoOnly] }), img(), opts);
    expect(html).toContain("Bevestigde waarneming");
    expect(html).not.toContain('class="badge infringement"');
    expect(html).toContain("Nog geen verwijderverzoek");
  });

  it("recommends a takedown only with enough evidence and the brand's authorisation", () => {
    const listing = row("l", "bol.com", "https://www.bol.com/nl/nl/p/fixture/1/", { provenance: [] }, { assessment: { signals: ["brand name in listing title"] } as never });
    const without = renderSalesReport(buildSalesReport({ brand: "Fixture Brand", confirmed: [listing] }), img(), opts);
    expect(without).toContain("Bevestigde inbreuk");
    expect(without).toContain("Na jouw machtiging en akkoord: notice-and-takedown bij bol");
    expect(without).not.toContain("Aanbevolen actie");
    const withAuth = renderSalesReport(buildSalesReport({ brand: "Fixture Brand", confirmed: [listing], authorised: true }), img(), opts);
    expect(withAuth).toContain("Aanbevolen actie");
    expect(withAuth).toContain("Notice-and-takedown bij bol");
    const obs = renderSalesReport(buildSalesReport({ brand: "Fixture Brand", confirmed: [photoOnly], authorised: true }), img(), opts);
    expect(obs).not.toContain("Aanbevolen actie");
    expect(obs).not.toContain("IP-portaal");
  });

  it("shows report notes and external sources, never internal decision notes", () => {
    const base = rows[1] as SalesFindingRow;
    const internal = buildSalesReport({ brand: "Fixture Brand", confirmed: [{ ...base, review_note: "Reclassified: fixture internal reason" }] });
    expect(internal.featured[0]?.analystNote).toBeUndefined();
    const r = buildSalesReport({
      brand: "Fixture Brand",
      confirmed: [{ ...base, review_note: "Reclassified: x", report_note: "Fixture note for the brand", report_sources: [{ label: "Fixture consumer warning", url: "https://fixture-watch.example/w/1" }, { label: "", url: "javascript:alert(1)" }, { label: "Fixture customer complaint" }] as never }],
    });
    expect(r.featured[0]).toMatchObject({ analystNote: "Fixture note for the brand", externalSources: [{ label: "Fixture consumer warning", url: "https://fixture-watch.example/w/1" }, { label: "Fixture customer complaint" }] });
    const teaser = renderSalesReport(r, img(), opts);
    expect(teaser).toContain("Fixture consumer warning");
    expect(teaser).toContain("Externe bronnen");
    expect(teaser).not.toContain("fixture-watch.example");
    expect(renderSalesReport(r, img(), { ...opts, showLinks: true })).toContain("fixture-watch.example/w/1");
    expect(parseExternalSources("Fixture warning | https://fixture-watch.example/a\nhttps://fixture-watch.example/b\nFixture complaint")).toEqual({
      sources: [{ label: "Fixture warning", url: "https://fixture-watch.example/a" }, { label: "fixture-watch.example/b", url: "https://fixture-watch.example/b" }, { label: "Fixture complaint" }],
    });
    expect(parseExternalSources("a\nb\nc\nd\ne\nf")).toEqual({ error: "at most 5 external sources" });
  });

  it("puts the official photo next to the screenshot and the detected photo", () => {
    const r = buildSalesReport({ brand: "Fixture Brand", confirmed: [photoOnly] });
    const shot = "data:image/jpeg;base64,U0hPVA==";
    const html = renderSalesReport(r, { screenshots: new Map([["p", { uri: shot }]]), photos: new Map([["p", "data:image/jpeg;base64,Rk9VTkQ="]]), officialPhotos: new Map([["p", "data:image/jpeg;base64,T0ZG"]]) }, opts);
    expect(html).toMatch(/<div class="compare"><div class="side"><figure><img src="data:image\/jpeg;base64,T0ZG"[\s\S]*Foto in het aanbod[\s\S]*nog niet door ons vergeleken[\s\S]*U0hPVA==/);
  });

  it("hides how findings were discovered and shows the searched countries", () => {
    expect(searchedCountries(["NL", "BE", "ES"])).toEqual(["NL", "BE"]);
    expect(searchedCountries([])).toEqual(["NL"]);
    for (const lang of ["nl", "en"] as const) {
      const html = renderSalesReport(buildSalesReport({ brand: "Fixture Brand", lang, confirmed: [...rows, photoOnly], scope: { countries: searchedCountries(["NL", "BE"]) } }), img(), opts);
      for (const method of ["Google", "zoekmachines", "search engines", "image search", "afbeeldingen", "domeinregistraties", "domain registrations", "search search"]) expect(html).not.toContain(method);
      expect(html).toContain(lang === "nl" ? "Nederland en België" : "Netherlands and Belgium");
    }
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

