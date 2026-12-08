/**
 * Does a page really show the brand's photo? Google image search is a discovery tool: it also returns pages with
 * visually similar pictures (other products on a white background, the same kind of furniture). A page only counts
 * as showing the brand's photo when a deterministic comparison finds the same picture:
 *
 *   exact_file      the same bytes (SHA-256)
 *   near_duplicate  resized, recompressed or lightly edited: difference hash AND DCT perceptual hash both close
 *   modified_copy   the same picture mirrored, cropped or with borders added (same two hashes on that variant)
 *   no_copy         images compared, none is the photo (a similar or different product, or unrelated)
 *   unverifiable    no image could be read (blocked, login wall, not an image)
 *
 * Distances are bits of 64, not probabilities. Thresholds come from the measured evaluation in
 * docs/benchmark/IMAGE_EVAL.md (calibration set; reported on a separate holdout set).
 * Images are untrusted: fetched via safeFetch with byte/time caps and decoded by sharp with a pixel limit.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import type { Budget } from "./budget";
import { safeFetch } from "./safeFetch";

/** Legacy single-hash rule (dHash only, PR #51); kept for the evaluation's "before" column. */
export const SAME_PHOTO_MAX_DISTANCE = 10;
/** Both hashes must be at or below these (of 64 bits) for the same picture. Calibrated: see IMAGE_EVAL.md. */
export const MATCH_MAX_DHASH = 12;
export const MATCH_MAX_PHASH = 12;

export type PhotoVerdict = "exact_file" | "near_duplicate" | "modified_copy" | "no_copy" | "unverifiable";
/** Verdicts that are evidence of the photo being used. */
export const COPY_VERDICTS: PhotoVerdict[] = ["exact_file", "near_duplicate", "modified_copy"];

interface HashPair {
  d: bigint;
  p: bigint;
}

/** Hashes of one image: full picture, mirrored, and crops (for crops/borders added by a copier). JSON-unsafe (bigint). */
export interface ImageFingerprint {
  sha256: string;
  width: number;
  height: number;
  full: HashPair;
  mirrored: HashPair;
  /** Centre and corner crops of the picture. */
  crops: HashPair[];
}

const MAX_PIXELS = 40_000_000;

/** Grey 9x8 → 64-bit difference hash. */
function dFromGrey(px: Buffer): bigint {
  let h = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h = (h << 1n) | ((px[y * 9 + x] as number) > (px[y * 9 + x + 1] as number) ? 1n : 0n);
  return h;
}

const N = 32;
const COS = Array.from({ length: N }, (_, k) => Array.from({ length: N }, (_, n) => Math.cos(((2 * n + 1) * k * Math.PI) / (2 * N))));

/** Grey 32x32 → 64-bit DCT perceptual hash (8x8 lowest frequencies without the DC term, against their median). */
function pFromGrey(px: Buffer): bigint {
  const rows: number[][] = [];
  for (let y = 0; y < N; y++) {
    const r: number[] = [];
    for (let k = 0; k < 8; k++) {
      let s = 0;
      for (let x = 0; x < N; x++) s += (px[y * N + x] as number) * (COS[k]?.[x] as number);
      r.push(s);
    }
    rows.push(r);
  }
  const coef: number[] = [];
  for (let k = 0; k < 8; k++)
    for (let j = 0; j < 8; j++) {
      let s = 0;
      for (let y = 0; y < N; y++) s += (rows[y]?.[j] as number) * (COS[k]?.[y] as number);
      coef.push(s);
    }
  const ac = coef.slice(1);
  const median = [...ac].sort((a, b) => a - b)[Math.floor(ac.length / 2)] as number;
  let h = 0n;
  for (const c of coef) h = (h << 1n) | (c > median ? 1n : 0n);
  return h;
}

async function pair(img: ReturnType<typeof sharp>): Promise<HashPair> {
  const [d9, p32] = await Promise.all([
    img.clone().resize(9, 8, { fit: "fill" }).raw().toBuffer(),
    img.clone().resize(N, N, { fit: "fill" }).raw().toBuffer(),
  ]);
  return { d: dFromGrey(d9), p: pFromGrey(p32) };
}

