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
import { SSCD_MIN, sscdEmbedding, sscdEnabled, sscdSimilarity } from "./sscd";

/** Legacy single-hash rule (dHash only, PR #51); kept for the evaluation's "before" column. */
export const SAME_PHOTO_MAX_DISTANCE = 10;
/** Both hashes must be at or below these (of 64 bits) for the same picture. Calibrated: see IMAGE_EVAL.md. */
export const MATCH_MAX_DHASH = 12;
export const MATCH_MAX_PHASH = 14;
/**
 * Stricter limits for a crop or border match: ~200 crop windows per official photo are tried, so a loose limit lets a
 * different photo of the same product match somewhere (seen on real Little Dutch pages, 2026-12-08).
 */
export const MATCH_CROP_MAX = { d: 8, p: 10 };

/** Pictures whose uniform border is at least this share of the area are "plain"; they get the stricter limits. */
export const PLAIN_BORDER = 0.5;
export const PLAIN_MAX = { d: 6, p: 8 };
/**
 * Hashes are grey: the same render in another colour (a brand's colour variants) hashes alike. A hash match whose
 * object colours differ by more than this (see colourDistance) is not the same photo. Calibrated on 1,572 labelled
 * real Lens/Vision pairs (docs/benchmark/VISUAL_BENCH.md): calibration false matches 14 -> 4, true matches -1.5%.
 */
export const COLOUR_MAX = 25;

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
  /** The picture without a uniform border (product photos on plain backgrounds), when it has one. */
  trimmed?: HashPair;
  /** Share of the picture that is uniform border (0-1): a small object on white carries little detail to compare. */
  border: number;
  /** Centre and corner crops of the picture (for a candidate that adds borders or padding around the photo). */
  crops: HashPair[];
  /** Official photos only: crops at several scales and positions, plain and mirrored (a copier's crop). */
  windows: HashPair[];
  /** 4x4 RGB means (48 values) of the object without its plain border; absent when the colours could not be read. */
  colour?: number[];
}

const MAX_PIXELS = 40_000_000;

/** Grey 9x8 → 64-bit difference hash. */
function dFromGrey(px: ArrayLike<number>): bigint {
  let h = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h = (h << 1n) | ((px[y * 9 + x] as number) > (px[y * 9 + x + 1] as number) ? 1n : 0n);
  return h;
}

const N = 32;
const COS = Array.from({ length: N }, (_, k) => Array.from({ length: N }, (_, n) => Math.cos(((2 * n + 1) * k * Math.PI) / (2 * N))));

