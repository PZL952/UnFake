// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/MARKET_BENCH.md), not app code
/**
 * Phase 2 marketplace benchmark: listings per marketplace via Google Images (DataForSEO, site: queries).
 * Marketplaces themselves are never fetched; images are Google's thumbnails. ~$0.003 per query.
 *   pnpm tsx scripts/market-bench/collect.ts post|get|thumbs
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const DIR = ".cache/mb";
export const MARKETS: Record<string, string> = {
  alibaba: "alibaba.com", aliexpress: "aliexpress.com", "1688": "1688.com", taobao: "taobao.com", dhgate: "dhgate.com", temu: "temu.com",
  shein: "shein.com", amazon: "amazon.com", ebay: "ebay.com", etsy: "etsy.com", tiktok: "tiktok.com", bol: "bol.com",
};
// Branded query per brand, and for brands with a distinctive design an unbranded query (capability C: copies sold without the name).
export const QUERIES: Record<string, { branded: string; generic?: string }> = {
  bugaboo: { branded: "bugaboo stroller" },
  "little-dutch": { branded: "\"little dutch\" toy" },
  "loop-earplugs": { branded: "loop earplugs", generic: "ring earplugs noise reduction silicone" },
  "air-up": { branded: "\"air up\" bottle", generic: "scent pod flavour water bottle" },
  secrid: { branded: "secrid wallet", generic: "aluminium pop up card holder wallet" },
};
const auth = () => `Basic ${Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString("base64")}`;
const base = "https://api.dataforseo.com/v3/serp/google/images";

async function post() {
  await mkdir(join(DIR, "raw"), { recursive: true });
  const tasks: Record<string, unknown>[] = [];
  for (const [brand, q] of Object.entries(QUERIES))
    for (const [m, site] of Object.entries(MARKETS))
      for (const [kind, text] of Object.entries(q)) {
        if (!text) continue;
        const tag = `${brand}__${kind}__${m}`;
        if (existsSync(join(DIR, "raw", `${tag}.json`))) continue;
        tasks.push({ keyword: `site:${site} ${text}`, location_code: 2528, language_code: "en", depth: 100, tag });
      }
  const ids: Record<string, string> = existsSync(join(DIR, "ids.json")) ? JSON.parse(await readFile(join(DIR, "ids.json"), "utf8")) : {};
  for (let i = 0; i < tasks.length; i += 100) {
    const res = await fetch(`${base}/task_post`, { method: "POST", headers: { authorization: auth(), "content-type": "application/json" }, body: JSON.stringify(tasks.slice(i, i + 100)) });
    const j = (await res.json()) as { cost: number; tasks: { id: string; status_code: number; data: { tag: string } }[] };
    for (const t of j.tasks) if (t.status_code === 20100) ids[t.data.tag] = t.id;
    console.log("posted", j.tasks.length, "cost", j.cost);
  }
  await writeFile(join(DIR, "ids.json"), JSON.stringify(ids, null, 1));
}

async function get() {
  const ids: Record<string, string> = JSON.parse(await readFile(join(DIR, "ids.json"), "utf8"));
  let left = 0;
  for (const [tag, id] of Object.entries(ids)) {
    const f = join(DIR, "raw", `${tag}.json`);
    if (existsSync(f)) continue;
    const j = (await (await fetch(`${base}/task_get/advanced/${id}`, { headers: { authorization: auth() } })).json()) as { tasks: { status_code: number }[] };
    const t = j.tasks?.[0];
    if (t && t.status_code !== 40601 && t.status_code !== 40602) await writeFile(f, JSON.stringify(t));
    else left++;
  }
  console.log("waiting", left);
}

/** Listings (one row per image result on a listing-like page), with Google's thumbnail saved locally. */
async function thumbs() {
  await mkdir(join(DIR, "img"), { recursive: true });
  const rows: Record<string, unknown>[] = [];
  for (const f of (await readdir(join(DIR, "raw"))).sort()) {
    const [brand, kind, market] = f.replace(".json", "").split("__");
    const t = JSON.parse(await readFile(join(DIR, "raw", f), "utf8"));
    const items = (t.result?.[0]?.items ?? []).filter((i: any) => i.type === "images_search");
    for (const [rank, i] of items.entries()) {
      const thumb = i.encoded_url as string | undefined;
      if (!thumb || !i.url) continue;
      const id = createHash("sha1").update(`${brand}|${kind}|${i.url}|${i.source_url}`).digest("hex").slice(0, 12);
      rows.push({ id, brand, kind, market, rank: rank + 1, url: i.url, title: i.title ?? i.alt, image: i.source_url, thumb });
    }
  }
  let i = 0;
  const work = async () => {
    while (i < rows.length) {
      const r = rows[i++] as any;
      const file = join(DIR, "img", `${r.id}.jpg`);
      if (existsSync(file)) { r.file = file; continue; }
      try {
        const res = await fetch(r.thumb, { signal: AbortSignal.timeout(15000) });
        if (res.ok) { await writeFile(file, Buffer.from(await res.arrayBuffer())); r.file = file; }
      } catch {}
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
  await writeFile(join(DIR, "listings.json"), JSON.stringify(rows));
  const by: Record<string, number> = {};
  for (const r of rows as any[]) by[`${r.market}`] = (by[r.market] ?? 0) + 1;
  console.log(rows.length, "rows", rows.filter((r: any) => r.file).length, "thumbs", by);
}

const cmd = process.argv[2];
await (cmd === "post" ? post() : cmd === "get" ? get() : cmd === "thumbs" ? thumbs() : Promise.reject(new Error("post|get|thumbs")));
