"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { sendMail } from "@/lib/mail";
import { siteOrigin } from "@/lib/origin";
import { serviceDb } from "@/lib/supabase";
import { scanRequestMail } from "@/ops/notifications";
import { clientIp, ipHash, parseScanRequest, rateLimited } from "@/ops/scanRequest";

/** Public form: validate, rate-limit, store a lead. Never starts a scan. */
export async function requestScan(form: FormData) {
  const get = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  const parsed = parseScanRequest(get);
  // Honeypot hits get the normal success page, so bots learn nothing.
  if (!parsed.ok) redirect(parsed.spam ? "/gratis-scan?ok=1" : `/gratis-scan?error=${encodeURIComponent(parsed.error)}`);

  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error("CRON_SECRET is not set (used to hash client IPs)");
  const hash = ipHash(clientIp(await headers()), secret);
  const db = serviceDb();
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const [sameIp, all] = await Promise.all([
    db.from("scan_requests").select("id", { count: "exact", head: true }).eq("ip_hash", hash).gte("created_at", since(86_400_000)),
    db.from("scan_requests").select("id", { count: "exact", head: true }).gte("created_at", since(3_600_000)),
  ]);
  if (rateLimited({ sameIpLastDay: sameIp.count ?? 0, allLastHour: all.count ?? 0 }))
    redirect(`/gratis-scan?error=${encodeURIComponent("Er zijn te veel aanvragen binnengekomen. Probeer het later nog eens.")}`);

  const { error } = await db.from("scan_requests").insert({ ...parsed.value, ip_hash: hash });
  if (error) redirect(`/gratis-scan?error=${encodeURIComponent("Er ging iets mis bij het opslaan. Probeer het later nog eens.")}`);
  const ops = process.env.OPS_NOTIFY_EMAIL;
  if (ops) {
    const v = parsed.value;
    // Best effort: a failed mail never fails the request (the lead is stored and visible in ops).
    await sendMail([ops], scanRequestMail({ company: v.company, website: v.website, email: v.email, contactName: v.contact_name, message: v.message, url: `${await siteOrigin()}/ops/requests` }));
  }
  redirect("/gratis-scan?ok=1");
}