/** Grey 32x32 → 64-bit DCT perceptual hash (8x8 lowest frequencies, against the median of the non-DC terms). */
function pFromGrey(px: ArrayLike<number>): bigint {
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

/** A grey picture (one byte per pixel). */
interface Grey {
  data: Uint8Array;
  width: number;
  height: number;
}

/**
 * Box-average a region of a grey picture to a gw x gh grid (all hashes use this one resampler, so a window cut from a
 * picture and the same region saved as its own picture hash alike). Integral image for speed.
 */
function grid(sum: Float64Array, g: Grey, x0: number, y0: number, w: number, h: number, gw: number, gh: number, mirror: boolean): Float64Array {
  const W = g.width + 1;
  const out = new Float64Array(gw * gh);
  const at = (x: number, y: number) => sum[y * W + x] as number;
  for (let j = 0; j < gh; j++) {
    const ya = Math.floor(y0 + (j * h) / gh);
    const yb = Math.max(ya + 1, Math.floor(y0 + ((j + 1) * h) / gh));
    for (let i = 0; i < gw; i++) {
      const xa = Math.floor(x0 + (i * w) / gw);
      const xb = Math.max(xa + 1, Math.floor(x0 + ((i + 1) * w) / gw));
      const v = (at(xb, yb) - at(xa, yb) - at(xb, ya) + at(xa, ya)) / ((xb - xa) * (yb - ya));
      out[j * gw + (mirror ? gw - 1 - i : i)] = v;
    }
  }
  return out;
}

function integral(g: Grey): Float64Array {
  const W = g.width + 1;
  const sum = new Float64Array(W * (g.height + 1));
  for (let y = 0; y < g.height; y++) {
    let row = 0;
    for (let x = 0; x < g.width; x++) {
      row += g.data[y * g.width + x] as number;
      sum[(y + 1) * W + x + 1] = (sum[y * W + x + 1] as number) + row;
    }
  }
  return sum;
}

function regionPair(sum: Float64Array, g: Grey, x0: number, y0: number, w: number, h: number, mirror = false): HashPair {
  return { d: dFromGrey(grid(sum, g, x0, y0, w, h, 9, 8, mirror)), p: pFromGrey(grid(sum, g, x0, y0, w, h, N, N, mirror)) };
}

/** Window scales and positions searched for a crop of the official photo (computed for official photos only). */
const WINDOW_SCALES = [0.6, 0.7, 0.8, 0.9];
const WINDOW_STEPS = 4;

/**
 * Fingerprint of image bytes, or undefined if the bytes are not a decodable raster image. With `windows` (official
 * photos), also hashes of crops at several scales and positions, plain and mirrored, so a copier's crop is found.
 */
export async function fingerprint(bytes: Uint8Array, opts: { windows?: boolean } = {}): Promise<ImageFingerprint | undefined> {
  try {
    // Normalise once: orientation, transparency on white, grey, at most 512 px; every hash comes from this picture.
    const { data, info } = await sharp(bytes, { limitInputPixels: MAX_PIXELS, failOn: "error" })
      .rotate()
      .flatten({ background: "#ffffff" })
      .grayscale()
      .resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.width < 16 || info.height < 16) return undefined;
    const g: Grey = { data: new Uint8Array(data.buffer, data.byteOffset, info.width * info.height), width: info.width, height: info.height };
    const sum = integral(g);
    const { width: W, height: H } = g;
    // Borders added or removed (product on a plain background): the picture without its uniform border.
    let trimmed: HashPair | undefined;
    let border = 0;
    try {
      const t = await sharp(data, { raw: { width: W, height: H, channels: 1 } }).trim({ threshold: 12 }).raw().toBuffer({ resolveWithObject: true });
      if (t.info.width >= 16 && t.info.height >= 16 && (t.info.width < W || t.info.height < H)) {
        const tg: Grey = { data: new Uint8Array(t.data.buffer, t.data.byteOffset, t.info.width * t.info.height), width: t.info.width, height: t.info.height };
        trimmed = regionPair(integral(tg), tg, 0, 0, tg.width, tg.height);
        border = 1 - (tg.width * tg.height) / (W * H);
      }
    } catch {
      /* nothing to trim */
    }
    const crops = [
      [0.075, 0.075, 0.85, 0.85],
      [0.15, 0.15, 0.7, 0.7],
      [0, 0, 0.8, 0.8],
      [0.2, 0, 0.8, 0.8],
      [0, 0.2, 0.8, 0.8],
      [0.2, 0.2, 0.8, 0.8],
    ].map(([x, y, w, h]) => regionPair(sum, g, (x as number) * W, (y as number) * H, (w as number) * W, (h as number) * H));
    const windows: HashPair[] = [];
    if (opts.windows)
      for (const s of WINDOW_SCALES)
        for (let iy = 0; iy <= WINDOW_STEPS; iy++)
          for (let ix = 0; ix <= WINDOW_STEPS; ix++) {
            const w = W * s;
            const h = H * s;
            const x = ((W - w) * ix) / WINDOW_STEPS;
            const y = ((H - h) * iy) / WINDOW_STEPS;
            windows.push(regionPair(sum, g, x, y, w, h), regionPair(sum, g, x, y, w, h, true));
          }
    return {
      colour: await colourGrid(bytes),
      sha256: createHash("sha256").update(bytes).digest("hex"),
      width: W,
      height: H,
      full: regionPair(sum, g, 0, 0, W, H),
      mirrored: regionPair(sum, g, 0, 0, W, H, true),
      trimmed,
      border,
      crops,
      windows,
    };
  } catch {
    return undefined;
  }
}

/** 4x4 RGB grid of the picture's object (plain border trimmed), for telling colour variants of one render apart. */
async function colourGrid(bytes: Uint8Array): Promise<number[] | undefined> {
  try {
    const flat = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).rotate().flatten({ background: "#ffffff" }).resize(256, 256, { fit: "inside" }).png().toBuffer();
    let obj = flat;
    try {
      obj = await sharp(flat).trim({ threshold: 12 }).png().toBuffer();
    } catch {
      /* nothing to trim */
    }
    const { data } = await sharp(obj).resize(4, 4, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    return Array.from(data);
  } catch {
    return undefined;
  }
}

/**
 * RMS difference (0-255) of two colour grids after sorting each grid's 16 cells by brightness, so a crop or shifted
 * copy (cells in other places) still compares alike while another colour does not. Undefined when either is missing.
 */
