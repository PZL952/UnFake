/**
 * Screenshot evidence via urlscan.io: their browser visits the page (with JavaScript), in their
 * infrastructure, and returns a screenshot and the rendered DOM. Free account: 1,000 unlisted or 50
 * private scans a day. We never run untrusted JavaScript ourselves.
 *
 * Visibility defaults to "unlisted" (not in public search, but visible to urlscan's vetted security
 * researchers); set URLSCAN_VISIBILITY=private to keep scans to the account (50/day on the free plan).
 */
import type { Budget } from "../budget";

export class UrlscanError extends Error {}

export interface UrlscanCapture {
  uuid: string;
  /** Human-readable result page at urlscan.io. */
  resultUrl: string;
  visibility: string;
  screenshot: Uint8Array;
  /** Rendered DOM after JavaScript ran, when available. */
  dom?: string;
  finalUrl?: string;
  status?: number;
  ip?: string;
  country?: string;
  title?: string;
}

interface Opts {
  apiKey?: string;
  visibility?: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Total time to wait for the result. */
  timeoutMs?: number;
}

const API = "https://urlscan.io/api/v1";
const MAX_SCREENSHOT = 8_000_000;
const MAX_DOM = 3_000_000;

export const urlscanConfigured = () => Boolean(process.env.URLSCAN_API_KEY);

async function readCapped(res: Response, max: number): Promise<Uint8Array> {
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > max) throw new UrlscanError(`response larger than ${max} bytes`);
  return buf;
}

/** Submits a scan, waits for the result and downloads screenshot and DOM. Throws UrlscanError. */
export async function urlscanCapture(url: string, budget: Budget, opts: Opts = {}): Promise<UrlscanCapture> {
  const apiKey = opts.apiKey ?? process.env.URLSCAN_API_KEY;
  if (!apiKey) throw new UrlscanError("URLSCAN_API_KEY is not set");
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    throw new UrlscanError("invalid URL");
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") throw new UrlscanError("only http(s) URLs can be scanned");
  const visibility = opts.visibility ?? process.env.URLSCAN_VISIBILITY ?? "unlisted";
  if (!["unlisted", "private"].includes(visibility)) throw new UrlscanError("URLSCAN_VISIBILITY must be unlisted or private");
  const f = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = Date.now() + (opts.timeoutMs ?? 100_000);

  budget.spend("urlscan", "free");
  const submit = await f(`${API}/scan/`, {
    method: "POST",
    headers: { "API-Key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ url: target.href, visibility, tags: ["unfake"] }),
  });
  const sub = (await submit.json().catch(() => ({}))) as { uuid?: string; result?: string; message?: string; description?: string };
  if (!submit.ok || !sub.uuid) {
    budget.error("urlscan");
    throw new UrlscanError(`scan refused (HTTP ${submit.status}): ${sub.message ?? sub.description ?? "no reason given"}`);
  }
  const uuid = sub.uuid;

  // Results usually take 10–30 s; the result endpoint answers 404 until then.
  await sleep(10_000);
  let result: Record<string, unknown> | undefined;
  while (Date.now() < deadline) {
    budget.spend("urlscan", "free");
    const r = await f(`${API}/result/${uuid}/`, { headers: { "API-Key": apiKey } });
    if (r.status === 200) {
      result = (await r.json()) as Record<string, unknown>;
      break;
    }
    if (r.status !== 404) {
      budget.error("urlscan");
      throw new UrlscanError(`result failed (HTTP ${r.status})`);
    }
    await sleep(4_000);
  }
  if (!result) throw new UrlscanError(`no result within the time limit; see https://urlscan.io/result/${uuid}/ later`);

  budget.spend("urlscan", "free");
  const shot = await f(`https://urlscan.io/screenshots/${uuid}.png`, { headers: { "API-Key": apiKey } });
  if (!shot.ok || !(shot.headers.get("content-type") ?? "").includes("image/png")) {
    budget.error("urlscan");
    throw new UrlscanError(`no screenshot (HTTP ${shot.status}); the site may have blocked the scan`);
  }
  const screenshot = await readCapped(shot, MAX_SCREENSHOT);

  let dom: string | undefined;
  budget.spend("urlscan", "free");
  const d = await f(`https://urlscan.io/dom/${uuid}/`, { headers: { "API-Key": apiKey } });
  if (d.ok) dom = new TextDecoder().decode(await readCapped(d, MAX_DOM));

  const page = (result.page ?? {}) as { url?: string; status?: string | number; ip?: string; country?: string; title?: string };
  const status = page.status === undefined ? undefined : Number(page.status);
  return {
    uuid,
    resultUrl: sub.result ?? `https://urlscan.io/result/${uuid}/`,
    visibility,
    screenshot,
    dom,
    finalUrl: page.url,
    status: Number.isFinite(status) ? status : undefined,
    ip: page.ip,
    country: page.country,
    title: page.title,
  };
}
