import { describe, expect, it } from "vitest";
import { CtMatcher } from "../src/discovery/ct/matcher";
import { type CtFetched, processLog } from "../src/discovery/ct/monitor";
import { dataTilePath, parseCheckpoint, parseDataTile, sanDnsNames, tileIndexPath } from "../src/discovery/ct/tiles";

// --- synthetic static-ct-api data (fictional names only) ---
const der = (tag: number, body: number[]) => {
  const l = body.length;
  return [tag, ...(l < 0x80 ? [l] : l < 0x100 ? [0x81, l] : [0x82, l >> 8, l & 0xff]), ...body];
};
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
/** A minimal "certificate": some filler plus a subjectAltName extension with the given dNSNames. */
function fakeCert(names: string[], opts: { critical?: boolean } = {}) {
  const general = der(0x30, names.flatMap((n) => der(0x82, ascii(n))));
  const ext = der(0x30, [0x06, 0x03, 0x55, 0x1d, 0x11, ...(opts.critical ? [0x01, 0x01, 0xff] : []), ...der(0x04, general)]);
  return [...der(0x0c, ascii("CN=not-a-san.example")), ...ext];
}
function entry(ts: number, names: string[], precert = false) {
  const cert = fakeCert(names);
  const out = [];
  const t = new DataView(new ArrayBuffer(10));
  t.setBigUint64(0, BigInt(ts));
  t.setUint16(8, precert ? 1 : 0);
  out.push(...new Uint8Array(t.buffer));
  if (precert) out.push(...new Array(32).fill(7));
  out.push(cert.length >> 16, (cert.length >> 8) & 0xff, cert.length & 0xff, ...cert);
  out.push(0, 0); // extensions
  if (precert) out.push(0, 0, 3, 1, 2, 3); // pre_certificate
  out.push(0, 2, 9, 9); // fingerprints
  return out;
}
const tile = (entries: number[][]) => new Uint8Array(entries.flat());

describe("CT tiles", () => {
  it("parses checkpoints and tile paths", () => {
    expect(parseCheckpoint("example.log/1\n1234567\nabc=\n\n— sig").treeSize).toBe(1234567);
    expect(tileIndexPath(5)).toBe("005");
    expect(tileIndexPath(1234067)).toBe("x001/x234/067");
    expect(dataTilePath(1, 17)).toBe("tile/data/001.p/17");
  });

  it("reads x509 and precert entries with their SAN names", () => {
    const t = tile([entry(1000, ["fixture-shop.example", "WWW.Fixture-Shop.example"]), entry(2000, ["b.example"], true)]);
    const e = parseDataTile(t);
    expect(e).toHaveLength(2);
    expect(e[0]).toEqual({ timestamp: 1000, precert: false, names: ["fixture-shop.example", "www.fixture-shop.example"] });
    expect(e[1]?.precert).toBe(true);
    expect(e[1]?.names).toEqual(["b.example"]);
  });

  it("throws on a truncated tile (checkpoint must not move)", () => {
    const t = tile([entry(1000, ["a.example"])]);
    expect(() => parseDataTile(t.subarray(0, t.length - 3))).toThrow();
  });

  it("only reads names from the SAN extension, also when critical", () => {
    expect(sanDnsNames(new Uint8Array(fakeCert(["x.example"], { critical: true })))).toEqual(["x.example"]);
    expect(sanDnsNames(new Uint8Array(der(0x0c, ascii("no-san.example"))))).toEqual([]);
  });
});

const brands = [
  { id: "b-airup", tokens: ["airup", "air-up"], excludeDomains: ["air-up.com"], words: ["bottle", "bottles"] },
  { id: "b-loop", tokens: ["loopearplugs", "loopearplug"], excludeDomains: ["loopearplugs.com"], words: ["earplugs"] },
];

