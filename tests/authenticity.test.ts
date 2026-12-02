import { beforeEach, describe, expect, it, vi } from "vitest";

// No network: DNS, TLS and page fetches are faked per test.
const dns = vi.hoisted(() => ({ records: {} as Record<string, string[]> }));
vi.mock("../src/discovery/sources/dns", () => ({
  resolve: async (name: string, type: string) => dns.records[`${type}:${name}`] ?? [],
  isDelegated: async () => true,
}));
vi.mock("../src/discovery/sources/tls", async (orig) => ({ ...(await orig<object>()), peerCertificate: async () => undefined }));
const pages = vi.hoisted(() => ({ html: {} as Record<string, string> }));
vi.mock("../src/discovery/safeFetch", async (orig) => ({
  ...(await orig<object>()),
  safeFetch: async (url: string) => {
    const body = pages.html[url];
    if (body === undefined) throw new Error("not found");
    return { ok: true, status: 200, finalUrl: url, chain: [url], contentType: "text/html", body, bytes: body.length, truncated: false, cookieDomains: [] };
  },
}));

import { authenticityEvidence, collectSiteFacts, type FetchText, type IdentifierMatch } from "../src/discovery/authenticity";
import { authenticityScore } from "../src/discovery/authenticityScore";
import { runAuthenticity } from "../src/discovery/authenticityStep";
import { Budget } from "../src/discovery/budget";
import { inspectHtml } from "../src/discovery/inspect";
import { assessDomainCandidate } from "../src/discovery/score";
import { visibleText } from "../src/discovery/shopFacts";
import {
  type AuthenticityFacts,
  addressCountries,
  extractIdentifiers,
  legalEntities,
  legalLinks,
  mentionedDomains,
  normalizeLegal,
  sketch,
  sketchSimilarity,
} from "../src/discovery/siteIds";
import { certFacts } from "../src/discovery/sources/tls";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";

// Fictional brand and sites (fixture-*).
const brand = BrandProfileSchema.parse({
  id: "fixture-brand",
  name: "Fixture Toys",
  domainTokens: ["fixturetoys"],
  officialDomains: ["fixturetoys.com"],
  categoryTerms: ["speelgoed"],
});
const budget = () => new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 1000 });

const HEAD = (gtm: string, pixel: string) => `<html lang="nl"><head><title>Fixture Toys Outlet</title>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF"></script>
<script>gtag('config', 'G-AB12CD34EF', { 'cookie_domain': 'fixturetoys.com' }); ga('create', 'UA-1234567-2');</script>
<script>(function(w,d,s,l,i){})(window,document,'script','dataLayer','${gtm}');</script>
<script>!function(f,b,e,v,n,t,s){}; fbq('init', '${pixel}'); fbq('track', 'PageView');</script>
<noscript><img height="1" width="1" src="https://www.facebook.com/tr?id=${pixel}&ev=PageView&noscript=1"/></noscript>
<script>ttq.load('CFIXTURE1234567890AB');</script>
<script id="Cookiebot" src="https://consent.cookiebot.com/uc.js" data-cbid="0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b"></script>
<meta name="google-site-verification" content="fixtureVerificationToken_12345" />
<script>var Shopify = Shopify || {}; Shopify.shop = "fixture-outlet.myshopify.com"; Shopify.theme = {"name":"Dawn","id":123456789012,"role":"main"};</script>
<link rel="stylesheet" href="https://cdn.shopify.com/s/files/1/0123/4567/8901/t/2/assets/base.css">
</head>`;
const BODY = `<body><p>Fixture Toys speelgoed -70% sale. Code G-NOTANID12 in de tekst telt niet.</p><button>In winkelwagen</button>
<a href="/policies/privacy-policy">Privacybeleid</a> <a href="/pages/algemene-voorwaarden">Algemene voorwaarden</a> <a href="/pages/cookies">Cookies</a>
<a href="/pages/retourneren">Retourneren</a> <a href="https://elsewhere.example/terms">Terms elders</a></body></html>`;

