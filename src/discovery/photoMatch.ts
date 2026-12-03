/**
 * Does a page really show the brand's photo? Google image search also returns pages with visually similar
 * pictures (other brands' clothing on a white background). We compare a 64-bit difference hash (dHash) of the
 * official photo with the images on the page: the same photo, resized or recompressed, stays within a few bits.
 * Images are untrusted: fetched via safeFetch with byte/time caps and decoded by sharp only to a 9x8 grey thumbnail.
 */
import sharp from "sharp";
import type { Budget } from "./budget";
import { safeFetch } from "./safeFetch";

/** Hamming distance (of 64 bits) at or below which two images count as the same photo. */
export const SAME_PHOTO_MAX_DISTANCE = 10;

/** 64-bit difference hash of image bytes, or undefined if the bytes are not a decodable image. */
export async function dHash(bytes: Uint8Array): Promise<bigint | undefined> {
  try {
    const px = await sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" }).flatten({ background: "#ffffff" }).grayscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
    let h = 0n;
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) h = (h << 1n) | ((px[y * 9 + x] as number) > (px[y * 9 + x + 1] as number) ? 1n : 0n);
    return h;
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

/** Hash of the image at a URL (free request; undefined when unreachable, blocked or not an image). */
export async function hashUrl(url: string, budget: Budget): Promise<bigint | undefined> {
  try {
    const res = await safeFetch(url, budget, { binary: true, maxBytes: 4_000_000, timeoutMs: 8000, maxRedirects: 3 });
    if (!res.ok || res.truncated || !res.data?.length || !/^image\//i.test(res.contentType)) return undefined;
    return await dHash(res.data);
  } catch {
    return undefined;
  }
}

/** Result of comparing a page's images with one official photo. Observed facts, no assessment. */
export interface PhotoCheck {
  /** True when one of the page's images is the official photo (resized or recompressed). */
  matched: boolean;
  /** Smallest distance found (0 = identical, 64 = opposite); absent if no page image could be read. */
  bestDistance?: number;
  /** Page image that matched best. */
  bestImage?: string;
  /** Page images that could be read and compared. */
  compared: number;
  checkedAt: string;
}

/** Compare up to `maxImages` images of a page with the official photo's hash. */
export async function checkPagePhoto(official: bigint, pageImages: string[], budget: Budget, opts: { maxImages?: number; hash?: (url: string) => Promise<bigint | undefined> } = {}): Promise<PhotoCheck> {
  const hash = opts.hash ?? ((u: string) => hashUrl(u, budget));
  let bestDistance: number | undefined;
  let bestImage: string | undefined;
  let compared = 0;
  for (const url of pageImages.filter((u) => /^https?:\/\//i.test(u) && !/\.svg(\?|$)|logo|icon|sprite|favicon/i.test(u)).slice(0, opts.maxImages ?? 12)) {
    const h = await hash(url);
    if (h === undefined) continue;
    compared++;
    const d = hamming(official, h);
    if (bestDistance === undefined || d < bestDistance) {
      bestDistance = d;
      bestImage = url;
    }
    if (d <= SAME_PHOTO_MAX_DISTANCE) break;
  }
  return { matched: bestDistance !== undefined && bestDistance <= SAME_PHOTO_MAX_DISTANCE, bestDistance, bestImage, compared, checkedAt: new Date().toISOString() };
}
