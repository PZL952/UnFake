import { connect, type PeerCertificate } from "node:tls";
import type { Budget } from "../budget";
import { guardedLookup, proxied } from "../net";
import { registrableDomain } from "../normalize";
import type { CertFacts } from "../siteIds";

/** Facts of a peer certificate (no network). */
export function certFacts(cert: Pick<PeerCertificate, "issuer" | "subject" | "subjectaltname" | "valid_from" | "valid_to" | "fingerprint256">, valid: boolean, at = new Date().toISOString()): CertFacts {
  const names = (cert.subjectaltname ?? "")
    .split(",")
    .map((s) => s.trim().replace(/^DNS:/i, "").replace(/^\*\./, "").toLowerCase())
    .filter(Boolean);
  const domains = [...new Set(names.map((n) => registrableDomain(n)).filter((d): d is string => Boolean(d)))];
  const toIso = (s?: string) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : undefined);
  const field = (x: unknown, k: string) => {
    const v = (x as Record<string, unknown> | undefined)?.[k];
    return typeof v === "string" ? v : Array.isArray(v) ? String(v[0]) : undefined;
  };
  return {
    issuer: field(cert.issuer, "O") ?? field(cert.issuer, "CN"),
    subject: field(cert.subject, "CN"),
    domains: domains.slice(0, 20),
    sanCount: names.length,
    validFrom: toIso(cert.valid_from),
    validTo: toIso(cert.valid_to),
    fingerprint256: cert.fingerprint256 || undefined,
    valid,
    checkedAt: at,
  };
}

/**
 * Reads the TLS certificate a host presents on port 443, as any browser visiting it would (passive, no request is sent).
 * Private addresses are refused at connect time. Behind an egress proxy (dev sandbox) the proxy terminates TLS, so the
 * certificate would be the proxy's: then nothing is returned rather than a wrong answer.
 */
export async function peerCertificate(host: string, budget: Budget, timeoutMs = 8000): Promise<CertFacts | undefined> {
  if (proxied) return undefined;
  budget.spend("tls-probe", "free");
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: CertFacts | undefined) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(v);
    };
    const socket = connect({ host, port: 443, servername: host, rejectUnauthorized: false, lookup: guardedLookup as never }, () => {
      const cert = socket.getPeerCertificate();
      finish(cert && Object.keys(cert).length ? certFacts(cert, socket.authorized) : undefined);
    });
    socket.setTimeout(timeoutMs, () => finish(undefined));
    socket.on("error", () => {
      budget.error("tls-probe");
      finish(undefined);
    });
  });
}
