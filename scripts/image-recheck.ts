/**
 * Re-run the photo verification of a saved benchmark run with the current comparison rules (free: image fetches
 * only, no search). Pages are read again, so results can differ when a page changed since the run.
 *   pnpm tsx scripts/image-recheck.ts --in <run dir> --out <dir>
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Budget } from "../src/discovery/budget";
import { mapLimit } from "../src/discovery/net";
import { isWithinDomains } from "../src/discovery/normalize";
import { checkPagePhoto, fetchPageImages, fingerprintUrl, type ImageFingerprint, type PhotoCheck } from "../src/discovery/photoMatch";
import { foundByPhoto, PLATFORM_DOMAINS } from "../src/discovery/score";
import type { Candidate } from "../src/discovery/types";

const { values } = parseArgs({ options: { in: { type: "string" }, out: { type: "string" } } });
if (!values.in || !values.out) throw new Error("--in and --out required");
await mkdir(values.out, { recursive: true });
for (const f of (await readdir(values.in)).filter((x) => x.endsWith(".json") && x !== "summary.json")) {
  const run = JSON.parse(await readFile(join(values.in, f), "utf8")) as { candidates: Candidate[] };
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 5000 });
  const prints = new Map<string, Promise<ImageFingerprint | undefined>>();
  const official = (u: string) => {
    if (!prints.has(u)) prints.set(u, fingerprintUrl(u, budget, { windows: true }));
    return prints.get(u) as Promise<ImageFingerprint | undefined>;
  };
  const todo = run.candidates.filter((c) => foundByPhoto(c) && c.photoCheck);
  await mapLimit(todo, 6, async (c) => {
    const listing = isWithinDomains(c.registrableDomain, PLATFORM_DOMAINS);
    const inspected = c.retrieval === "retrieved" && !listing ? (c.page?.imageUrls ?? []) : [];
    const images = inspected.length ? inspected : await fetchPageImages(c.url, budget);
    let best: PhotoCheck | undefined;
    for (const photo of [...new Set(c.provenance.filter((p) => p.source === "dataforseo_search_by_image").map((p) => p.query))].slice(0, 3)) {
      const o = await official(photo);
      if (!o || !images?.length) continue;
      const check = await checkPagePhoto(o, images, budget, { officialImage: photo });
      if (!best || check.matched || (!best.matched && (check.bestDistance ?? 64) + (check.bestPDistance ?? 64) < (best.bestDistance ?? 64) + (best.bestPDistance ?? 64))) best = check;
      if (check.matched) break;
    }
    c.photoCheck = { ...(best ?? { matched: false, verdict: "unverifiable", compared: 0, checkedAt: new Date().toISOString() }), source: c.photoCheck?.source };
  });
  await writeFile(join(values.out, f), JSON.stringify(run));
  console.error(`${f}: ${todo.length} rechecked`);
}
