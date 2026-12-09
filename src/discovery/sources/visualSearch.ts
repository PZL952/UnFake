import type { Budget } from "../budget";
import { getJson, sleep } from "../net";
import { imageBytes } from "../photoMatch";
import type { SourceId } from "../types";

/**
 * Reverse image search with official product photos, beside DataForSEO's Google image search:
 *
 * - Google Cloud Vision WEB_DETECTION (official Google API, docs: cloud.google.com/vision/docs/detecting-web).
 *   Four result types, kept apart: pages with matching images (each with full/partial matches), full matching
 *   images, partial matching images and visually similar images. Full matches are the strongest copy lead.
 * - SerpApi Google Lens, type=exact_matches (docs: serpapi.com/google-lens-api). One call returns up to ~400 pages
 *   that show the same image, with Google's thumbnail of it; no pagination. type=products was discontinued by
 *   SerpApi (400 "discontinued", 2026-12-08) and is not used. Dependency risk: SerpApi scrapes Google; Google sued
 *   SerpApi in Dec 2025 (blog.google/technology/safety-security/serpapi-lawsuit). If the service stops, scans continue
 *   without it (errors are recorded, never fatal).
 *
 * Every hit is discovery only: a match type from a provider is never treated as proof. Pages and images are verified
 * by our own photo check (photoMatch) before they earn points. Keys stay server-side (env), never in saved output.
 */

export type VisualMatch = "page_full" | "page_partial" | "page" | "full_image" | "partial_image" | "similar_image" | "exact";

export interface VisualHit {
  source: SourceId;
  /** The official photo searched with. */
  query: string;
  /** Page that shows the image (for *_image results: the image host's home page). */
  url: string;
  match: VisualMatch;
  title?: string;
  /** The matching image as the provider returned it (Lens thumbnail, Vision image URL). */
  imageUrl?: string;
  seller?: string;
  price?: number;
  currency?: string;
}

export const visionConfigured = () => Boolean(process.env.GOOGLE_VISION_API_KEY) && process.env.VISION_SEARCH !== "0";
export const lensConfigured = () => Boolean(process.env.SERPAPI_KEY) && process.env.LENS_SEARCH !== "0";

/** USD per image: Vision web detection $3.50 / 1,000 after 1,000 free a month; Lens at SerpApi Starter, $25 / 1,000. */
export const VISION_USD = Number(process.env.VISION_USD_PER_IMAGE ?? 0.0035);
export const LENS_USD = Number(process.env.LENS_USD_PER_SEARCH ?? 0.025);

/** Image hosts that serve many sites: a match there says nothing about who uses the image. */
const SHARED_IMAGE_HOSTS = /(^|\.)(shopify\.com|shopifycdn\.com|cloudfront\.net|cloudinary\.com|imgix\.net|googleusercontent\.com|gstatic\.com|amazonaws\.com|akamaized\.net|wixstatic\.com|squarespace-cdn\.com|ytimg\.com|fbcdn\.net|cdninstagram\.com|pinimg\.com|alicdn\.com|ebayimg\.com|media-amazon\.com|ssl-images-amazon\.com|bol\.com|staticflickr\.com|wp\.com)$/i;

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return "";
  }
};

interface VisionPage {
  url?: string;
  pageTitle?: string;
  fullMatchingImages?: { url?: string }[];
  partialMatchingImages?: { url?: string }[];
}
interface VisionWeb {
  pagesWithMatchingImages?: VisionPage[];
  fullMatchingImages?: { url?: string }[];
  partialMatchingImages?: { url?: string }[];
  visuallySimilarImages?: { url?: string }[];
}

export interface VisionResult {
  hits: VisualHit[];
  counts: Record<"pages" | "fullImages" | "partialImages" | "similarImages", number>;
}

/**
 * Cloud Vision web detection of one official photo. The photo's bytes are sent (fetched via safeFetch), so Google
 * does not need to reach the brand's site. Throws on a provider error (recorded by the caller).
 */
export async function visionWebDetection(image: string, budget: Budget, opts: { maxResults?: number; similarMax?: number } = {}): Promise<VisionResult> {
  const key = process.env.GOOGLE_VISION_API_KEY;
  if (!key) throw new Error("GOOGLE_VISION_API_KEY missing");
  const bytes = await imageBytes(image, budget);
  if (!bytes) throw new Error("official photo could not be read");
  budget.spend("google_vision", "paid", VISION_USD);
  const body = JSON.stringify({
    requests: [{ image: { content: Buffer.from(bytes).toString("base64") }, features: [{ type: "WEB_DETECTION", maxResults: opts.maxResults ?? 50 }] }],
  });
  let res = await getJson<{ responses?: { webDetection?: VisionWeb; error?: { message?: string } }[]; error?: { message?: string } }>(
    "https://vision.googleapis.com/v1/images:annotate",
    { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body, timeoutMs: 30000 },
  );
  if (res.status === 429 || res.status >= 500) {
    await sleep(2000);
    res = await getJson("https://vision.googleapis.com/v1/images:annotate", { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body, timeoutMs: 30000 });
  }
  const r = res.json?.responses?.[0];
  if (res.status !== 200 || !r || r.error) throw new Error(`vision ${res.status}: ${(r?.error?.message ?? res.json?.error?.message ?? "no response").slice(0, 200)}`);
  return parseVision(image, r.webDetection ?? {}, opts.similarMax ?? 10);
}

