// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// Production SSCD (int8 ONNX via onnxruntime-node, sharp preprocessing) + new photoMatch (colour) on the labelled pair set.
import { readFile, writeFile } from "node:fs/promises";
import { COLOUR_MAX, colourDistance, compareImages, fingerprint, type ImageFingerprint } from "../../src/discovery/photoMatch";
import { sscdEmbedding, sscdSimilarity } from "../../src/discovery/sscd";

const pairs = JSON.parse(await readFile(".cache/vb/pairset.json", "utf8"));
const fpC = new Map<string, Promise<ImageFingerprint | undefined>>(), emC = new Map<string, Promise<Float32Array | undefined>>();
const fp = (f: string, w: boolean) => { const k = f + w; if (!fpC.has(k)) fpC.set(k, readFile(f).then((b) => fingerprint(new Uint8Array(b), { windows: w }))); return fpC.get(k)!; };
const em = (f: string) => { if (!emC.has(f)) emC.set(f, readFile(f).then((b) => sscdEmbedding(new Uint8Array(b)))); return emC.get(f)!; };
const rows: any[] = [];
const t0 = Date.now();
for (const p of pairs) {
  const o = await fp(p.refFile, true), c = await fp(p.file, false);
  if (!o || !c) continue;
  const v = compareImages(o, c);
  const a = await em(p.refFile), b = await em(p.file);
  rows.push({ split: p.split, label: p.label, source: p.source, hash: v.verdict !== "no_copy", colourOk: (colourDistance(o.colour, c.colour) ?? 0) <= COLOUR_MAX, sscd: a && b ? sscdSimilarity(a, b) : undefined });
}
console.log("ms per embedding", ((Date.now() - t0) / emC.size).toFixed(0), "embeddings", emC.size);
await writeFile(".cache/vb/sscdeval.json", JSON.stringify(rows));
const ev = (f: (r: any) => boolean, s: string, sub?: (r: any) => boolean) => { let tp = 0, fp2 = 0, fn = 0; for (const r of rows.filter((r) => r.split === s && (!sub || sub(r)))) { const y = f(r); if (y && r.label) tp++; else if (y) fp2++; else if (r.label) fn++; } return `tp ${tp} fp ${fp2} fn ${fn} prec ${(tp / (tp + fp2 || 1)).toFixed(3)} rec ${(tp / (tp + fn || 1)).toFixed(3)}`; };
const hand = (r: any) => r.source.startsWith("hand");
console.log("hash+colour         cal", ev((r) => r.hash, "cal"), "| hold", ev((r) => r.hash, "hold"), "| hold hand", ev((r) => r.hash, "hold", hand));
for (const t of [0.72, 0.75, 0.78, 0.8, 0.82, 0.85]) {
  const f = (r: any) => r.hash || (r.sscd >= t && r.colourOk);
  console.log(`hash | sscd>=${t} (colour ok)`, "cal", ev(f, "cal"), "| hold", ev(f, "hold"), "| hold hand", ev(f, "hold", hand));
}
