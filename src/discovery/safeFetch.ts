import { isIP } from "node:net";
import { fetch } from "undici";
import type { Budget } from "./budget";
import { INSPECT_UA, isPublicIp, lenientTlsDispatcher, untrustedDispatcher } from "./net";
import { resolve } from "./sources/dns";

export interface SafeFetchResult {
  ok: boolean;
  status: number;
  finalUrl: string;
  chain: string[];
  contentType: string;
  body: string;
  /** Raw bytes, only with `binary: true` (e.g. an image). */
  data?: Buffer;
  bytes: number;
  truncated: boolean;
  /** Domain attributes of the cookies the response sets (Set-Cookie), lowercase without a leading dot. */
  cookieDomains?: string[];
  error?: string;
}

export interface SafeFetchOptions {
  maxBytes?: number;
  maxRedirects?: number;
  timeoutMs?: number;
  /** Accept broken TLS (record it as a signal). Never use for anything that sends data. */
  allowInvalidTls?: boolean;
  /** Read any content type into `data` (capped like text) instead of decoding text only. */
  binary?: boolean;
}

export class UnsafeUrlError extends Error {}

/** Human-readable reason from undici's nested error causes (e.g. TLS hostname mismatch). */
export function fetchErrorReason(e: unknown): string {
  const err = e as { message?: string; cause?: { code?: string; message?: string } };
  const code = err.cause?.code ?? "";
  if (/ERR_TLS_CERT_ALTNAME_INVALID|CERT|SSL|TLS/i.test(`${code} ${err.cause?.message}`)) return `tls: ${code || err.cause?.message}`;
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return "dns: not found";
  if (/ECONNREFUSED/.test(code)) return "connection refused";
  if (/ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|TimeoutError/.test(`${code} ${err.message}`)) return "timeout";
  return (err.cause?.message ?? err.message ?? "fetch failed").slice(0, 120);
}

/** Validate a URL before any network access. Throws UnsafeUrlError. */
export async function assertSafeUrl(raw: string, budget: Budget): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new UnsafeUrlError("unparsable URL");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new UnsafeUrlError(`scheme ${u.protocol} not allowed`);
  if (u.username || u.password) throw new UnsafeUrlError("credentials in URL not allowed");
  if (u.port && u.port !== "80" && u.port !== "443") throw new UnsafeUrlError(`port ${u.port} not allowed`);
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (!isPublicIp(host)) throw new UnsafeUrlError("non-public IP literal");
    return u;
  }
  if (!host.includes(".") || /\.(local|internal|localhost|lan|home|corp)$/i.test(host) || host === "localhost")
    throw new UnsafeUrlError("internal hostname");
  const addrs = [...((await resolve(host, "A", budget)) ?? []), ...((await resolve(host, "AAAA", budget)) ?? [])].filter(
    (a) => isIP(a),
  );
  if (addrs.length === 0) throw new UnsafeUrlError("host does not resolve");
  if (addrs.some((a) => !isPublicIp(a))) throw new UnsafeUrlError("host resolves to non-public address");
  return u;
}

/**
 * Fetch an untrusted URL: no cookies, no script execution, manual redirect handling with
 * re-validation of every hop, timeout, and a hard byte cap. Only text content is decoded.
 */
export async function safeFetch(raw: string, budget: Budget, opts: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const maxBytes = opts.maxBytes ?? 1_500_000;
  const maxRedirects = opts.maxRedirects ?? 5;
  const chain: string[] = [];
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const u = await assertSafeUrl(current, budget);
    chain.push(u.toString());
    budget.spend("page-fetch", "free");
    const res = await fetch(u, {
      redirect: "manual",
      dispatcher: opts.allowInvalidTls ? lenientTlsDispatcher : untrustedDispatcher,
      headers: { "user-agent": INSPECT_UA, accept: opts.binary ? "image/*;q=0.9,*/*;q=0.1" : "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1", "accept-language": "nl,en;q=0.8" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 12000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      current = new URL(res.headers.get("location") as string, u).toString();
      continue;
    }
    const contentType = res.headers.get("content-type") ?? "";
    const cookieDomains = [
      ...new Set(
        (res.headers.getSetCookie?.() ?? []).map((c) => c.match(/;\s*domain=\.?([a-z0-9.-]+)/i)?.[1]?.toLowerCase()).filter((d): d is string => Boolean(d)),
      ),
    ].slice(0, 10);
    const isText = opts.binary || /text\/html|application\/xhtml|text\/plain/i.test(contentType) || contentType === "";
    let bytes = 0;
    let truncated = false;
    const chunks: Buffer[] = [];
    if (isText && res.body) {
      for await (const chunk of res.body) {
        const b = Buffer.from(chunk as Uint8Array);
        bytes += b.length;
        if (bytes > maxBytes) {
          truncated = true;
          chunks.push(b.subarray(0, b.length - (bytes - maxBytes)));
          break;
        }
        chunks.push(b);
      }
    } else {
      await res.body?.cancel();
    }
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      finalUrl: u.toString(),
      chain,
      contentType,
      body: opts.binary ? "" : Buffer.concat(chunks).toString("utf8"),
      data: opts.binary ? Buffer.concat(chunks) : undefined,
      bytes: Math.min(bytes, maxBytes),
      truncated,
      cookieDomains,
    };
  }
  return { ok: false, status: 0, finalUrl: current, chain, contentType: "", body: "", bytes: 0, truncated: false, error: "too many redirects" };
}
