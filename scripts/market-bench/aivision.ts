// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/MARKET_BENCH.md), not app code
// OpenAI vision (AI_MODEL) as a product-recognition judge: two official reference photos + one listing thumbnail.
// Advisory only. Output per sample id: same_photo, same_design, logo_or_name_visible, confidence; plus token usage.

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";

const limit = Number(process.argv[2] ?? 1000);
const refs = (JSON.parse(await readFile(".cache/vb/refs.json", "utf8")) as any[]).map((r, i) => ({ ...r, i })).filter((r) => r.i !== 30 && r.i !== 31);
const sample = JSON.parse(await readFile(".cache/mb/sample.json", "utf8")) as any[];
const outFile = ".cache/mb/aivision.json";
const out: Record<string, any> = existsSync(outFile) ? JSON.parse(await readFile(outFile, "utf8")) : {};
const dataUrl = async (f: string) => `data:image/${f.endsWith(".png") ? "png" : f.endsWith(".webp") ? "webp" : "jpeg"};base64,${(await readFile(f)).toString("base64")}`;
const schema = {
  type: "object", additionalProperties: false, required: ["same_photo", "same_design", "logo_or_name_visible", "confidence"],
  properties: { same_photo: { type: "boolean" }, same_design: { type: "boolean" }, logo_or_name_visible: { type: "boolean" }, confidence: { type: "number" } },
};
const system = "You compare product images for a brand-protection analyst. Image 1 and 2 are official product photos of the brand. Image 3 is a marketplace listing thumbnail. same_photo: image 3 is (a crop/edit of) one of the official photos. same_design: image 3 shows the same kind of product with the same distinctive design as the brand's product (genuine or copy; you cannot tell which). logo_or_name_visible: the brand's logo or name is visible in image 3. confidence 0-1. Only describe what is visible.";
let done = 0, usage = { prompt: 0, completion: 0 };
for (const s of sample) {
  if (out[s.id] || done >= limit) continue;
  const rs = refs.filter((r) => r.brand === s.brand).slice(0, 2);
  const content = [{ type: "text", text: `Brand: ${s.brand}` }, ...(await Promise.all([...rs.map((r) => r.file), s.file].map(async (f) => ({ type: "image_url", image_url: { url: await dataUrl(f), detail: "low" } }))))];
  const res = await fetch(`${process.env.AI_BASE_URL ?? "https://api.openai.com/v1"}/chat/completions`, {
    method: "POST", headers: { authorization: `Bearer ${process.env.AI_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.AI_MODEL, messages: [{ role: "system", content: system }, { role: "user", content }], response_format: { type: "json_schema", json_schema: { name: "judge", strict: true, schema } } }),
  });
  const j: any = await res.json();
  if (!res.ok) { console.error(res.status, JSON.stringify(j).slice(0, 300)); break; }
  out[s.id] = { ...JSON.parse(j.choices[0].message.content), usage: j.usage };
  usage.prompt += j.usage?.prompt_tokens ?? 0; usage.completion += j.usage?.completion_tokens ?? 0;
  done++;
  if (done % 25 === 0) { await writeFile(outFile, JSON.stringify(out)); console.error(done, usage); }
}
await writeFile(outFile, JSON.stringify(out));
console.log("done", done, "total", Object.keys(out).length, usage);
