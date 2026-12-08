// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// Labelled pair set for image-copy verification: reference photo vs candidate image.
// pos = same photograph (hand label S, or hasher match), neg = other photo of same product / related product (hand), or the candidate against a different reference of the same brand.
// split by reference index: even = calibration, odd = holdout.
const fs = require("node:fs");
const root = process.cwd();
const refs = require(`${root}/.cache/vb/refs.json`);
const v = require(`${root}/.cache/vb/verify.json`);
const idx = require(`${root}/.cache/vb/sheets/index.json`);
const pidx = require(`${root}/.cache/vb/sheets/pos-index.json`);
const L = Object.fromEntries(fs.readFileSync(".cache/vb/sheets/labels.txt", "utf8").trim().split("\n").map((l) => l.split(" ")));
const posHandFP = new Set([3, 38]); // hasher matches that hand check shows are colour variants of the same render
const fpKeys = new Set([...posHandFP].map((i) => `${pidx[i].provider}_${pidx[i].ref}_${pidx[i].rank}`));
const handKeys = Object.fromEntries(idx.map((o) => [`${o.provider}_${o.ref}_${o.rank}`, L[o.id]]));
const pairs = [];
for (const o of v) {
  const key = `${o.provider}_${o.ref}_${o.rank}`;
  const file = `.cache/vb/cand/${key}.img`;
  if (!fs.existsSync(file)) continue;
  const hasherCopy = ["near_duplicate", "modified_copy", "exact_file"].includes(o.verdict);
  let label, source;
  if (handKeys[key]) { label = handKeys[key] === "S" ? 1 : 0; source = `hand_${handKeys[key]}`; }
  else if (hasherCopy) { label = fpKeys.has(key) ? 0 : 1; source = fpKeys.has(key) ? "hand_colour_variant" : "hasher_match"; }
  else continue;
  pairs.push({ key, ref: o.ref, refFile: refs[o.ref].file, file, label, source, split: o.ref % 2 === 0 ? "cal" : "hold" });
  // cross-reference negative: same candidate vs the next reference of the same brand (different product)
  const b = refs[o.ref].brand;
  const same = refs.map((r, i) => ({ r, i })).filter((x) => x.r.brand === b && x.i !== o.ref);
  const other = same[(same.findIndex((x) => x.i > o.ref) + same.length) % same.length];
  pairs.push({ key: `${key}_x${other.i}`, ref: other.i, refFile: other.r.file, file, label: 0, source: "other_ref_same_brand", split: o.ref % 2 === 0 ? "cal" : "hold" });
}
fs.writeFileSync(".cache/vb/pairset.json", JSON.stringify(pairs));
const t = {};
for (const p of pairs) { const k = `${p.split} ${p.source}`; t[k] = (t[k] || 0) + 1; }
console.log(pairs.length, t);