const PRIVACY_OFFICIAL = `Privacyverklaring. Fixture Toys B.V., gevestigd aan de Voorbeeldstraat 1, 1234 AB Amsterdam, Nederland, is verantwoordelijk
voor de verwerking van persoonsgegevens zoals weergegeven in deze privacyverklaring. Contactgegevens: https://fixturetoys.com, info@fixturetoys.com.
KvK 12345678. Wij verwerken uw persoonsgegevens doordat u gebruik maakt van onze diensten en/of omdat u deze zelf aan ons verstrekt.
Hieronder vindt u een overzicht van de persoonsgegevens die wij verwerken: voor- en achternaam, adresgegevens, telefoonnummer, e-mailadres,
gegevens over uw activiteiten op onze website, internetbrowser en apparaat type, bankrekeningnummer. Wij bewaren uw persoonsgegevens niet langer
dan strikt nodig is om de doelen te realiseren waarvoor uw gegevens worden verzameld. Wij verkopen uw gegevens niet aan derden en verstrekken deze
uitsluitend indien dit nodig is voor de uitvoering van onze overeenkomst met u of om te voldoen aan een wettelijke verplichting. Onze webshops zijn
fixturetoys.com en fixturetoys-shop.example.`;
// The same text on a suspect, shop name and domain swapped, plus an address in China.
const PRIVACY_COPY = PRIVACY_OFFICIAL.replace("Fixture Toys B.V.", "Fixture Toys B.V.").replace(/fixturetoys\.com/g, "fixturetoys-outlet.shop").replace(
  "Onze webshops zijn",
  "Retouradres: Room 5, Fixture Building, Shenzhen, China. Telefoon +86 755 0000 0000. Zie ook fixture-other.example. Onze webshops zijn",
);

describe("identifier extraction", () => {
  const ids = extractIdentifiers(HEAD("GTM-FIX1234", "123456789012345") + BODY, "https://fixturetoys-outlet.shop/", ["fixturetoys-outlet.shop"]);
  const of = (kind: string) => ids.filter((i) => i.kind === kind).map((i) => i.value);

  it("reads analytics, tag manager, pixels and consent ids from code, not from visible text", () => {
    expect(of("ga4")).toEqual(["G-AB12CD34EF"]);
    expect(of("ua")).toEqual(["UA-1234567-2"]);
    expect(of("gtm")).toEqual(["GTM-FIX1234"]);
    expect(of("meta_pixel")).toEqual(["123456789012345"]);
    expect(of("tiktok_pixel")).toEqual(["CFIXTURE1234567890AB"]);
    expect(of("cookiebot_id")).toEqual(["0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b"]);
    expect(of("google_site_verification")).toEqual(["fixtureVerificationToken_12345"]);
  });

  it("reads Shopify store, file store and theme install, the platform and cookie domains", () => {
    expect(of("shopify_shop")).toEqual(["fixture-outlet"]);
    expect(of("shopify_files")).toEqual(["0123/4567/8901"]);
    expect(of("shopify_theme_id")).toEqual(["123456789012"]);
    expect(of("platform")).toEqual(["Shopify"]);
    expect(of("cookie_domain").sort()).toEqual(["fixturetoys-outlet.shop", "fixturetoys.com"]);
  });

  it("finds legal pages by link text and path, one per type, same site only; Shopify policy paths as fallback", () => {
    const links = legalLinks(HEAD("GTM-FIX1234", "1") + BODY, "https://fixturetoys-outlet.shop/");
    expect(links).toEqual([
      { type: "privacy", url: "https://fixturetoys-outlet.shop/policies/privacy-policy" },
      { type: "terms", url: "https://fixturetoys-outlet.shop/pages/algemene-voorwaarden" },
      { type: "cookies", url: "https://fixturetoys-outlet.shop/pages/cookies" },
      { type: "returns", url: "https://fixturetoys-outlet.shop/pages/retourneren" },
    ]);
  });

  it("inspectHtml stores identifiers and legal links on the page facts", () => {
    const p = inspectHtml(HEAD("GTM-FIX1234", "1") + BODY, { finalUrl: "https://fixturetoys-outlet.shop/", status: 200, chain: [], bytes: 1 }, brand);
    expect(p.identifiers?.some((i) => i.kind === "gtm")).toBe(true);
    expect(p.legalLinks?.length).toBe(4);
  });
});

