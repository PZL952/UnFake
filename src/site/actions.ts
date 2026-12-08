"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sendMail } from "@/lib/mail";
import { siteOrigin } from "@/lib/origin";
import { serviceDb } from "@/lib/supabase";
import { scanRequestMail } from "@/ops/notifications";
import { clientIp, ipHash, parseScanRequest, rateLimited } from "@/ops/scanRequest";
import { COMMON } from "./content/common";
import { isLocale, type Locale, pathFor, requestTags } from "./i18n";

type Kind = "scan" | "demo" | "contact";

/**
 * Public forms (free scan, demo and contact requests): validate, rate-limit, store a lead for the team.
 * Never starts a scan and never sends anything to the visitor. Request type and language are kept with the lead.
 */
export async function submitLead(form: FormData) {
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  const locale: Locale = isLocale(get("locale")) ? (get("locale") as Locale) : "nl";
  const rawKind = get("kind");
  const kind: Kind = rawKind === "demo" || rawKind === "contact" ? rawKind : "scan";
  const page = pathFor(kind === "scan" ? "scan" : "contact", locale);
  const t = COMMON[locale].errors;
  const back = (q: string) => redirect(`${page}?${q}`);

  const parsed = parseScanRequest(get, t);
  // Honeypot hits get the normal success page, so bots learn nothing.
  if (!parsed.ok) return parsed.spam ? back("ok=1") : back(`error=${encodeURIComponent(parsed.error)}&kind=${kind}`);

  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error("CRON_SECRET is not set (used to hash client IPs)");
  const hash = ipHash(clientIp(await headers()), secret);
  const db = serviceDb();
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const [sameIp, all] = await Promise.all([
    db.from("scan_requests").select("id", { count: "exact", head: true }).eq("ip_hash", hash).gte("created_at", since(86_400_000)),
    db.from("scan_requests").select("id", { count: "exact", head: true }).gte("created_at", since(3_600_000)),
  ]);
  if (rateLimited({ sameIpLastDay: sameIp.count ?? 0, allLastHour: all.count ?? 0 })) return back(`error=${encodeURIComponent(t.rateLimited)}&kind=${kind}`);

  const v = parsed.value;
  const tags = requestTags(kind, locale);
  const message = [tags, v.message ?? ""].filter(Boolean).join(" ").slice(0, 2000) || null;
  const { error } = await db.from("scan_requests").insert({ ...v, message, ip_hash: hash });
  if (error) return back(`error=${encodeURIComponent(t.saveFailed)}&kind=${kind}`);
  const ops = process.env.OPS_NOTIFY_EMAIL;
  if (ops) {
    // Best effort: a failed mail never fails the request (the lead is stored and visible in ops).
    await sendMail(
      [ops],
      scanRequestMail({ company: v.company, website: v.website, email: v.email, contactName: v.contact_name, message: v.message, url: `${await siteOrigin()}/ops/requests`, kind, locale }),
    );
  }
  return back(`ok=1&kind=${kind}`);
}
