/**
 * Product photos for the sales report. Images come from untrusted sites, so they are fetched with safeFetch
 * (SSRF guard, byte and time caps) and re-encoded with sharp: only decoded pixels survive (no metadata, no
 * embedded payloads, no remote URL), and the result is small enough to inline as a data URI.
 */
import sharp from "sharp";
import { Budget } from "../discovery/budget";
import { safeFetch } from "../discovery/safeFetch";

const MAX_BYTES = 4_000_000;

/** Re-encodes image bytes to a small JPEG data URI; undefined if the bytes are not a usable image. */
export async function toDataUri(bytes: Uint8Array): Promise<string | undefined> {
  try {
    const out = await sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize(640, 640, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch {
    return undefined;
  }
}

/** First of the URLs that yields an image, or undefined. Free requests only, capped per call. */
export async function fetchReportImage(urls: string[]): Promise<string | undefined> {
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 30 });
  for (const url of urls) {
    try {
      const res = await safeFetch(url, budget, { binary: true, maxBytes: MAX_BYTES, timeoutMs: 8000, maxRedirects: 3 });
      if (!res.ok || res.truncated || !res.data?.length || !/^image\//i.test(res.contentType)) continue;
      const uri = await toDataUri(res.data);
      if (uri) return uri;
    } catch {
      // unreachable, unsafe or blocked: try the next one; the card shows the platform name instead
    }
  }
  return undefined;
}
