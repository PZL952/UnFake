import { timingSafeEqual } from "node:crypto";
import { sendMail } from "@/lib/mail";
import { serviceDb } from "@/lib/supabase";
import { ctStatus, ctTick, laggingLogs } from "@/ops/ctWatch";
import { ctLagMail } from "@/ops/notifications";

export const dynamic = "force-dynamic";
// Each minute reads the new tiles of the enabled CT logs for ~50 s; the lease outlives the run so runs never overlap.
export const maxDuration = 120;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  if (!secret) return false;
  const want = `Bearer ${secret}`;
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("unauthorized", { status: 401 });
  if (process.env.CT_MONITOR === "off") return Response.json({ skipped: "CT_MONITOR=off" });
  const db = serviceDb();
  const result = await ctTick(db, { deadlineMs: 50_000, owner: `cron-${Date.now()}`, log: (m) => console.error(m) });
  // Once an hour: mail the operator when an enabled log is behind or failing.
  let alerted: string[] | undefined;
  const ops = process.env.OPS_NOTIFY_EMAIL;
  if (ops && new Date().getUTCMinutes() === 0) {
    alerted = laggingLogs(await ctStatus(db));
    if (alerted.length) {
      const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
      await sendMail([ops], ctLagMail({ lagging: alerted, url: `${origin}/ops/ct` })).catch((e) => console.error(`ct alert mail: ${(e as Error).message}`));
    }
  }
  return Response.json({ ...result, alerted });
}