/** Fingerprint of image bytes, or undefined if the bytes are not a decodable raster image. */
export async function fingerprint(bytes: Uint8Array): Promise<ImageFingerprint | undefined> {
  try {
    // Normalise once: flatten transparency on white, grey, at most 512 px; every hash is taken from this.
    const { data, info } = await sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" })
      .rotate()
      .flatten({ background: "#ffffff" })
      .grayscale()
      .resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.width < 16 || info.height < 16) return undefined;
    const base = () => sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } });
    const crop = (fx: number, fy: number, fw: number, fh: number) =>
      base().extract({ left: Math.floor(info.width * fx), top: Math.floor(info.height * fy), width: Math.max(8, Math.floor(info.width * fw)), height: Math.max(8, Math.floor(info.height * fh)) });
    const [full, mirrored, ...crops] = await Promise.all([
      pair(base()),
      pair(base().flop()),
      pair(crop(0.075, 0.075, 0.85, 0.85)),
      pair(crop(0.15, 0.15, 0.7, 0.7)),
      pair(crop(0, 0, 0.8, 0.8)),
      pair(crop(0.2, 0, 0.8, 0.8)),
      pair(crop(0, 0.2, 0.8, 0.8)),
      pair(crop(0.2, 0.2, 0.8, 0.8)),
    ]);
    return { sha256: createHash("sha256").update(bytes).digest("hex"), width: info.width, height: info.height, full: full as HashPair, mirrored: mirrored as HashPair, crops };
  } catch {
    return undefined;
  }
}

/** 64-bit difference hash of image bytes (legacy single hash), or undefined if not a decodable image. */
export async function dHash(bytes: Uint8Array): Promise<bigint | undefined> {
  try {
    const px = await sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" }).flatten({ background: "#ffffff" }).grayscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
    return dFromGrey(px);
  } catch {
    return undefined;
  }
}

