import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { Budget } from "../src/discovery/budget";
import { COLOUR_MAX, checkPagePhoto, compareImages, dHash, fingerprint, hamming, type ImageFingerprint, pageImageUrls, SAME_PHOTO_MAX_DISTANCE } from "../src/discovery/photoMatch";
import { assessDomainCandidate } from "../src/discovery/score";
import { BrandProfileSchema, type Candidate } from "../src/discovery/types";
import { brandProfile, nameFromWebAddress } from "../src/ops/mapping";

// Synthetic pictures: a dark diagonal band on white, and a different layout (vertical stripes).
const band = (w: number, h: number) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/><polygon points="0,0 ${w * 0.6},0 ${w},${h} ${w * 0.4},${h}" fill="#222"/></svg>`)).png().toBuffer();
const stripes = () =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="100%" height="100%" fill="#fff"/><rect x="40" width="60" height="300" fill="#222"/><rect x="220" width="60" height="300" fill="#222"/></svg>`)).png().toBuffer();

describe("photo match", () => {
  it("finds the same photo resized and recompressed, not a different picture", async () => {
    const official = (await dHash(await band(800, 600))) as bigint;
    const resized = (await dHash(await sharp(await band(400, 300)).jpeg({ quality: 60 }).toBuffer())) as bigint;
    const other = (await dHash(await stripes())) as bigint;
    expect(hamming(official, resized)).toBeLessThanOrEqual(SAME_PHOTO_MAX_DISTANCE);
    expect(hamming(official, other)).toBeGreaterThan(SAME_PHOTO_MAX_DISTANCE);
    expect(await dHash(Buffer.from("<svg onload=alert(1)>"))).toBeUndefined();
  });

  it("checks a page's images and skips logos", async () => {
    const official = (await fingerprint(await band(800, 600))) as ImageFingerprint;
    const prints: Record<string, ImageFingerprint | undefined> = {
      "https://fixture-shop.example/logo.png": official,
      "https://fixture-shop.example/a.jpg": await fingerprint(await stripes()),
      "https://fixture-shop.example/b.jpg": await fingerprint(await band(300, 225)),
    };
    const hit = await checkPagePhoto(official, Object.keys(prints), new Budget(), { fingerprint: async (u: string) => prints[u] });
    expect(hit).toMatchObject({ matched: true, verdict: "near_duplicate", bestImage: "https://fixture-shop.example/b.jpg", compared: 2 });
    const miss = await checkPagePhoto(official, ["https://fixture-shop.example/a.jpg"], new Budget(), { fingerprint: async (u: string) => prints[u] });
    expect(miss).toMatchObject({ matched: false, verdict: "no_copy", compared: 1 });
    const none = await checkPagePhoto(official, ["https://fixture-shop.example/gone.jpg"], new Budget(), { fingerprint: async () => undefined });
    expect(none).toMatchObject({ matched: false, verdict: "unverifiable", compared: 0 });
  });

  it("classifies identical files, mirrored and cropped copies, and different pictures", async () => {
    const orig = await band(800, 600);
    const official = (await fingerprint(orig, { windows: true })) as ImageFingerprint;
    const fp = async (b: Buffer) => (await fingerprint(b)) as ImageFingerprint;
    expect(compareImages(official, await fp(orig)).verdict).toBe("exact_file");
    expect(compareImages(official, await fp(await sharp(orig).flop().png().toBuffer()))).toMatchObject({ verdict: "modified_copy", via: "mirrored" });
    // A crop of this two-tone graphic changes its black/white share, so the hash route is checked without colours here.
    const crop = await fp(await sharp(orig).extract({ left: 80, top: 60, width: 640, height: 480 }).png().toBuffer());
    expect(compareImages({ ...official, colour: undefined }, crop)).toMatchObject({ verdict: "modified_copy", via: "crop" });
    expect(compareImages(official, await fp(await stripes())).verdict).toBe("no_copy");
    expect(await fingerprint(Buffer.from("<svg onload=alert(1)>"))).toBeUndefined();
  });

  it("does not take the same render in another colour for the same photo", async () => {
    const svg = (fill: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="100%" height="100%" fill="#fff"/><polygon points="0,0 480,0 800,600 320,600" fill="${fill}"/></svg>`)).png().toBuffer();
    const official = (await fingerprint(await svg("#c8b28a"), { windows: true })) as ImageFingerprint;
    const same = (await fingerprint(await sharp(await svg("#c8b28a")).resize(400, 300).jpeg({ quality: 70 }).toBuffer())) as ImageFingerprint;
    const green = (await fingerprint(await svg("#1f5c3a"))) as ImageFingerprint;
    expect(compareImages(official, same).verdict).toBe("near_duplicate");
    expect(compareImages(official, green)).toMatchObject({ verdict: "no_copy" });
    expect(compareImages(official, green).colourDistance).toBeGreaterThan(COLOUR_MAX);
  });

  it("reads a page's main and gallery images", () => {
    const html = `<meta property="og:image" content="/img/main.jpg"><img src="data:image/gif;base64,AA"><img data-src="https://cdn.fixture-shop.example/a.jpg?x=1&amp;y=2"><img src="/s.jpg" srcset="/s.jpg 300w, /l.jpg 1200w">`;
    expect(pageImageUrls(html, "https://fixture-shop.example/p")).toEqual([
      "https://fixture-shop.example/img/main.jpg",
      "https://cdn.fixture-shop.example/a.jpg?x=1&y=2",
      "https://fixture-shop.example/s.jpg",
      "https://fixture-shop.example/l.jpg",
    ]);
  });
});

describe("photo findings are scored on the verified match", () => {
  const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Brand", domainTokens: ["fixturebrand"], officialDomains: ["fixturebrand.example"] });
  const cand = (photoCheck?: Candidate["photoCheck"], registeredAt = "2026-10-01T00:00:00Z"): Candidate => ({
    id: "x", brandId: brand.id, url: "https://fixture-other.example/p", normalizedUrl: "https://fixture-other.example/p", host: "fixture-other.example", registrableDomain: "fixture-other.example",
    firstSeen: "", lastSeen: "", retrieval: "retrieved", photoCheck,
    provenance: [{ source: "dataforseo_search_by_image", query: "https://fixturebrand.example/photo.jpg", at: "" }],
    domain: { resolves: true, a: ["203.0.113.5"], mx: true, registeredAt },
    page: { finalUrl: "https://fixture-other.example/p", httpStatus: 200, redirectChain: [], bytes: 1000, contentHash: "", brandMentions: 0, officialLinks: 0, shopSignals: ["add to cart", "checkout"], discountSignals: [], parkedSignals: [], inactiveSignals: [], otherBrandsHint: 0, prices: [], imageUrls: ["https://fixture-other.example/p.jpg"] },
  });
  const now = Date.parse("2026-12-03T00:00:00Z");

  it("a similar picture is not copied content", () => {
    const a = assessDomainCandidate(cand({ matched: false, bestDistance: 30, compared: 8, checkedAt: "" }), brand, now);
    expect(a.category).toBe("unrelated_business");
    expect(a.score).toBeLessThan(30);
  });

  it("an unchecked page stays below review; a verified match is copied content", () => {
    expect(assessDomainCandidate(cand(), brand, now).score).toBeLessThan(30);
    const hit = assessDomainCandidate(cand({ matched: true, bestDistance: 2, compared: 3, checkedAt: "" }), brand, now);
    expect(hit.category).toBe("suspected_copied_content");
    expect(hit.score).toBeGreaterThanOrEqual(30);
  });

  it("a long-established site with the photo scores lower", () => {
    const young = assessDomainCandidate(cand({ matched: true, bestDistance: 2, compared: 3, checkedAt: "" }), brand, now).score;
    const old = assessDomainCandidate(cand({ matched: true, bestDistance: 2, compared: 3, checkedAt: "" }, "1996-01-01T00:00:00Z"), brand, now).score;
    expect(old).toBeLessThan(young);
  });
});

describe("brand name typed as a web address", () => {
  it("uses the site's name for searches and lookalike domains", () => {
    expect(nameFromWebAddress("https://fixturebrand.example")).toBe("Fixturebrand");
    expect(nameFromWebAddress("www.fixture-brand.example/nl")).toBe("Fixture-brand");
    expect(nameFromWebAddress("Fixture Brand")).toBeUndefined();
    const p = brandProfile({ id: "b", name: "https://fixturebrand.example", domain_tokens: ["httpsfixturebrandexample"], aliases: [], official_domains: ["fixturebrand.example"], authorized_domains: [], keywords: [], category_terms: [], countries: ["NL"], products: [] });
    expect(p.name).toBe("Fixturebrand");
    expect(p.domainTokens).toEqual(["fixturebrand"]);
  });
});

describe("branded listings on cross-border marketplaces", async () => {
  const { assessListing } = await import("../src/discovery/score");
  const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Brand", domainTokens: ["fixturebrand"], officialDomains: ["fixturebrand.example"], products: [{ name: "Abaya", price: 90 }] });
  const listing = (domain: string, source: "dataforseo_google_organic" | "dataforseo_search_by_image", price?: number): Candidate => ({
    id: domain, brandId: brand.id, url: `https://www.${domain}/product-detail/fixture_1.html`, normalizedUrl: `https://www.${domain}/product-detail/fixture_1.html`, host: `www.${domain}`, registrableDomain: domain,
    firstSeen: "", lastSeen: "", retrieval: "discovered", title: "Fixture Brand abaya wholesale", price, currency: "USD",
    provenance: [{ source, query: source === "dataforseo_search_by_image" ? "https://fixturebrand.example/abaya.jpg" : 'site:alibaba.com "Fixture Brand"', at: "" }],
  });

  it("puts a branded Alibaba listing well into the review queue, higher with the official photo or a far lower price", () => {
    const base = assessListing(listing("alibaba.com", "dataforseo_google_organic"), brand).score;
    expect(base).toBeGreaterThanOrEqual(45);
    const photo = { ...listing("alibaba.com", "dataforseo_search_by_image"), photoCheck: { matched: true, verdict: "near_duplicate" as const, compared: 2, checkedAt: "" } };
    expect(assessListing(photo, brand).score).toBeGreaterThan(base);
    // Found by image search but not verified: no extra points.
    expect(assessListing(listing("alibaba.com", "dataforseo_search_by_image"), brand).score).toBe(base);
    expect(assessListing(listing("alibaba.com", "dataforseo_google_organic", 12), brand).score).toBeGreaterThan(base);
  });

  it("a branded listing on an ordinary marketplace stays lower", () => {
    expect(assessListing(listing("bol.com", "dataforseo_google_organic"), brand).score).toBeLessThan(30);
  });
});

describe("brand name typo warning", async () => {
  const { brandNameTypo } = await import("../src/discovery/relevance");
  const mk = (name: string, officialDomains: string[]) => BrandProfileSchema.parse({ id: "fixture-x", name, domainTokens: ["fixturex"], officialDomains });
  it("flags a name one or two letters off its own domain, not a different or matching name", () => {
    expect(brandNameTypo(mk("Fixture Mauntain", ["fixturemountain.example"]))).toBe("fixturemountain");
    expect(brandNameTypo(mk("Fixture Mountain", ["fixturemountain.example"]))).toBeUndefined();
    expect(brandNameTypo(mk("Fixture Mountain", ["www.fixture-mountain.example"]))).toBeUndefined();
    expect(brandNameTypo(mk("Totally Other", ["fixturemountain.example"]))).toBeUndefined();
  });
});