describe("legal text facts", () => {
  it("finds company names with a legal form, without payment and platform companies", () => {
    expect(legalEntities("Deze site is van Fixture Toys B.V. Betalen via PayPal (Europe) S.à r.l. et Cie, Shopify Inc. of Google LLC. Fixture Toys B.V. KvK 12345678")).toEqual(["fixture toys bv"]);
  });

  it("keeps only countries near address wording or from phone codes", () => {
    expect(addressCountries("Wij leveren in Nederland. Retouradres: Room 5, Shenzhen, China")).toEqual(["CN"]);
    expect(addressCountries("Gemaakt met liefde, geïnspireerd door China")).toEqual([]);
    expect(addressCountries("Bel ons: +852 1234 5678")).toEqual(["HK"]);
  });

  it("lists other domains, not the own one or common services", () => {
    expect(mentionedDomains("Zie fixture-other.example, www.fixturetoys-outlet.shop, google.com en info@fixturetoys.com", "fixturetoys-outlet.shop").sort()).toEqual(["fixture-other.example", "fixturetoys.com"]);
  });

  it("recognizes a copied text with names swapped, not an unrelated one", () => {
    const names = ["Fixture Toys", "fixturetoys", "fixturetoys-outlet"];
    const a = sketch(normalizeLegal(PRIVACY_OFFICIAL, names));
    const b = sketch(normalizeLegal(PRIVACY_COPY, names));
    const other = sketch(normalizeLegal("Algemene voorwaarden van een heel andere winkel. Artikel 1 definities. In deze voorwaarden wordt verstaan onder bedenktijd de termijn waarbinnen de consument gebruik kan maken van zijn herroepingsrecht. Artikel 2 identiteit van de ondernemer. Artikel 3 toepasselijkheid. Deze algemene voorwaarden zijn van toepassing op elk aanbod van de ondernemer en op elke tot stand gekomen overeenkomst op afstand tussen ondernemer en consument.", names));
    expect(sketchSimilarity(a, b)).toBeGreaterThan(0.6);
    expect(sketchSimilarity(a, other)).toBeLessThan(0.1);
  });

  it("reads certificate facts: issuer, names, dates", () => {
    const c = certFacts({ issuer: { O: "Fixture CA" } as never, subject: { CN: "fixturetoys-outlet.shop" } as never, subjectaltname: "DNS:fixturetoys-outlet.shop, DNS:*.fixture-other.example", valid_from: "Nov  1 00:00:00 2026 GMT", valid_to: "Jan 30 00:00:00 2027 GMT", fingerprint256: "AA:BB" }, true, "2026-12-02T00:00:00Z");
    expect(c).toMatchObject({ issuer: "Fixture CA", domains: ["fixturetoys-outlet.shop", "fixture-other.example"], sanCount: 2, validFrom: "2026-11-01T00:00:00.000Z", valid: true });
  });
});

const fetchFrom = (texts: Record<string, string>): FetchText => async (url) => (texts[url] !== undefined ? { url, status: 200, text: texts[url] as string } : null);

async function factsOf(domain: string, html: string, texts: Record<string, string>, official = false): Promise<AuthenticityFacts> {
  const url = `https://${domain}/`;
  return collectSiteFacts(
    { domain, host: domain, pageUrl: url, pageText: visibleText(html), identifiers: extractIdentifiers(html, url), legalLinks: legalLinks(html, url), names: ["Fixture Toys", "fixturetoys", domain.split(".")[0] as string], official, maxLegalPages: official ? 4 : 3 },
    budget(),
    fetchFrom(texts),
    "2026-12-02T10:00:00.000Z",
  );
}

const OFFICIAL_HTML = `${HEAD("GTM-OFFICIAL1", "999999999999999")}<body><a href="/privacy">Privacy</a></body></html>`;

