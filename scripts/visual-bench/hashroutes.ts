// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// Per-route hash distances for every labelled pair, plus an experimental colour signature and windows over the trimmed object.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { compareImages, fingerprint, hamming } from "../../src/discovery/photoMatch";

const pairs = JSON.parse(await readFile(".cache/vb/pairset.json", "utf8"));
type HP = { d: bigint; p: bigint };
const cache = new Map<string, any>();
async function colour(bytes: Buffer) {
  // object only (trim the plain border), 4x4 RGB means: a recoloured render hashes alike in grey but not here
  const flat = await sharp(bytes).rotate().flatten({ background: "#ffffff" }).resize(256, 256, { fit: "inside" }).toBuffer();
  let t = flat;
  try { t = await sharp(flat).trim({ threshold: 12 }).toBuffer(); } catch {}
  const { data } = await sharp(t).resize(4, 4, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return Array.from(data);
}
async function trimmedWindows(bytes: Buffer) {
  // windows over the trimmed object, so a zoomed-in copy (object cropped by the frame) matches
  const g = await sharp(bytes).rotate().flatten({ background: "#ffffff" }).grayscale().resize(512, 512, { fit: "inside", withoutEnlargement: true }).toBuffer();
  let t: Buffer;
  try { t = await sharp(g).trim({ threshold: 12 }).png().toBuffer(); } catch { return []; }
  const out: HP[] = [];
  for (const s of [0.5, 0.6, 0.7, 0.8, 0.9]) {
    const m = await sharp(t).metadata();
    const W = m.width!, H = m.height!, w = Math.floor(W * s), h = Math.floor(H * s);
    for (let iy = 0; iy <= 2; iy++) for (let ix = 0; ix <= 2; ix++) {
      const crop = await sharp(t).extract({ left: Math.floor(((W - w) * ix) / 2), top: Math.floor(((H - h) * iy) / 2), width: w, height: h }).png().toBuffer();
      const f = await fingerprint(new Uint8Array(crop));
      if (f) out.push(f.full);
    }
  }
  return out;
}
async function get(file: string, official: boolean) {
  const k = file + official;
  if (cache.has(k)) return cache.get(k);
  const b = await readFile(file);
  const v = { fp: await fingerprint(new Uint8Array(b), { windows: official }), col: await colour(b), tw: official ? await trimmedWindows(b) : [] };
  cache.set(k, v);
  return v;
}
const D = (a: HP, b: HP) => [hamming(a.d, b.d), hamming(a.p, b.p)];
const best = (list: HP[], c: HP | undefined) => (c ? list.map((x) => D(x, c)).sort((a, b) => a[0]! + a[1]! - b[0]! - b[1]!)[0] : undefined);
const out: any[] = [];
for (const p of pairs) {
  const o = await get(p.refFile, true), c = await get(p.file, false);
  if (!o.fp || !c.fp) continue;
  const cmp = compareImages(o.fp, c.fp);
  const col = Math.sqrt(o.col.reduce((s: number, x: number, i: number) => s + (x - c.col[i]) ** 2, 0) / o.col.length);
  out.push({
    key: p.key, split: p.split, label: p.label, source: p.source, old: cmp.verdict,
    border: Math.max(o.fp.border, c.fp.border),
    full: D(o.fp.full, c.fp.full), mir: D(o.fp.mirrored, c.fp.full),
    tt: o.fp.trimmed && c.fp.trimmed ? D(o.fp.trimmed, c.fp.trimmed) : undefined,
    tf: o.fp.trimmed ? D(o.fp.trimmed, c.fp.full) : undefined,
    ft: c.fp.trimmed ? D(o.fp.full, c.fp.trimmed) : undefined,
    win: best([...o.fp.crops, ...o.fp.windows], c.fp.full),
    cwin: best(c.fp.crops, o.fp.full),
    twf: best(o.tw, c.fp.full), twt: best(o.tw, c.fp.trimmed),
    col,
  });
}
await writeFile(".cache/vb/hashroutes.json", JSON.stringify(out));
console.log(out.length);
