// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
import { readFile, } from "node:fs/promises";
import sharp from "sharp";

const [prov, verdict, n, out] = process.argv.slice(2);
const refs = JSON.parse(await readFile(".cache/vb/refs.json", "utf8"));
const rows = JSON.parse(await readFile(".cache/vb/results.json", "utf8"));
const v = JSON.parse(await readFile(process.env.VB_OUT ?? ".cache/vb/verify.json", "utf8")).filter((o: any) => o.provider === prov && o.verdict === verdict);
const sel = v.filter((_: any, i: number) => i % Math.max(1, Math.floor(v.length / Number(n))) === 0).slice(0, Number(n));
const S = 200, tiles: any[] = [];
for (const [k, o] of sel.entries()) {
  const row = rows.find((r: any) => r.provider === prov && r.ref === o.ref && r.rank === o.rank);
  const a = await sharp(await readFile(refs[o.ref].file)).resize(S, S, { fit: "contain", background: "#fff" }).png().toBuffer();
  let b: Buffer;
  try { b = await sharp(Buffer.from(await (await fetch(row.image, { signal: AbortSignal.timeout(10000) })).arrayBuffer())).resize(S, S, { fit: "contain", background: "#fff" }).png().toBuffer(); } catch { b = await sharp({ create: { width: S, height: S, channels: 3, background: "#ccc" } }).png().toBuffer(); }
  const col = k % 4, line = Math.floor(k / 4);
  tiles.push({ input: a, left: col * (2 * S + 30), top: line * (S + 30) }, { input: b, left: col * (2 * S + 30) + S + 5, top: line * (S + 30) });
  console.log(k, o.ref, o.rank, row.host, (row.title ?? "").slice(0, 60));
}
const rowsN = Math.ceil(sel.length / 4);
await sharp({ create: { width: 4 * (2 * S + 30), height: rowsN * (S + 30), channels: 3, background: "#eee" } }).composite(tiles).png().toFile(out ?? "pairs.png");