export function colourDistance(a?: number[], b?: number[]): number | undefined {
  if (!a || !b || a.length !== 48 || b.length !== 48) return undefined;
  const sorted = (c: number[]) =>
    Array.from({ length: 16 }, (_, i) => c.slice(i * 3, i * 3 + 3))
      .sort((x, y) => (x[0] as number) + (x[1] as number) + (x[2] as number) - (y[0] as number) - (y[1] as number) - (y[2] as number))
      .flat();
  const sa = sorted(a);
  const sb = sorted(b);
  return Math.sqrt(sa.reduce((s, x, i) => s + (x - (sb[i] as number)) ** 2, 0) / sa.length);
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
  via?: "file" | "full" | "mirrored" | "crop" | "sscd";
  /** dHash and pHash distances (bits of 64) of the closest variant. */
  dDistance: number;
  pDistance: number;
  /** Colour difference of the two objects (see COLOUR_MAX), when both could be read. */
  colourDistance?: number;
  /** SSCD copy-detection similarity (0-1), when the second stage ran. */
  sscd?: number;
}

const close = (a: HashPair, b: HashPair, t: { d: number; p: number }) => hamming(a.d, b.d) <= t.d && hamming(a.p, b.p) <= t.p;

/** Compare a candidate image with the official one. Thresholds can be overridden for the evaluation. */
export function compareImages(official: ImageFingerprint, candidate: ImageFingerprint, limits = { d: MATCH_MAX_DHASH, p: MATCH_MAX_PHASH }): ImageComparison {
  const c = compareHashes(official, candidate, limits);
  if (c.verdict === "no_copy" || c.verdict === "exact_file") return c;
  const colour = colourDistance(official.colour, candidate.colour);
  if (colour !== undefined && colour > COLOUR_MAX) return { verdict: "no_copy", dDistance: c.dDistance, pDistance: c.pDistance, colourDistance: Math.round(colour) };
  return colour === undefined ? c : { ...c, colourDistance: Math.round(colour) };
}

function compareHashes(official: ImageFingerprint, candidate: ImageFingerprint, limits: { d: number; p: number }): ImageComparison {
  // A small object on a large plain background (most of the picture is border) carries little detail: two different
  // products photographed the same way hash alike, so such pictures must match more closely.
  const plain = Math.max(official.border, candidate.border) >= PLAIN_BORDER;
  const t = plain ? { d: Math.min(limits.d, PLAIN_MAX.d), p: Math.min(limits.p, PLAIN_MAX.p) } : limits;
  const dist = (a: HashPair, b: HashPair) => ({ dDistance: hamming(a.d, b.d), pDistance: hamming(a.p, b.p) });
  if (official.sha256 === candidate.sha256) return { verdict: "exact_file", via: "file", dDistance: 0, pDistance: 0 };
  if (close(official.full, candidate.full, t)) return { verdict: "near_duplicate", via: "full", ...dist(official.full, candidate.full) };
  if (close(official.mirrored, candidate.full, t)) return { verdict: "modified_copy", via: "mirrored", ...dist(official.mirrored, candidate.full) };
  const c = { d: Math.min(t.d, MATCH_CROP_MAX.d), p: Math.min(t.p, MATCH_CROP_MAX.p) };
  // Borders added or removed around a product on a plain background.
  if (official.trimmed && candidate.trimmed && close(official.trimmed, candidate.trimmed, t)) return { verdict: "modified_copy", via: "crop", ...dist(official.trimmed, candidate.trimmed) };
  if (official.trimmed && close(official.trimmed, candidate.full, c)) return { verdict: "modified_copy", via: "crop", ...dist(official.trimmed, candidate.full) };
  if (candidate.trimmed && close(official.full, candidate.trimmed, c)) return { verdict: "modified_copy", via: "crop", ...dist(official.full, candidate.trimmed) };
  // The candidate is a crop of the official photo (a window of it), or the official photo with borders/padding added.
  for (const w of [...official.crops, ...official.windows]) if (close(w, candidate.full, c)) return { verdict: "modified_copy", via: "crop", ...dist(w, candidate.full) };
  for (const w of candidate.crops) if (close(official.full, w, c)) return { verdict: "modified_copy", via: "crop", ...dist(official.full, w) };
  return { verdict: "no_copy", ...dist(official.full, candidate.full) };
}

/** Closest-variant score (sum of both distances) of a comparison, for picking the best image on a page. */
export const comparisonScore = (c: ImageComparison) => c.dDistance + c.pDistance;

