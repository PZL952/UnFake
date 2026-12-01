/** Local job worker: `pnpm worker` (loops) or `pnpm worker --once`. Production uses /api/cron/tick. */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";
import { tick } from "../src/ops/jobs";
import { recheckSubmittedCases } from "../src/ops/recheck";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required");
const db = createClient<Database>(url, key, { auth: { persistSession: false } });
const once = process.argv.includes("--once");

for (;;) {
  const rc = await recheckSubmittedCases(db, { log: (m) => console.error(m) });
  if (rc.checked) console.log(new Date().toISOString(), "recheck", JSON.stringify(rc));
  const r = await tick(db, { worker: `local-${process.pid}`, maxJobs: 1, deadlineMs: 15 * 60_000, log: (m) => console.error(m) });
  if (r.ran.length || r.monitoringQueued) console.log(new Date().toISOString(), JSON.stringify(r));
  if (once) break;
  await new Promise((res) => setTimeout(res, 15_000));
}
