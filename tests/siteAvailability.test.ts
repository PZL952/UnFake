import { describe, expect, it } from "vitest";
import type { SafeFetchResult } from "../src/discovery/safeFetch";
import { UnsafeUrlError } from "../src/discovery/safeFetch";
import type { BrandProfile } from "../src/discovery/types";
import { buildSalesReport, renderSalesReport, type SalesFindingRow } from "../src/ops/salesReport";
import { checkSiteOnce, classifyObservation, isWebsiteFinding, nextCheck, type ObserveDeps } from "../src/ops/siteAvailability";
import { inactiveForReport, type SiteCheck, unverified } from "../src/ops/siteStatus";

const brand = { name: "Fixture Brand", aliases: [], officialDomains: ["fixture-brand.example"] } as unknown as BrandProfile;
const URL0 = "https://fixture-brand-outlet.example/products/knuffel";

const page = (body: string, over: Partial<SafeFetchResult> = {}): SafeFetchResult => ({
  ok: true, status: 200, finalUrl: URL0, chain: [URL0], contentType: "text/html", body, bytes: body.length, truncated: false, ...over,
});
const filler = "Welkom bij onze winkel met mooie spullen voor iedereen. ".repeat(8);
const SHOP_HTML = `<html><head><title>Fixture Brand outlet</title></head><body>${filler} Fixture Brand knuffel € 12,95 <button>In winkelwagen</button> <a href="/checkout">Afrekenen</a></body></html>`;

/** Fake DNS + fetch. `pages` maps URL → result or error, consumed in order when an array. */
function deps(pages: Record<string, (SafeFetchResult | Error)[] | SafeFetchResult | Error>, dns: { addresses?: string[]; delegated?: boolean }[] | { addresses?: string[]; delegated?: boolean } = { addresses: ["93.184.216.34"] }): ObserveDeps & { fetched: string[] } {
  const fetched: string[] = [];
  const dnsQ = Array.isArray(dns) ? [...dns] : undefined;
  return {
    fetched,
    wait: async () => {},
    resolveHost: async () => (dnsQ ? (dnsQ.length > 1 ? dnsQ.shift() : dnsQ[0]) : (dns as { addresses?: string[] })) ?? {},
    fetchPage: async (u) => {
      fetched.push(u);
      const v = pages[u];
      const r = Array.isArray(v) ? (v.length > 1 ? v.shift() : v[0]) : v;
      if (!r) throw new Error(`no fixture for ${u}`);
      if (r instanceof Error) throw r;
      return r;
    },
  };
}