describe("CT brand matcher", () => {
  const m = new CtMatcher(brands);
  const hit = (h: string) => m.match(h).map((x) => `${x.brandId}:${x.registrableDomain}:${x.kind}`);

  it("matches lookalikes with country and shop words", () => {
    expect(hit("airupaustria.com")).toEqual(["b-airup:airupaustria.com:token"]);
    expect(hit("www.air-up-fr.fr")).toEqual(["b-airup:air-up-fr.fr:token"]);
    expect(hit("nz-loopearplug.com")).toEqual(["b-loop:nz-loopearplug.com:token"]);
    expect(hit("loopearplugs-za.com")).toEqual(["b-loop:loopearplugs-za.com:token"]);
    expect(hit("airupbottles.shop")).toEqual(["b-airup:airupbottles.shop:token"]);
  });

  it("does not match a short token inside other words", () => {
    for (const h of ["chairupholstery.com", "wheelchairupgrades.com", "airuplife.com", "fairupdate.net"]) expect(hit(h)).toEqual([]);
  });

  it("matches typos of long tokens only with a clean suffix", () => {
    expect(hit("loopearpluqs.com")).toEqual(["b-loop:loopearpluqs.com:typo"]);
    expect(hit("loopearpluqsfactory-outlet.com").length).toBeLessThanOrEqual(1);
  });

  it("never matches the brand's own domains and dedupes per registrable domain", () => {
    expect(hit("shop.air-up.com")).toEqual([]);
    expect(hit("www.loopearplugs.com")).toEqual([]);
    expect(m.match("a.airupaustria.com").length).toBe(1);
  });

  it("matches the first label of hosted shop platforms", () => {
    expect(hit("airup-sale.myshopify.com").length).toBe(1);
  });

  it("normalizes IDN look-alikes", () => {
    // Cyrillic "а" + "irupbottle" (as certificates log it: punycode).
    expect(hit("xn--irupbottle-yqi.com")).toEqual(["b-airup:xn--irupbottle-yqi.com:token"]);
  });
});

