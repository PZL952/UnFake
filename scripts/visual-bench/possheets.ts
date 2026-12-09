// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// Side-by-side sheets (reference left, candidate right, numbered) of every hit our hasher rejected, for hand labelling.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const refs = JSON.parse(await readFile(".cache/vb/refs.json", "utf8"));
const v = JSON.parse(await readFile(".cache/vb/verify.json", "utf8"));
const items0 = v
  .filter((o: any) => ["near_duplicate","modified_copy","exact_file"].includes(o.verdict))
  .map((o: any) => ({ ...o, file: `.cache/vb/cand/${o.provider}_${o.ref}_${o.rank}.img` }))
  .filter((o: any) => existsSync(o.file));
const items = items0.filter((_: any, i: number) => i % Math.floor(items0.length / 48) === 0).slice(0, 48);
await mkdir(".cache/vb/sheets", { recursive: true });
await writeFile(".cache/vb/sheets/pos-index.json", JSON.stringify(items.map((o: any, i: number) => ({ id: i, provider: o.provider, ref: o.ref, rank: o.rank, file: o.file }))));
const S = 170, PER = 24, COLS = 4;
for (let s = 0; s * PER < items.length; s++) {
  const tiles: any[] = [];
  const page = items.slice(s * PER, s * PER + PER);
  for (const [k, o] of page.entries()) {
    const col = k % COLS, line = Math.floor(k / COLS), x = col * (2 * S + 40), y = line * (S + 34);
    const box = (b: Buffer) => sharp(b).resize(S, S, { fit: "contain", background: "#fff" }).png().toBuffer();
    let a: Buffer, b: Buffer;
    try { a = await box(await readFile(refs[o.ref].file)); b = await box(await readFile(o.file)); } catch { continue; }
    const id = s * PER + k;
    tiles.push({ input: a, left: x, top: y + 24 }, { input: b, left: x + S + 6, top: y + 24 });
    tiles.push({ input: Buffer.from(`<svg width="${2 * S}" height="22"><text x="2" y="17" font-size="18" font-family="sans-serif" fill="#c00">#${id}</text></svg>`), left: x, top: y });
  }
  const rowsN = Math.ceil(page.length / COLS);
  await sharp({ create: { width: COLS * (2 * S + 40), height: rowsN * (S + 34), channels: 3, background: "#e8e8e8" } }).composite(tiles).png().toFile(`.cache/vb/sheets/pos${s}.png`);
}
console.log(items.length, Math.ceil(items.length / PER));
