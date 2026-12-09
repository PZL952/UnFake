// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
import { readFile, writeFile } from "node:fs/promises";
import { compareImages, fingerprint } from "../../src/discovery/photoMatch";

const refs = JSON.parse(await readFile(".cache/vb/refs.json", "utf8"));
const rows = JSON.parse(await readFile(".cache/vb/results.json", "utf8"));
const TOP = 10;
const only = process.env.VB_PROVIDER;
const pick = rows.filter((r: any) => r.image && r.rank <= TOP && r.provider !== "dataforseo" && (!only || r.provider === only));
const refFp: any[] = [];
for (const r of refs) refFp.push(await fingerprint(new Uint8Array(await readFile(r.file)), { windows: true }));
const out: any[] = [];
let i = 0;
async function work() {
  while (i < pick.length) {
    const r = pick[i++];
    let verdict = "unverifiable";
    let d: number | undefined;
    try {
      const res = await fetch(r.image, { signal: AbortSignal.timeout(10000), headers: { "user-agent": "unfake-research" } });
      const fp = res.ok ? await fingerprint(new Uint8Array(await res.arrayBuffer())) : undefined;
      const o = refFp[r.ref];
      if (fp && o) { const c = compareImages(o, fp); verdict = c.verdict; d = c.dDistance + c.pDistance; }
    } catch {}
    out.push({ provider: r.provider, ref: r.ref, rank: r.rank, host: r.host, kind: r.kind, verdict, d });
  }
}
await Promise.all(Array.from({ length: 8 }, work));
await writeFile(process.env.VB_OUT ?? ".cache/vb/verify.json", JSON.stringify(out));
const t: Record<string, Record<string, number>> = {};
for (const o of out) { const m = (t[o.provider] ??= {}); m[o.verdict] = (m[o.verdict] ?? 0) + 1; }
console.log(pick.length, t);