describe("evidence against the official site", () => {
  beforeEach(() => {
    dns.records = { "TXT:fixturetoys-outlet.shop": ['"google-site-verification=fixtureTxtToken_1234567890"'], "NS:fixturetoys-outlet.shop": ["ns1.fixture-dns.example."] };
  });

  it("flags copied legal text, the brand's company details, copied cookie settings and an address abroad, each with sources and time", async () => {
    const official = await factsOf("fixturetoys.com", OFFICIAL_HTML, { "https://fixturetoys.com/privacy": PRIVACY_OFFICIAL }, true);
    const suspect = await factsOf("fixturetoys-outlet.shop", HEAD("GTM-FIX1234", "123456789012345") + BODY, { "https://fixturetoys-outlet.shop/policies/privacy-policy": PRIVACY_COPY });
    expect(suspect.identifiers.some((i) => i.kind === "google_site_verification" && i.value === "fixtureTxtToken_1234567890" && i.source === "dns:fixturetoys-outlet.shop")).toBe(true);
    expect(suspect.identifiers.some((i) => i.kind === "nameserver" && i.value === "ns1.fixture-dns.example")).toBe(true);
    const ev = authenticityEvidence("fixturetoys-outlet.shop", suspect, { brand, official: { domain: "fixturetoys.com", facts: official }, matches: [], suspectDomains: new Set(), lang: "nl", isShop: true });
    const kinds = ev.map((e) => `${e.kind}:${e.strength}`);
    expect(kinds).toEqual(expect.arrayContaining(["claims_brand_identity:strong", "cookie_domain_official:medium", "address_contradiction:medium", "names_other_site:weak", "same_ids_as_official:info"]));
    // Shopify policy page vs the brand's own page (not both /policies/): a strong copy.
    expect(ev.find((e) => e.kind === "copied_legal_text")).toMatchObject({ strength: "strong", sources: ["https://fixturetoys-outlet.shop/policies/privacy-policy", "https://fixturetoys.com/privacy"] });
    for (const e of ev) {
      expect(e.sources.length, e.kind).toBeGreaterThan(0);
      expect(e.relevance.length, e.kind).toBeGreaterThan(20);
      expect(e.observedAt).toBe("2026-12-02T10:00:00.000Z");
    }
    // The official site names fixturetoys-shop.example: that one points to the brand instead.
    const listed = await factsOf("fixturetoys-shop.example", `<html><body>Fixture Toys</body></html>`, {});
    const own = authenticityEvidence("fixturetoys-shop.example", listed, { brand, official: { domain: "fixturetoys.com", facts: official }, matches: [], suspectDomains: new Set(), isShop: false });
    expect(own.map((e) => e.strength)).toEqual(["exculpatory"]);
  });

  it("does not treat a missing official comparison or missing details as proof", async () => {
    const bare = await factsOf("fixture-bare.example", "<html><body><button>winkelwagen</button></body></html>", {});
    const ev = authenticityEvidence("fixture-bare.example", bare, { brand, matches: [], suspectDomains: new Set(), isShop: true });
    expect(ev.map((e) => `${e.kind}:${e.strength}`)).toEqual(["missing_identity:weak"]);
    expect(authenticityScore(ev).delta).toBe(3);
  });
});

describe("shared identifiers between suspects", () => {
  const facts = (gtm: string): AuthenticityFacts => ({
    version: 1, analyzedAt: "2026-12-02T10:00:00.000Z", legalPages: [], entities: [], kvk: [], vat: [], emailDomains: [], countries: [], mentionedDomains: [], evidence: [],
    identifiers: [{ kind: "gtm", value: gtm, source: "https://fixture-a.example/" }, { kind: "nameserver", value: "ns1.big-host.example", source: "dns:fixture-a.example" }],
  });
  const m = (domain: string, kind: IdentifierMatch["kind"], value: string, extra: Partial<IdentifierMatch> = {}): IdentifierMatch => ({ kind, value, registrableDomain: domain, role: "suspect", sourceUrl: `https://${domain}/`, ...extra });

  it("links sites that share a specific id, also across brands, and ignores context-only and very common values", () => {
    const ev = authenticityEvidence("fixture-a.example", facts("GTM-SHARED1"), {
      brand, isShop: false, suspectDomains: new Set(["fixture-b.example"]),
      matches: [
        m("fixture-a.example", "gtm", "GTM-SHARED1"),
        m("fixture-b.example", "gtm", "GTM-SHARED1", { brandName: "Fixture Other Brand" }),
        m("fixture-c.example", "nameserver", "ns1.big-host.example"),
      ],
    });
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ kind: "shared_identifiers", strength: "medium", domains: ["fixture-b.example"] });
    expect(ev[0]?.summary).toContain("Fixture Other Brand");
    const common = Array.from({ length: 12 }, (_, i) => m(`fixture-${i}.example`, "gtm", "GTM-THEME01"));
    expect(authenticityEvidence("fixture-a.example", facts("GTM-THEME01"), { brand, isShop: false, suspectDomains: new Set(), matches: common })).toHaveLength(0);
  });

  it("needs two independent kinds of evidence for a large raise", () => {
    const one = [{ kind: "shared_identifiers", strength: "strong" as const, summary: "x", relevance: "", sources: [], observedAt: "" }];
    expect(authenticityScore(one).delta).toBe(10);
    const two = [...one, { kind: "copied_legal_text", strength: "strong" as const, summary: "y", relevance: "", sources: [], observedAt: "" }];
    expect(authenticityScore(two)).toMatchObject({ delta: 30, network: true, claimsBrand: true });
  });
});

