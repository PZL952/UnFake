/**
 * Certificate Transparency monitor (docs/CT_MONITOR.md).
 *   pnpm ct:watch                 loop: process all enabled logs, forward matches (needs Supabase env)
 *   pnpm ct:watch --once          one tick
 *   pnpm ct:watch --status        per-log checkpoint, backlog, latency, coverage
 *   pnpm ct:watch --bench [--tiles 200] [--logs id,id]   no database: read the newest tiles of each log, match the
 *                                 benchmark fixture brands, and print bandwidth, CPU and matches per log
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { CtMatcher } from "../src/discovery/ct/matcher";
import { CT_CANDIDATE_LOGS, DEFAULT_CT_LOGS, processLog } from "../src/discovery/ct/monitor";
import { domainProductWords } from "../src/discovery/permutations";
import type { Database } from "../src/lib/database.types";
import { ctStatus, ctTick } from "../src/ops/ctWatch";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

async function bench() {
  const tiles = Number(arg("--tiles") ?? 200);
  const want = arg("--logs")?.split(",");
  const logs = [...DEFAULT_CT_LOGS, ...CT_CANDIDATE_LOGS].filter((l) => !want || want.includes(l.id));
  const dir = "fixtures/brands";
  const brands = [];
  for (const f of await readdir(dir)) {
    const b = JSON.parse(await readFile(join(dir, f), "utf8"));
    brands.push({ id: b.id, tokens: b.domainTokens, excludeDomains: [...b.officialDomains, ...(b.authorizedDomains ?? [])], words: domainProductWords(b.categoryTerms ?? []) });
  }
  const matcher = new CtMatcher(brands);
  console.log(`brands ${brands.length}, patterns ${matcher.patternCount}, ${tiles} newest tiles per log`);
  const rows = [];
  for (const log of logs) {
    const t0 = Date.now();
    // Probe the size, then start `tiles` tiles before the end.
    const probe = await processLog(log, { nextIndex: null }, matcher, { deadlineAt: Date.now(), maxTiles: 0, concurrency: 1, maxBacklogEntries: Number.MAX_SAFE_INTEGER });
    if (probe.error) {
      console.log(log.id, "ERROR", probe.error);
      continue;
    }
    const start = Math.max(0, (Math.floor(probe.treeSize / 256) - tiles) * 256);
    const r = await processLog(log, { nextIndex: start }, matcher, { deadlineAt: Date.now() + 600_000, maxTiles: tiles, concurrency: 8, maxBacklogEntries: Number.MAX_SAFE_INTEGER });
    const wall = (Date.now() - t0) / 1000;
    const spanH = r.firstEntryAt && r.lastEntryAt ? (r.lastEntryAt - r.firstEntryAt) / 3_600_000 : 0;
    const perDay = spanH ? (r.entries / spanH) * 24 : 0;
    const row = {
      log: log.id, tiles: r.tiles, entries: r.entries, MB: +(r.bytes / 1e6).toFixed(1), wallS: +wall.toFixed(1), cpuMs: r.cpuMs,
      cpuMsPer1kEntries: r.entries ? +((r.cpuMs / r.entries) * 1000).toFixed(1) : 0,
      bytesPerEntry: r.entries ? Math.round(r.bytes / r.entries) : 0,
      entriesPerDay: Math.round(perDay), GBPerDay: r.entries ? +(((perDay * r.bytes) / r.entries) / 1e9).toFixed(1) : 0,
      cpuMinPerDay: r.entries ? +(((perDay * r.cpuMs) / r.entries) / 60_000).toFixed(1) : 0,
      matches: r.matches.map((m) => `${m.registrableDomain}(${m.brandId}${m.kind === "typo" ? ",typo" : ""})`), error: r.error,
    };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  return rows;
}

if (process.argv.includes("--bench")) {
  await bench();
} else {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required");
  const db = createClient<Database>(url, key, { auth: { persistSession: false } });
  if (process.argv.includes("--status")) {
    console.log(JSON.stringify(await ctStatus(db), null, 2));
  } else {
    for (;;) {
      const r = await ctTick(db, { deadlineMs: 50_000, owner: `cli-${process.pid}`, log: (m) => console.error(m) });
      console.log(new Date().toISOString(), JSON.stringify(r));
      if (process.argv.includes("--once")) break;
      await new Promise((res) => setTimeout(res, 15_000));
    }
  }
}
