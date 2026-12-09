// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/MARKET_BENCH.md), not app code
// Capability A: is the listing thumbnail one of the brand's official photos? Production hasher + colour check, then SSCD.
import { readFile, writeFile } from "node:fs/promises";
import { compareImages, fingerprint } from "../../src/discovery/photoMatch";
import { SSCD_MIN, sscdEmbedding, sscdSimilarity } from "../../src/discovery/sscd";

const refs = (JSON.parse(await readFile(".cache/vb/refs.json", "utf8")) as any[]).map((r, i) => ({ ...r, i })).filter((r) => r.i !== 30 && r.i !== 31);
const rows = JSON.parse(await readFile(".cache/mb/listings.json", "utf8")) as any[];
const refFp = new Map<number, any>();
const refEmb = new Map<number, Float32Array>();
for (const r of refs) {
  const b = new Uint8Array(await readFile(r.file));
  refFp.set(r.i, await fingerprint(b, { windows: true }));
  refEmb.set(r.i, (await sscdEmbedding(b)) as Float32Array);
}
const sampleIds = new Set((JSON.parse(await readFile(".cache/mb/sample.json", "utf8")) as any[]).map((r) => r.id));
const out: Record<string, any> = {};
let n = 0;
for (const row of rows) {
  if (!row.file) continue;
  const bytes = new Uint8Array(await readFile(row.file));
  const fp = await fingerprint(bytes).catch(() => undefined);
  let best: any = { verdict: "no_copy" };
  let emb: Float32Array | undefined;
  let sscdBest = 0;
  for (const r of refs.filter((x) => x.brand === row.brand)) {
    if (fp) {
      const c = compareImages(refFp.get(r.i), fp);
      if (c.verdict !== "no_copy") { best = { verdict: c.verdict, ref: r.i, via: "hash" }; break; }
    }
  }
  // SSCD (~0.6 s per image on CPU) only on the hand-labelled sample.
  if (best.verdict === "no_copy" && sampleIds.has(row.id)) {
    emb ??= (await sscdEmbedding(bytes).catch(() => undefined)) as Float32Array | undefined;
    if (emb) for (const r of refs.filter((x) => x.brand === row.brand)) sscdBest = Math.max(sscdBest, sscdSimilarity(refEmb.get(r.i) as Float32Array, emb));
    if (sscdBest >= SSCD_MIN) best = { verdict: "modified_copy", via: "sscd" };
  }
  out[row.id] = { ...best, sscd: +sscdBest.toFixed(3) };
  if (++n % 500 === 0) console.error(n);
}
await writeFile(".cache/mb/copies.json", JSON.stringify(out));
const t: Record<string, number> = {};
for (const row of rows) { const v = out[row.id]?.verdict ?? "none"; const k = `${row.market}:${v === "no_copy" || v === "none" ? "no" : "copy"}`; t[k] = (t[k] ?? 0) + 1; }
console.log(JSON.stringify(t));