describe("scoring and the pipeline step", () => {
  const cand = (domain: string, html: string, over: Partial<Candidate> = {}): Candidate => ({
    id: domain, brandId: brand.id, url: `https://${domain}/`, normalizedUrl: `https://${domain}/`, host: domain, registrableDomain: domain, firstSeen: "", lastSeen: "",
    provenance: [{ source: "permutation_dns", query: domain, at: "", detail: "affix" }], retrieval: "retrieved",
    domain: { resolves: true, a: ["203.0.113.9"], mx: false, registeredAt: "2020-01-01T00:00:00Z" },
    page: inspectHtml(html, { finalUrl: `https://${domain}/`, status: 200, chain: [], bytes: html.length }, brand),
    ...over,
  });

  beforeEach(() => {
    dns.records = {};
    pages.html = { "https://fixturetoys.com/": OFFICIAL_HTML };
  });

  it("analyzes suspects, compares them with the official site and each other, and returns identifiers to store", async () => {
    const a = cand("fixturetoys-outlet.shop", HEAD("GTM-SHARED1", "123456789012345") + BODY);
    const b = cand("fixturetoys-sale.shop", HEAD("GTM-SHARED1", "543210987654321") + BODY);
    for (const c of [a, b]) c.assessment = assessDomainCandidate(c, brand, Date.parse("2026-12-02"));
    const before = a.assessment?.score ?? 0;
    expect(before).toBeGreaterThanOrEqual(20);
    const texts: Record<string, string> = {
      "https://fixturetoys.com/privacy": PRIVACY_OFFICIAL,
      "https://fixturetoys-outlet.shop/policies/privacy-policy": PRIVACY_COPY,
      "https://fixturetoys-sale.shop/policies/privacy-policy": PRIVACY_COPY.replace(/fixturetoys-outlet/g, "fixturetoys-sale"),
    };
    const lookup = vi.fn(async () => [{ kind: "gtm" as const, value: "GTM-SHARED1", registrableDomain: "fixture-elsewhere.example", role: "suspect" as const, brandName: "Fixture Other Brand" }]);
    const r = await runAuthenticity(brand, [a, b], budget(), fetchFrom(texts), lookup);
    expect(r.metrics.officialSiteRead).toContain("fixturetoys.com");
    expect(r.metrics.authenticitySitesAnalyzed).toBe(2);
    expect(lookup).toHaveBeenCalledOnce();
    const ev = a.page?.authenticity?.evidence ?? [];
    const shared = ev.filter((e) => e.kind === "shared_identifiers").map((e) => e.domains?.[0]);
    expect(shared.sort()).toEqual(["fixture-elsewhere.example", "fixturetoys-sale.shop"]);
    expect(ev.some((e) => e.kind === "copied_legal_text")).toBe(true);
    expect(r.stored.some((s) => s.role === "official" && s.registrableDomain === "fixturetoys.com" && s.kind === "gtm" && s.value === "GTM-OFFICIAL1")).toBe(true);
    expect(r.stored.some((s) => s.registrableDomain === "fixturetoys-outlet.shop" && s.kind === "legal_text")).toBe(true);

    a.assessment = assessDomainCandidate(a, brand, Date.parse("2026-12-02"));
    expect(a.assessment.score).toBe(before + 30);
    expect(a.assessment.signals.some((s) => s.startsWith("authenticity (strong): Shows the brand's own company details"))).toBe(true);
    expect(a.assessment.missingEvidence).toContain("human check of the authenticity evidence (no single item is proof)");
  });

  it("a site the official site lists is treated as probably the brand's own", async () => {
    const c = cand("fixturetoys-shop.example", HEAD("GTM-X12345", "1") + BODY);
    c.page = { ...(c.page as NonNullable<Candidate["page"]>), authenticity: {
      version: 1, analyzedAt: "", legalPages: [], entities: [], kvk: [], vat: [], emailDomains: [], countries: [], mentionedDomains: [], identifiers: [],
      evidence: [{ kind: "official_lists_domain", strength: "exculpatory", summary: "The official site (fixturetoys.com) names fixturetoys-shop.example on its own pages", relevance: "", sources: [], observedAt: "" }],
    } };
    expect(assessDomainCandidate(c, brand)).toMatchObject({ category: "authorized_or_brand_owned", score: 5 });
  });

  it("skips analysis when nothing is suspicious enough", async () => {
    const c = cand("fixture-quiet.example", "<html><body>niets</body></html>");
    c.assessment = assessDomainCandidate(c, brand);
    const r = await runAuthenticity(brand, [c], budget(), fetchFrom({}));
    expect(r).toEqual({ metrics: {}, stored: [] });
  });
});
