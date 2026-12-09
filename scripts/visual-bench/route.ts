import { readFile } from "node:fs/promises";
import { compareImages, fingerprint } from "/home/user/UnFake/src/discovery/photoMatch";

const pairs = JSON.parse(await readFile("/home/user/UnFake/.cache/vb/pairset.json", "utf8"));
const t: Record<string, number> = {};
for (const p of pairs) {
  const o = await fingerprint(new Uint8Array(await readFile(p.refFile)), { windows: true });
  const c = await fingerprint(new Uint8Array(await readFile(p.file)));
  if (!o || !c) continue;
  const o2 = { ...o, colour: undefined }; const v = compareImages(o2, c);
  if (v.verdict === "no_copy" || v.verdict === "exact_file") continue;
  const w = compareImages(o, c);
  const k = `${p.split} ${p.label ? "pos" : "neg"} via=${v.via} colourRejects=${w.verdict === "no_copy"}`;
  t[k] = (t[k] ?? 0) + 1;
}
console.log(Object.entries(t).sort());
