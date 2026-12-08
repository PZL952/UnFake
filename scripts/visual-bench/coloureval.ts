// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// Colour-check variants on hasher matches of the labelled pair set (spatial grid, luminance-sorted cells, mean colour).
import { readFile } from "node:fs/promises";
import { compareImages, fingerprint, type ImageFingerprint } from "../../src/discovery/photoMatch";

const pairs = JSON.parse(await readFile(".cache/vb/pairset.json", "utf8"));
const cache = new Map<string, Promise<ImageFingerprint | undefined>>();
const fp = (f: string, w: boolean) => { const k = f + w; if (!cache.has(k)) cache.set(k, readFile(f).then((b) => fingerprint(new Uint8Array(b), { windows: w }))); return cache.get(k)!; };
const cells = (c: number[]) => Array.from({ length: 16 }, (_, i) => [c[i * 3]!, c[i * 3 + 1]!, c[i * 3 + 2]!]);
const rms = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]!) ** 2, 0) / a.length);
const sorted = (c: number[]) => cells(c).sort((x, y) => x[0]! + x[1]! + x[2]! - y[0]! - y[1]! - y[2]!).flat();
const mean = (c: number[]) => [0, 1, 2].map((k) => cells(c).reduce((s, x) => s + x[k]!, 0) / 16);
const rows: any[] = [];
for (const p of pairs) {
  const o = await fp(p.refFile, true), c = await fp(p.file, false);
  if (!o || !c) continue;
  const v = compareImages(o, c, { d: 12, p: 14 });
  const hashMatch = v.verdict !== "no_copy" || v.colourDistance !== undefined && v.colourDistance > 35;
  if (!o.colour || !c.colour) continue;
  rows.push({ split: p.split, label: p.label, hashMatch: hashMatch && (v.verdict !== "no_copy" || v.colourDistance !== undefined), exact: v.verdict === "exact_file", spatial: rms(o.colour, c.colour), sorted: rms(sorted(o.colour), sorted(c.colour)), mean: rms(mean(o.colour), mean(c.colour)) });
}
const m = rows.filter((r) => r.hashMatch);
for (const k of ["spatial", "sorted", "mean"])
  for (const t of [20, 25, 30, 35, 45, 999]) {
    const s: any = {};
    for (const sp of ["cal", "hold"]) { const x = m.filter((r) => r.split === sp && (r.exact || r[k] <= t)); s[sp] = `tp ${x.filter((r) => r.label).length} fp ${x.filter((r) => !r.label).length}`; }
    console.log(k.padEnd(8), String(t).padStart(3), JSON.stringify(s));
  }