describe("processLog (incremental, checkpointed)", () => {
  const W = 256;
  const makeLog = (treeSize: number, opts: { fail?: Set<number> } = {}) => {
    const calls: string[] = [];
    const fetchImpl = async (url: string): Promise<CtFetched> => {
      calls.push(url);
      if (url.endsWith("checkpoint")) return { body: new TextEncoder().encode(`log/1\n${treeSize}\nhash=\n`), wireBytes: 50 };
      const n = Number(url.split("tile/data/")[1]?.replace(/x/g, "").replace(/\//g, ""));
      if (opts.fail?.has(n)) throw new Error("HTTP 503");
      const entries = Array.from({ length: W }, (_, i) => entry(1_700_000_000_000 + n * W + i, i === 3 ? [`airup-outlet-${n}.com`] : [`unrelated-${n}-${i}.example`]));
      return { body: tile(entries), wireBytes: 1000 };
    };
    return { calls, fetchImpl };
  };
  const matcher = new CtMatcher(brands);
  const base = { deadlineAt: Date.now() + 60_000, maxTiles: 100, concurrency: 4, maxBacklogEntries: 1_000_000 };
  const cfg = { id: "fixture-log", name: "Fixture", url: "https://ct.fixture.example/" };

  it("first run starts at the end of the log (no history)", async () => {
    const l = makeLog(10 * W + 17);
    const r = await processLog(cfg, { nextIndex: null }, matcher, { ...base, fetchImpl: l.fetchImpl });
    expect(r.nextIndex).toBe(10 * W);
    expect(r.tiles).toBe(0);
    expect(l.calls).toEqual(["https://ct.fixture.example/checkpoint"]);
  });

  it("reads only new full tiles and advances the checkpoint", async () => {
    const l = makeLog(13 * W + 5);
    const r = await processLog(cfg, { nextIndex: 10 * W }, matcher, { ...base, fetchImpl: l.fetchImpl });
    expect(r.tiles).toBe(3);
    expect(r.entries).toBe(3 * W);
    expect(r.nextIndex).toBe(13 * W);
    expect(r.backlog).toBe(5);
    expect(r.matches.map((m) => m.registrableDomain)).toEqual(["airup-outlet-10.com", "airup-outlet-11.com", "airup-outlet-12.com"]);
    expect(r.matches[0]?.entryIndex).toBe(10 * W + 3);
  });

  it("stops at a failing tile without skipping it", async () => {
    const l = makeLog(16 * W, { fail: new Set([12]) });
    const r = await processLog(cfg, { nextIndex: 10 * W }, matcher, { ...base, fetchImpl: l.fetchImpl });
    expect(r.error).toContain("tile 12");
    expect(r.nextIndex).toBe(12 * W);
    expect(r.matches).toHaveLength(2);
  });

  it("respects the per-run tile cap and resumes later", async () => {
    const l = makeLog(20 * W);
    const r = await processLog(cfg, { nextIndex: 10 * W }, matcher, { ...base, maxTiles: 4, fetchImpl: l.fetchImpl });
    expect(r.nextIndex).toBe(14 * W);
    expect(r.backlog).toBe(6 * W);
  });

  it("jumps ahead after an outage longer than the backlog cap and counts the gap", async () => {
    const l = makeLog(100 * W);
    const r = await processLog(cfg, { nextIndex: 10 * W }, matcher, { ...base, maxTiles: 1, maxBacklogEntries: 5 * W, fetchImpl: l.fetchImpl });
    expect(r.skipped).toBe(85 * W);
    expect(r.nextIndex).toBe(96 * W);
  });
});

describe("lookalike permutations for known network patterns", () => {
  it("adds country word on its own ccTLD and second-level names", async () => {
    const { generatePermutations } = await import("../src/discovery/permutations");
    const { registrableDomain } = await import("../src/discovery/normalize");
    const set = new Set(generatePermutations(["air-up", "airup"], { typos: false }).map((p) => p.domain));
    expect(set.has("air-uposterreich.at")).toBe(true);
    expect(set.has("airup.com.de")).toBe(true);
    expect(set.has("airup-schweiz.ch")).toBe(true);
    expect(registrableDomain("shop.fixture-brand.com.de")).toBe("fixture-brand.com.de");
    expect(new CtMatcher(brands).match("www.airup.com.de").map((m) => m.registrableDomain)).toEqual(["airup.com.de"]);
  });
});

describe("operator identifiers", () => {
  it("reads analytics, pixel, Shopify and JSON-LD parent ids from page code", async () => {
    const { siteIdentifiers } = await import("../src/discovery/inspect");
    const html = `<script>gtag('config','G-AB12CD34EF');fbq('init', '123456789012345');Shopify.shop = "fixture-kit.myshopify.com";</script>
      <script src="https://www.googletagmanager.com/gtm.js?id=GTM-ABC1234"></script>
      <script type="application/ld+json">{"@type":"WebPage","isPartOf":{"@type":"WebSite","@id":"https://fixture-template.example/#website"}}</script>
      <script type="application/ld+json">{"publisher":{"@type":"Organization","url":"https://fixture-own-shop.example/"}}</script>`;
    expect(siteIdentifiers(html, "https://www.fixture-own-shop.example/").sort()).toEqual(
      ["fbpixel:123456789012345", "ga:G-AB12CD34EF", "gtm:GTM-ABC1234", "jsonld:fixture-template.example", "shopify:fixture-kit.myshopify.com"].sort(),
    );
  });

  it("links sites that share an operator id, not ids shared by many sites", async () => {
    const { clusterHints } = await import("../src/discovery/cluster");
    const mk = (d: string, ids: string[]) => ({ id: d, registrableDomain: d, page: { siteIds: ids } }) as never;
    const many = Array.from({ length: 10 }, (_, i) => mk(`fixture-vendor-${i}.example`, ["ga:G-VENDOR0001"]));
    const h = clusterHints([mk("fixture-a.example", ["jsonld:fixture-template.example"]), mk("fixture-b.example", ["jsonld:fixture-template.example"]), ...many]);
    expect(h.get("fixture-a.example")?.[0]).toBe("same_operator: same jsonld:fixture-template.example as fixture-b.example");
    expect(h.get("fixture-vendor-0.example")).toBeUndefined();
  });
});
