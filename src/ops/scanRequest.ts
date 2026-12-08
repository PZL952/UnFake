import { createHmac } from "node:crypto";
import { normalizeWebsite } from "./csv";

/**
 * Free brand scan requests from the public site. A request only creates a lead for an operator:
 * it never starts a scan, so the form cannot be used to spend budget or probe arbitrary sites.
 */

export interface ScanRequestInput {
  company: string;
  website: string;
  contact_name: string | null;
  email: string;
  message: string | null;
}

export type ParseResult = { ok: true; value: ScanRequestInput } | { ok: false; error: string; spam?: boolean };

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[a-z]{2,24}$/i;

export interface ParseMessages {
  company: string;
  website: string;
  email: string;
  consent: string;
}

const DUTCH: ParseMessages = {
  company: "Vul de naam van je bedrijf of merk in.",
  website: "Vul een geldige website in, bijvoorbeeld jouwmerk.nl.",
  email: "Vul een geldig e-mailadres in.",
  consent: "Geef toestemming om contact met je op te nemen.",
};

/** Validate form fields. `hp` is a hidden honeypot field that people never fill in. Messages default to Dutch. */
export function parseScanRequest(get: (k: string) => string, m: ParseMessages = DUTCH): ParseResult {
  if (get("hp")) return { ok: false, error: "spam", spam: true };
  const company = get("company").slice(0, 200);
  const rawSite = get("website");
  const email = get("email").toLowerCase();
  if (!company) return { ok: false, error: m.company };
  const website = normalizeWebsite(rawSite.slice(0, 300));
  if (!website) return { ok: false, error: m.website };
  if (!EMAIL.test(email) || email.length > 320) return { ok: false, error: m.email };
  if (get("consent") !== "on") return { ok: false, error: m.consent };
  return {
    ok: true,
    value: { company, website, email, contact_name: get("contact_name").slice(0, 200) || null, message: get("message").slice(0, 2000) || null },
  };
}

export const RATE_LIMITS = { perIpPerDay: 3, allPerHour: 30 };

/** Decide from recent counts whether a new request is allowed. */
export function rateLimited(recent: { sameIpLastDay: number; allLastHour: number }): boolean {
  return recent.sameIpLastDay >= RATE_LIMITS.perIpPerDay || recent.allLastHour >= RATE_LIMITS.allPerHour;
}

/** Keyed hash of the client IP, so the raw IP is never stored. */
export function ipHash(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}

/** Client IP as reported by the hosting proxy (Vercel sets x-real-ip / x-forwarded-for). */
export function clientIp(headers: { get(name: string): string | null }): string {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