/** Vision result types kept apart: pages first; image-only matches become the image host's home page. */
export function parseVision(image: string, web: VisionWeb, similarMax = 10): VisionResult {
  const hits: VisualHit[] = [];
  const pageHosts = new Set<string>();
  for (const p of web.pagesWithMatchingImages ?? []) {
    if (!p.url || !/^https?:\/\//i.test(p.url)) continue;
    const full = p.fullMatchingImages?.[0]?.url;
    const part = p.partialMatchingImages?.[0]?.url;
    pageHosts.add(hostOf(p.url));
    hits.push({ source: "gcv_web_detection", query: image, url: p.url, match: full ? "page_full" : part ? "page_partial" : "page", title: p.pageTitle?.replace(/<[^>]+>/g, "").slice(0, 300), imageUrl: full ?? part });
  }
  const images = (list: { url?: string }[] | undefined, match: VisualMatch, max: number) => {
    for (const i of (list ?? []).slice(0, max)) {
      const h = hostOf(i.url ?? "");
      if (!h || !/^https?:\/\//i.test(i.url ?? "") || pageHosts.has(h) || SHARED_IMAGE_HOSTS.test(h)) continue;
      pageHosts.add(h);
      hits.push({ source: "gcv_web_detection", query: image, url: `https://${h}/`, match, imageUrl: i.url });
    }
  };
  images(web.fullMatchingImages, "full_image", 50);
  images(web.partialMatchingImages, "partial_image", 50);
  images(web.visuallySimilarImages, "similar_image", similarMax);
  return {
    hits,
    counts: {
      pages: web.pagesWithMatchingImages?.length ?? 0,
      fullImages: web.fullMatchingImages?.length ?? 0,
      partialImages: web.partialMatchingImages?.length ?? 0,
      similarImages: web.visuallySimilarImages?.length ?? 0,
    },
  };
}

interface LensExact {
  position?: number;
  title?: string;
  source?: string;
  link?: string;
  thumbnail?: string;
  image?: string;
  price?: string;
  extracted_price?: number;
}

/** Google Lens exact matches for one official photo (SerpApi). At most `maxHits`, in Google's order. */
export async function lensExactMatches(image: string, budget: Budget, opts: { maxHits?: number; country?: string; language?: string } = {}): Promise<VisualHit[]> {
  const key = process.env.SERPAPI_KEY;
  if (!key) throw new Error("SERPAPI_KEY missing");
  budget.spend("serpapi_lens", "paid", LENS_USD);
  const params = new URLSearchParams({ engine: "google_lens", url: image, type: "exact_matches", hl: opts.language ?? "nl", country: (opts.country ?? "nl").toLowerCase(), api_key: key });
  const url = `https://serpapi.com/search.json?${params}`;
  let res = await getJson<{ exact_matches?: LensExact[]; error?: string }>(url, { timeoutMs: 60000 });
  if (res.status === 429 || res.status >= 500) {
    await sleep(3000);
    res = await getJson(url, { timeoutMs: 60000 });
  }
  // "Google Lens hasn't returned any results" is an empty result, not a failure.
  if (res.json?.error && /hasn't returned any results/i.test(res.json.error)) return [];
  if (res.status !== 200 || !res.json || res.json.error) throw new Error(`lens ${res.status}: ${(res.json?.error ?? "no response").slice(0, 200)}`);
  return parseLens(image, res.json.exact_matches ?? [], opts.maxHits ?? 60);
}

export function parseLens(image: string, list: LensExact[], maxHits = 60): VisualHit[] {
  const seen = new Set<string>();
  const out: VisualHit[] = [];
  for (const m of list) {
    if (!m.link || !/^https?:\/\//i.test(m.link) || seen.has(m.link)) continue;
    seen.add(m.link);
    out.push({
      source: "serpapi_lens",
      query: image,
      url: m.link,
      match: "exact",
      title: m.title?.slice(0, 300),
      imageUrl: m.image ?? m.thumbnail,
      seller: m.source,
      price: typeof m.extracted_price === "number" ? m.extracted_price : undefined,
      currency: m.price?.includes("€") ? "EUR" : m.price?.includes("$") ? "USD" : m.price?.includes("£") ? "GBP" : undefined,
    });
    if (out.length >= maxHits) break;
  }
  return out;
}