const now = new Date("2026-12-11T12:00:00Z");
const later = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe("website availability: classification", () => {
  it("a page with cart, checkout and prices is a live webshop", async () => {
    const r = await checkSiteOnce(URL0, brand, deps({ [URL0]: page(SHOP_HTML) }));
    expect(r.cls.status).toBe("live_webshop");
    expect(r.attempts).toBe(1);
  });

  it("HTTP 200 alone is not a webshop: readable page without shop markers = live website, empty page = unknown", async () => {
    const plain = await checkSiteOnce(URL0, brand, deps({ [URL0]: page(`<html><title>Blog</title><body>${filler}</body></html>`) }));
    expect(plain.cls.status).toBe("live_website");
    const empty = await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html><body><div id=root></div></body></html>") }));
    expect(empty.cls.status).toBe("unknown");
    expect(empty.cls.reasons[0]).toMatch(/almost\) empty/);
  });

  it("403, 429 and bot checks are blocked, never offline", async () => {
    for (const status of [403, 429]) {
      const r = await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html>denied</html>", { status, ok: false }) }));
      expect(r.cls.status).toBe("blocked");
      expect(r.cls.offlineCandidate).toBeFalsy();
    }
    const challenge = await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html><title>Just a moment...</title><body>Checking your browser</body></html>", { status: 503, ok: false }) }));
    expect(challenge.cls.status).toBe("blocked");
  });

  it("parked, suspended and redirects", async () => {
    const parked = await checkSiteOnce(URL0, brand, deps({ [URL0]: page(`<html><body>${filler} This domain is for sale! Buy this domain at Sedo.</body></html>`) }));
    expect(parked.cls.status).toBe("parked");
    const susp = await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html><body>This Account has been suspended. Contact your hosting provider.</body></html>", { finalUrl: "https://fixture-brand-outlet.example/cgi-sys/suspendedpage.cgi" }) }));
    expect(susp.cls.status).toBe("suspended");
    const toOfficial = await checkSiteOnce(URL0, brand, deps({ [URL0]: page(SHOP_HTML, { finalUrl: "https://www.fixture-brand.example/" }) }));
    expect(toOfficial.cls).toMatchObject({ status: "redirected", redirect: { official: true, related: false } });
    expect(inactiveForReport({ status: "redirected", redirect: toOfficial.cls.redirect })).toBe(true);
    const moved = await checkSiteOnce(URL0, brand, deps({ [URL0]: page(SHOP_HTML, { finalUrl: "https://fixture-other-shop.example/" }) }));
    expect(moved.cls).toMatchObject({ status: "redirected", redirect: { official: false, related: true } });
    expect(inactiveForReport({ status: "redirected", redirect: moved.cls.redirect })).toBe(false);
    // http → https and www on the same domain are not a redirect.
    const same = await checkSiteOnce(URL0, brand, deps({ [URL0]: page(SHOP_HTML, { finalUrl: "https://www.fixture-brand-outlet.example/products/knuffel" }) }));
    expect(same.cls.status).toBe("live_webshop");
  });

  it("a 404 page is judged by the homepage", async () => {
    const home = "https://fixture-brand-outlet.example/";
    const r = await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html>not found</html>", { status: 404, ok: false }), [home]: page(SHOP_HTML, { finalUrl: home }) }));
    expect(r.cls.status).toBe("live_webshop");
    expect(r.cls.reasons[0]).toMatch(/page itself is gone \(HTTP 404\)/);
  });

  it("DNS: no address is offline (asked twice); a resolver failure is only a temporary failure", async () => {
    const gone = await checkSiteOnce(URL0, brand, deps({}, { addresses: [], delegated: false }));
    expect(gone.cls.status).toBe("offline");
    expect(gone.attempts).toBe(2);
    expect(gone.cls.reasons[0]).toMatch(/NXDOMAIN/);
    const flaky = await checkSiteOnce(URL0, brand, deps({}, {}));
    expect(flaky.cls).toMatchObject({ status: "unknown", transient: true });
    expect(flaky.attempts).toBe(3);
    // A DNS answer that comes back on the second try is used.
    const back = await checkSiteOnce(URL0, brand, deps({ [URL0]: page(SHOP_HTML) }, [{ addresses: [] }, { addresses: ["93.184.216.34"] }]));
    expect(back.cls.status).toBe("live_webshop");
  });

  it("retries temporary failures and uses the answer that comes back", async () => {
    const d = deps({ [URL0]: [new Error("timeout"), page("<html>oops</html>", { status: 502, ok: false }), page(SHOP_HTML)] });
    const r = await checkSiteOnce(URL0, brand, d);
    expect(r.cls.status).toBe("live_webshop");
    expect(r.attempts).toBe(3);
    expect(d.fetched).toHaveLength(3);
  });

  it("private addresses and unsafe URLs are unknown, not offline", () => {
    expect(classifyObservation({ addresses: ["127.0.0.1"] }, URL0, brand).status).toBe("unknown");
    expect(classifyObservation({ addresses: ["93.184.216.34"], error: "unsafe: host resolves to non-public address" }, URL0, brand).status).toBe("unknown");
  });

  it("only website findings are checked", () => {
    expect(isWebsiteFinding(URL0)).toBe(true);
    expect(isWebsiteFinding("https://www.amazon.nl/dp/B0FIXTURE")).toBe(false);
    expect(isWebsiteFinding("https://www.instagram.com/fixture_handle/")).toBe(false);
  });
});