export function hamming(a: bigint, b: bigint): number {
  let x = a ^ b;
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

export interface ImageComparison {
  verdict: Exclude<PhotoVerdict, "unverifiable">;
  /** Which variant matched: full picture, mirrored, or a crop on either side. */
  via?: "file" | "full" | "mirrored" | "crop";
  /** dHash and pHash distances (bits of 64) of the closest variant. */
  dDistance: number;
  pDistance: number;
}

const close = (a: HashPair, b: HashPair, t: { d: number; p: number }) => hamming(a.d, b.d) <= t.d && hamming(a.p, b.p) <= t.p;

/** Compare a candidate image with the official one. Thresholds can be overridden for the evaluation. */
export function compareImages(official: ImageFingerprint, candidate: ImageFingerprint, t = { d: MATCH_MAX_DHASH, p: MATCH_MAX_PHASH }): ImageComparison {
  const dist = (a: HashPair, b: HashPair) => ({ dDistance: hamming(a.d, b.d), pDistance: hamming(a.p, b.p) });
  if (official.sha256 === candidate.sha256) return { verdict: "exact_file", via: "file", dDistance: 0, pDistance: 0 };
  if (close(official.full, candidate.full, t)) return { verdict: "near_duplicate", via: "full", ...dist(official.full, candidate.full) };
  if (close(official.mirrored, candidate.full, t)) return { verdict: "modified_copy", via: "mirrored", ...dist(official.mirrored, candidate.full) };
  // The candidate is a crop of the official photo, or the official photo with borders/padding added.
  for (const c of official.crops) if (close(c, candidate.full, t)) return { verdict: "modified_copy", via: "crop", ...dist(c, candidate.full) };
  for (const c of candidate.crops) if (close(official.full, c, t)) return { verdict: "modified_copy", via: "crop", ...dist(official.full, c) };
  return { verdict: "no_copy", ...dist(official.full, candidate.full) };
}

/** Closest-variant score (sum of both distances) of a comparison, for picking the best image on a page. */
export const comparisonScore = (c: ImageComparison) => c.dDistance + c.pDistance;

/** Fingerprint of the image at a URL (free request; undefined when unreachable, blocked or not an image). */
export async function fingerprintUrl(url: string, budget: Budget): Promise<ImageFingerprint | undefined> {
  try {
    const res = await safeFetch(url, budget, { binary: true, maxBytes: 6_000_000, timeoutMs: 8000, maxRedirects: 3 });
    if (!res.ok || res.truncated || !res.data?.length || !/^image\//i.test(res.contentType)) return undefined;
    return await fingerprint(res.data);
  } catch {
    return undefined;
  }
}

/** dHash of the image at a URL (free request; undefined when unreachable, blocked or not an image). */
export async function hashUrl(url: string, budget: Budget): Promise<bigint | undefined> {
  return (await fingerprintUrl(url, budget))?.full.d;
}

/** Result of comparing a page's images with one official photo. Observed facts plus a deterministic verdict. */
export interface PhotoCheck {
  /** True when one of the page's images is the official photo (verdict exact_file, near_duplicate or modified_copy). */
  matched: boolean;
  verdict?: PhotoVerdict;
  /** How the match was made (full picture, mirrored, crop, identical file). */
  via?: ImageComparison["via"];
  /** The official photo compared. */
  officialImage?: string;
  /** dHash distance of the closest image (0 = identical, 64 = opposite); absent if no page image could be read. */
  bestDistance?: number;
  /** pHash distance of the closest image. */
  bestPDistance?: number;
  /** Page image that matched best. */
  bestImage?: string;
  /** Page images that could be read and compared. */
  compared: number;
  /** Where the page images came from: the inspected page, or a light fetch for this check. */
  source?: "inspection" | "photo_check";
  checkedAt: string;
}

const SKIP_IMAGE = /\.svg(\?|$)|logo|icon|sprite|favicon|placeholder|pixel|spacer|badge|payment|flag/i;

/** Compare up to `maxImages` images of a page with the official photo's fingerprint. */
export async function checkPagePhoto(
  official: ImageFingerprint,
  pageImages: string[],
  budget: Budget,
  opts: { maxImages?: number; fingerprint?: (url: string) => Promise<ImageFingerprint | undefined>; officialImage?: string } = {},
): Promise<PhotoCheck> {
  const fp = opts.fingerprint ?? ((u: string) => fingerprintUrl(u, budget));
  let best: { c: ImageComparison; url: string } | undefined;
  let compared = 0;
  for (const url of [...new Set(pageImages)].filter((u) => /^https?:\/\//i.test(u) && !SKIP_IMAGE.test(u)).slice(0, opts.maxImages ?? 16)) {
    const f = await fp(url);
    if (!f) continue;
    compared++;
    const c = compareImages(official, f);
    const better = !best || (COPY_VERDICTS.includes(c.verdict) && !COPY_VERDICTS.includes(best.c.verdict)) || (COPY_VERDICTS.includes(c.verdict) === COPY_VERDICTS.includes(best.c.verdict) && comparisonScore(c) < comparisonScore(best.c));
    if (better) best = { c, url };
    if (c.verdict === "exact_file") break;
  }
  const verdict: PhotoVerdict = best ? best.c.verdict : "unverifiable";
  return {
    matched: COPY_VERDICTS.includes(verdict),
    verdict,
    via: best?.c.via,
    officialImage: opts.officialImage,
    bestDistance: best?.c.dDistance,
    bestPDistance: best?.c.pDistance,
    bestImage: best?.url,
    compared,
    checkedAt: new Date().toISOString(),
  };
}

/** Image URLs on a page: og:image / twitter:image first (the main picture), then <img> src, data-src and srcset. */
export function pageImageUrls(html: string, base: string, max = 40): string[] {
  const out: string[] = [];
  const add = (raw: string | undefined) => {
    if (!raw) return;
    try {
      const u = new URL(raw.trim().replace(/&amp;/g, "&"), base).toString();
      if (/^https?:/i.test(u) && !out.includes(u)) out.push(u);
    } catch {
      /* not a URL */
    }
  };
  for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["'][^>]*content=["']([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    add(tag.match(/\s(?:data-src|data-original|src)=["']([^"']+)["']/i)?.[1]);
    // The largest srcset entry is the closest to the original photo.
    const srcset = tag.match(/\ssrcset=["']([^"']+)["']/i)?.[1];
    if (srcset) add(srcset.split(",").map((s) => s.trim().split(/\s+/)[0]).filter(Boolean).pop());
  }
  return out.filter((u) => !/^data:/i.test(u)).slice(0, max);
}

/**
 * One light fetch of a page (a marketplace listing, social post or a page not inspected in this scan) for its image
 * URLs. Undefined when the page cannot be read (blocked, login wall, error): never retried with tricks.
 */
export async function fetchPageImages(url: string, budget: Budget): Promise<string[] | undefined> {
  try {
    const res = await safeFetch(url, budget, { maxBytes: 2_000_000, timeoutMs: 10000 });
    if (res.status >= 400 || !res.body) return undefined;
    if (/just a moment\.\.\.|verifying your connection|attention required|checking your browser|log in to continue|login_required|captcha/i.test(res.body.slice(0, 8000))) return undefined;
    return pageImageUrls(res.body, res.finalUrl);
  } catch {
    return undefined;
  }
}