/** Bytes of the image at a URL (free request via safeFetch; undefined when unreachable, blocked or not an image). */
export async function imageBytes(url: string, budget: Budget): Promise<Uint8Array | undefined> {
  try {
    const res = await safeFetch(url, budget, { binary: true, maxBytes: 6_000_000, timeoutMs: 8000, maxRedirects: 3 });
    if (!res.ok || res.truncated || !res.data?.length || !/^image\//i.test(res.contentType)) return undefined;
    return res.data;
  } catch {
    return undefined;
  }
}

/** Fingerprint of the image at a URL (free request; undefined when unreachable, blocked or not an image). */
export async function fingerprintUrl(url: string, budget: Budget, opts: { windows?: boolean } = {}): Promise<ImageFingerprint | undefined> {
  const bytes = await imageBytes(url, budget);
  return bytes ? fingerprint(bytes, opts) : undefined;
}

/** SSCD descriptor of the image at a URL (second-stage check), or undefined. */
export async function sscdUrl(url: string, budget: Budget): Promise<Float32Array | undefined> {
  if (!sscdEnabled()) return undefined;
  const bytes = await imageBytes(url, budget);
  return bytes ? sscdEmbedding(bytes) : undefined;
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
  /** SSCD similarity of the best second-stage image (0-1), when that stage ran. */
  sscd?: number;
  /** dHash distance of the closest image (0 = identical, 64 = opposite); absent if no page image could be read. */
  bestDistance?: number;
  /** pHash distance of the closest image. */
  bestPDistance?: number;
  /** Page image that matched best. */
  bestImage?: string;
  /** Page images that could be read and compared. */
  compared: number;
  /** Where the images came from: the inspected page, a light fetch for this check, or the copy of the page's image that
   * the image search provider returned (Lens thumbnail, Vision matching image): used when the page itself blocks us. */
  source?: "inspection" | "photo_check" | "provider_image";
  checkedAt: string;
}

const SKIP_IMAGE = /\.svg(\?|$)|logo|icon|sprite|favicon|placeholder|pixel|spacer|badge|payment|flag/i;

/** Images per page that get the SSCD second stage (the closest by hash), when the hashes found no copy. */
export const SSCD_IMAGES_PER_PAGE = 3;

/**
 * Compare up to `maxImages` images of a page with the official photo's fingerprint. When no image matches by hash
 * and SSCD is available (`officialSscd`), the closest few images get the second-stage copy check; a colour mismatch
 * still rules a match out.
 */
export async function checkPagePhoto(
  official: ImageFingerprint,
  pageImages: string[],
  budget: Budget,
  opts: {
    maxImages?: number;
    fingerprint?: (url: string) => Promise<ImageFingerprint | undefined>;
    officialImage?: string;
    officialSscd?: () => Promise<Float32Array | undefined>;
    sscd?: (url: string) => Promise<Float32Array | undefined>;
  } = {},
): Promise<PhotoCheck> {
  const fp = opts.fingerprint ?? ((u: string) => fingerprintUrl(u, budget));
  let best: { c: ImageComparison; url: string } | undefined;
  const seen: { c: ImageComparison; url: string; f: ImageFingerprint }[] = [];
  let compared = 0;
  for (const url of [...new Set(pageImages)].filter((u) => /^https?:\/\//i.test(u) && !SKIP_IMAGE.test(u)).slice(0, opts.maxImages ?? 16)) {
    const f = await fp(url);
    if (!f) continue;
    compared++;
    const c = compareImages(official, f);
    seen.push({ c, url, f });
    const better = !best || (COPY_VERDICTS.includes(c.verdict) && !COPY_VERDICTS.includes(best.c.verdict)) || (COPY_VERDICTS.includes(c.verdict) === COPY_VERDICTS.includes(best.c.verdict) && comparisonScore(c) < comparisonScore(best.c));
    if (better) best = { c, url };
    if (c.verdict === "exact_file") break;
  }
  let sscdBest: number | undefined;
  if (best && !COPY_VERDICTS.includes(best.c.verdict) && opts.officialSscd) {
    const o = await opts.officialSscd();
    if (o) {
      const embed = opts.sscd ?? ((u: string) => sscdUrl(u, budget));
      const tries = seen
        .filter((x) => (colourDistance(official.colour, x.f.colour) ?? 0) <= COLOUR_MAX)
        .sort((a, b) => comparisonScore(a.c) - comparisonScore(b.c))
        .slice(0, SSCD_IMAGES_PER_PAGE);
      for (const x of tries) {
        const e = await embed(x.url);
        if (!e) continue;
        const sim = sscdSimilarity(o, e);
        if (sscdBest === undefined || sim > sscdBest) sscdBest = sim;
        if (sim >= SSCD_MIN) {
          best = { c: { ...x.c, verdict: "modified_copy", via: "sscd", sscd: Math.round(sim * 1000) / 1000 }, url: x.url };
          break;
        }
      }
    }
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
    ...(sscdBest !== undefined ? { sscd: Math.round(sscdBest * 1000) / 1000 } : {}),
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