describe("website availability: status over time", () => {
  const live = async () => nextCheck(null, URL0, await checkSiteOnce(URL0, brand, deps({ [URL0]: page(SHOP_HTML) })), now);

  it("a single timeout never makes a site offline; the same failure an hour later does", async () => {
    const prev = await live();
    expect(prev.status).toBe("live_webshop");
    const down = deps({ [URL0]: new Error("timeout") });
    const first = nextCheck(prev, URL0, await checkSiteOnce(URL0, brand, down), later(24));
    expect(first.status).toBe("live_webshop"); // kept
    expect(first.warning).toMatch(/Could not verify: unreachable: timeout after 3 attempts/);
    expect(first.unreachableSince).toBe(later(24).toISOString());
    expect(first.verifiedAt).toBe(prev.verifiedAt);
    expect(unverified(first)).toBe(true);
    // Too soon (manual recheck after 10 minutes): still not offline.
    const soon = nextCheck(first, URL0, await checkSiteOnce(URL0, brand, down), new Date(later(24).getTime() + 10 * 60_000));
    expect(soon.status).toBe("live_webshop");
    const second = nextCheck(soon, URL0, await checkSiteOnce(URL0, brand, down), later(48));
    expect(second.status).toBe("offline");
    expect(second.warning).toBeUndefined();
    expect(second.history?.[0]?.status).toBe("live_webshop");
  });

  it("a site that answers again clears the outage", async () => {
    const prev = await live();
    const failed = nextCheck(prev, URL0, await checkSiteOnce(URL0, brand, deps({ [URL0]: new Error("connection refused") })), later(24));
    const ok = nextCheck(failed, URL0, await checkSiteOnce(URL0, brand, deps({ [URL0]: page(SHOP_HTML) })), later(48));
    expect(ok.status).toBe("live_webshop");
    expect(ok.unreachableSince).toBeUndefined();
    expect(ok.warning).toBeUndefined();
  });

  it("server errors keep the previous status with a warning", async () => {
    const prev = await live();
    const r = nextCheck(prev, URL0, await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html>err</html>", { status: 503, ok: false }) })), later(24));
    expect(r.status).toBe("live_webshop");
    expect(r.httpStatus).toBe(503);
    expect(r.warning).toMatch(/HTTP 503/);
    expect(r.unreachableSince).toBeUndefined();
  });

  it("blocked is stored with a warning and never becomes offline", async () => {
    const r = nextCheck(null, URL0, await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html>no</html>", { status: 403, ok: false }) })), now);
    expect(r.status).toBe("blocked");
    expect(r.warning).toMatch(/could not be verified/);
    const r2 = nextCheck(r, URL0, await checkSiteOnce(URL0, brand, deps({ [URL0]: page("<html>no</html>", { status: 429, ok: false }) })), later(48));
    expect(r2.status).toBe("blocked");
  });

  it("unsafe URLs (SSRF guard) are reported, never fetched around", async () => {
    const r = await checkSiteOnce(URL0, brand, deps({ [URL0]: new UnsafeUrlError("host resolves to non-public address") }));
    expect(r.cls.status).toBe("unknown");
  });
});

describe("sales report and availability", () => {
  const check = (status: SiteCheck["status"], extra: Partial<SiteCheck> = {}): SiteCheck => ({ status, checkedAt: "2026-12-11T08:00:00Z", checkedUrl: "x", reasons: ["fixture"], attempts: 1, ...extra });
  const site = (id: string, domain: string, c?: SiteCheck): SalesFindingRow => ({
    id, url: `https://${domain}/`, registrable_domain: domain, first_seen: "2026-11-20T10:00:00Z", category: "suspected_fake_webshop", score: 70, facts: { provenance: [] },
    site_check: (c ?? null) as SalesFindingRow["site_check"],
  });
  const rows = [
    site("live", "fixture-live.example", check("live_webshop")),
    site("off", "fixture-offline.example", check("offline")),
    site("park", "fixture-parked.example", check("parked")),
    site("susp", "fixture-suspended.example", check("suspended")),
    site("redir", "fixture-redirected.example", check("redirected", { redirect: { to: "https://fixture-brand.example/", related: false, official: true } })),
    site("moved", "fixture-moved.example", check("redirected", { redirect: { to: "https://fixture-new.example/", related: true, official: false } })),
    site("blocked", "fixture-blocked.example", check("blocked", { warning: "blocks automated checks" })),
    site("never", "fixture-never.example"),
    { id: "listing", url: "https://www.amazon.nl/dp/B0FIXTURE", registrable_domain: "amazon.nl", first_seen: "2026-11-20T10:00:00Z", category: "suspected_counterfeit_listing", score: 60, facts: { provenance: [] } } as SalesFindingRow,
  ];

  it("leaves offline, parked, suspended and unrelated redirects out of the active findings by default", () => {
    const r = buildSalesReport({ brand: "Fixture Brand", confirmed: rows });
    const active = [...r.featured, ...r.others].map((x) => x.id).sort();
    expect(active).toEqual(["blocked", "listing", "live", "moved", "never"]);
    expect(r.confirmed).toBe(5);
    expect(r.historicalCount).toBe(4);
    expect(r.historical).toEqual([]);
    expect(r.unverified.map((x) => x.id).sort()).toEqual(["blocked", "never"]);
    const html = renderSalesReport(r, { screenshots: new Map(), photos: new Map(), officialPhotos: new Map() }, { generatedAt: new Date("2026-12-11T12:00:00Z"), showLinks: true });
    expect(html).not.toContain("fixture-offline.example");
    expect(html).not.toContain("Eerder gezien");
  });

  it("lists historical findings separately only when asked, without calling them removed", () => {
    const r = buildSalesReport({ brand: "Fixture Brand", confirmed: rows, includeHistorical: true });
    expect(r.confirmed).toBe(5);
    expect(r.historical.map((x) => x.id).sort()).toEqual(["off", "park", "redir", "susp"]);
    const html = renderSalesReport(r, { screenshots: new Map(), photos: new Map(), officialPhotos: new Map() }, { generatedAt: new Date("2026-12-11T12:00:00Z"), showLinks: true });
    expect(html).toContain("Eerder gezien, nu niet meer actief");
    expect(html).toContain("fixture-offline.example");
    expect(html).toContain("Geparkeerd domein");
    expect(html).not.toMatch(/verwijderd|removed|takedown geslaagd/i);
  });
});
