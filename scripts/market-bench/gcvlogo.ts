// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/MARKET_BENCH.md), not app code
// Cloud Vision LOGO_DETECTION + TEXT_DETECTION on the labelled sample: does the brand's logo or name show?
import { readFile, writeFile } from "node:fs/promises";

const sample = JSON.parse(await readFile(".cache/mb/sample.json", "utf8")) as any[];

import { existsSync } from "node:fs";

const out: Record<string, any> = existsSync(".cache/mb/gcvlogo.json") ? JSON.parse(await readFile(".cache/mb/gcvlogo.json", "utf8")) : {};
const todo = sample.filter((s) => !out[s.id]);
for (let i = 0; i < todo.length; i += 16) {
  const chunk = todo.slice(i, i + 16);
  const requests = await Promise.all(chunk.map(async (s) => ({ image: { content: (await readFile(s.file)).toString("base64") }, features: [{ type: "LOGO_DETECTION", maxResults: 5 }, { type: "TEXT_DETECTION", maxResults: 1 }] })));
  const res = await fetch("https://vision.googleapis.com/v1/images:annotate", { method: "POST", headers: { "x-goog-api-key": process.env.GOOGLE_VISION_API_KEY as string, "content-type": "application/json" }, body: JSON.stringify({ requests }) });
  const j: any = await res.json();
  if (!res.ok) { console.error(res.status, JSON.stringify(j).slice(0, 300)); break; }
  j.responses.forEach((r: any, k: number) => { out[chunk[k].id] = { logos: (r.logoAnnotations ?? []).map((l: any) => `${l.description}:${(l.score ?? 0).toFixed(2)}`), text: (r.textAnnotations?.[0]?.description ?? "").slice(0, 300) }; });
}
await writeFile(".cache/mb/gcvlogo.json", JSON.stringify(out));
console.log(Object.keys(out).length);
