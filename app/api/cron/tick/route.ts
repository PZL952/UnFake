import { timingSafeEqual } from "node:crypto";
import { serviceDb } from "@/lib/supabase";
import { tick } from "@/ops/jobs";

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
  const result = await tick(serviceDb(), { worker: `cron-${Date.now()}`, maxJobs: 1, deadlineMs: 60_000 });
  return Response.json(result);
}
