import { timingSafeEqual } from "node:crypto";
import { metaTokenAlert, metaTokenInfo } from "@/discovery/sources/metaAds";
import { sendMail } from "@/lib/mail";
import { serviceDb } from "@/lib/supabase";
import { tick } from "@/ops/jobs";
import { type Mail, metaTokenMail } from "@/ops/notifications";
import { recheckSubmittedCases } from "@/ops/recheck";
import { recheckDueFindings } from "@/ops/siteAvailability";
import { renderedCheckBlockedFindings } from "@/ops/urlscanFinding";

export const dynamic = "force-dynamic";
// Vercel Pro (fluid compute) allows up to 800 s; a full brand scan with search takes ~5 min.
export const maxDuration = 800;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const want = `Bearer ${secret}`;
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("unauthorized", { status: 401 });
  const db = serviceDb();
  // Daily re-check of submitted cases (a few per tick, free). It proposes "removed"; the operator confirms.
  const ops = process.env.OPS_NOTIFY_EMAIL;
  const n = {
    origin: process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin,
    notify: ops ? (m: Mail) => sendMail([ops], m) : undefined,
  };
  const recheck = await recheckSubmittedCases(db, { ...n, log: (m) => console.error(m) }).catch((e) => ({ error: (e as Error).message }));
  // Daily website availability check of open website findings, a few per tick (free: DNS + one page, retried).
  // Writes only the site_* columns; never changes review status, evidence or cases.
  const availability = await recheckDueFindings(db, { limit: 4, log: (m) => console.error(m) })
    .then((r) => ({ checked: r.checked, changed: r.changed.length, failed: r.failed.length, ...(r.missingColumns ? { missingColumns: true } : {}) }))
    .catch((e) => ({ error: (e as Error).message }));
  // One blocked lookalike per tick gets a urlscan.io screenshot + rendered-page check (free; only with URLSCAN_API_KEY).
  const rendered = await renderedCheckBlockedFindings(db, { limit: 1, log: (m) => console.error(m) }).catch((e) => ({ error: (e as Error).message }));
  // Once a day (first tick after 07:00 UTC): warn the operator from 7 days before the Meta token stops working.
  const now = new Date();
  const metaToken = now.getUTCHours() === 7 && now.getUTCMinutes() < 5 ? await checkMetaToken(n).catch((e) => ({ error: (e as Error).message })) : undefined;
  // New findings with a high score after a scan are mailed to the operator as well.
  const result = await tick(db, { worker: `cron-${Date.now()}`, maxJobs: 1, deadlineMs: 60_000, ...n });
  return Response.json({ ...result, recheck, availability, rendered, metaToken });
}

async function checkMetaToken(n: { origin: string; notify?: (m: Mail) => Promise<unknown> }) {
  const info = await metaTokenInfo();
  if (!info) return { skipped: "no token" };
  const alert = metaTokenAlert(info);
  if (alert && n.notify) await n.notify(metaTokenMail({ ...alert, url: `${n.origin}/ops/meta` }));
  return { valid: info.valid, expiresAt: info.expiresAt, dataAccessExpiresAt: info.dataAccessExpiresAt, alerted: Boolean(alert && n.notify) };
}
