/**
 * Offline evaluation of the photo comparison (src/discovery/photoMatch.ts). No paid calls: official product photos
 * are read from research brands' own sites (fixtures/brands, not customers), copies are made locally with sharp, and
 * negatives are other photos of the same brand (same studio, background and product line: the hardest case) and of
 * other brands. Photos are cached in .cache/image-eval (not committed: they belong to the brands).
 *
 *   pnpm tsx scripts/image-eval.ts collect --brands mountainsflame,loop-earplugs,secrid,little-dutch,air-up
 *   pnpm tsx scripts/image-eval.ts eval [--real <pairs.json>]   (writes .cache/image-eval/results.json)
 *
 * References are split into a calibration half and a holdout half by a hash of their URL; thresholds are chosen on
 * calibration only and reported on holdout. Distances are bits of 64, not probabilities.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { Budget } from "../src/discovery/budget";
import { collectOfficialPhotos } from "../src/discovery/officialPhotos";
import { compareImages, dHash, fingerprint, fingerprintUrl, hamming, type ImageFingerprint, MATCH_CROP_MAX, MATCH_MAX_DHASH, MATCH_MAX_PHASH, PLAIN_BORDER, PLAIN_MAX, SAME_PHOTO_MAX_DISTANCE } from "../src/discovery/photoMatch";
import { safeFetch } from "../src/discovery/safeFetch";
import { BrandProfileSchema } from "../src/discovery/types";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { brands: { type: "string" }, max: { type: "string" }, real: { type: "string" }, extra: { type: "string" } } });
const DIR = ".cache/image-eval";

async function collect() {
  for (const id of (values.brands ?? "").split(",").filter(Boolean)) {
    const brand = BrandProfileSchema.parse(JSON.parse(await readFile(`fixtures/brands/${id}.json`, "utf8")));
    const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 400 });
    const r = await collectOfficialPhotos(brand, budget, { max: Number(values.max ?? 24), maxPages: 60, fingerprint: (u) => fingerprintUrl(u, budget) });
    const extra = values.extra ? (JSON.parse(await readFile(values.extra, "utf8")) as Record<string, string[]>)[id] ?? [] : [];
    const urls = [...r.photos, ...extra];
    console.error(`${id}: ${r.photos.length} site photos (+${extra.length} extra)${r.reason ? `; ${r.reason}` : ""}`);
    await mkdir(join(DIR, id), { recursive: true });
    const saved: { url: string; file: string; via: string }[] = [];
    for (const url of urls) {
      const res = await safeFetch(url, budget, { binary: true, maxBytes: 8_000_000, timeoutMs: 15000 }).catch(() => undefined);
      if (!res?.ok || !res.data || !/^image\//.test(res.contentType)) continue;
      const file = `${createHash("sha1").update(url).digest("hex").slice(0, 12)}.img`;
      await writeFile(join(DIR, id, file), res.data);
      saved.push({ url, file, via: r.photos.includes(url) ? "official_site" : "reseller_page" });
    }
    await writeFile(join(DIR, id, "refs.json"), JSON.stringify(saved, null, 1));
  }
}

type Kind =
  | "exact"
  | "jpeg_q35"
  | "resize_50"
  | "resize_25_jpeg"
  | "crop_center_10"
  | "crop_offset_25"
  | "mirror"
  | "watermark"
  | "text_banner"
  | "color_adjust"
  | "padding"
  | "mirror_crop_jpeg"
  | "webp_resize";

/** Local copies of a photo, as a copier would make them. */
async function transforms(buf: Buffer): Promise<{ kind: Kind; data: Buffer }[]> {
  const img = sharp(buf).rotate().flatten({ background: "#ffffff" });
  const { width = 800, height = 800 } = await img.clone().metadata();
  const w = Math.min(width, 1600);
  const h = Math.round((height * w) / width);
  const base = await img.clone().resize(w, h).png().toBuffer();
  const s = () => sharp(base);
  const svg = (body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
  const fs = Math.round(w / 9);
  return [
    { kind: "exact", data: buf },
    { kind: "jpeg_q35", data: await s().jpeg({ quality: 35 }).toBuffer() },
    { kind: "resize_50", data: await s().resize(Math.round(w / 2)).jpeg({ quality: 85 }).toBuffer() },
    { kind: "resize_25_jpeg", data: await s().resize(Math.round(w / 4)).jpeg({ quality: 70 }).toBuffer() },
    { kind: "crop_center_10", data: await s().extract({ left: Math.floor(w * 0.1), top: Math.floor(h * 0.1), width: Math.floor(w * 0.8), height: Math.floor(h * 0.8) }).jpeg().toBuffer() },
    { kind: "crop_offset_25", data: await s().extract({ left: Math.floor(w * 0.25), top: Math.floor(h * 0.05), width: Math.floor(w * 0.75), height: Math.floor(h * 0.8) }).jpeg().toBuffer() },
    { kind: "mirror", data: await s().flop().jpeg().toBuffer() },
    {
      kind: "watermark",
      data: await s()
        .composite([{ input: svg(`<text x="50%" y="55%" font-size="${fs}" font-family="sans-serif" fill="#000" fill-opacity="0.25" text-anchor="middle" transform="rotate(-25 ${w / 2} ${h / 2})">FIXTURE-SHOP</text>`) }])
        .jpeg()
        .toBuffer(),
    },
    {
      kind: "text_banner",
      data: await s()
        .composite([{ input: svg(`<rect y="${h * 0.82}" width="${w}" height="${h * 0.18}" fill="#d00"/><text x="50%" y="${h * 0.95}" font-size="${fs * 0.8}" font-family="sans-serif" fill="#fff" text-anchor="middle">-70% SALE</text>`) }])
        .jpeg()
        .toBuffer(),
    },
    { kind: "color_adjust", data: await s().modulate({ brightness: 1.12, saturation: 1.4, hue: 12 }).jpeg().toBuffer() },
    { kind: "padding", data: await s().extend({ top: Math.floor(h * 0.12), bottom: Math.round(h * 0.12), left: Math.floor(w * 0.12), right: Math.round(w * 0.12), background: "#f4f4f4" }).jpeg().toBuffer() },
    { kind: "mirror_crop_jpeg", data: await s().flop().extract({ left: Math.floor(w * 0.08), top: Math.floor(h * 0.08), width: Math.floor(w * 0.84), height: Math.floor(h * 0.84) }).jpeg({ quality: 50 }).toBuffer() },
    { kind: "webp_resize", data: await s().resize(Math.round(w * 0.6)).webp({ quality: 60 }).toBuffer() },
  ];
}

interface Pair {
  brand: string;
  split: "calibration" | "holdout";
  label: "copy" | "not_copy";
  kind: string;
  ref: string;
  other: string;
  /** Distances per variant (Pareto front of dHash/pHash pairs), for re-thresholding without re-hashing. */
  sha: boolean;
  /** A picture with a large plain border is involved: stricter limits apply (see compareImages). */
  plain: boolean;
  /** dHash distance of the full pictures (the rule before this change). */
  legacyD: number;
  front: [number, number][];
  cropFront: [number, number][];
}

const paretoFront = (all: [number, number][]) => {
  const front = all.filter(([d, q]) => !all.some(([d2, q2]) => d2 <= d && q2 <= q && (d2 < d || q2 < q)));
  return [...new Map(front.map((f) => [f.join(","), f])).values()];
};

/** (dHash, pHash) distances of the variants compareImages tries, as Pareto fronts: whole picture, and crops/windows. */
function distances(a: ImageFingerprint, b: ImageFingerprint): Omit<Pair, "brand" | "split" | "label" | "kind" | "ref" | "other"> {
  const dp = (x: { d: bigint; p: bigint }, y: { d: bigint; p: bigint }): [number, number] => [hamming(x.d, y.d), hamming(x.p, y.p)];
  const whole: [number, number][] = [dp(a.full, b.full), dp(a.mirrored, b.full)];
  if (a.trimmed && b.trimmed) whole.push(dp(a.trimmed, b.trimmed));
  const crop: [number, number][] = [...[...a.crops, ...a.windows].map((c) => dp(c, b.full)), ...b.crops.map((c) => dp(a.full, c))];
  if (a.trimmed) crop.push(dp(a.trimmed, b.full));
  if (b.trimmed) crop.push(dp(a.full, b.trimmed));
  return { sha: a.sha256 === b.sha256, plain: Math.max(a.border, b.border) >= PLAIN_BORDER, legacyD: -1, front: paretoFront(whole), cropFront: paretoFront(crop) };
}

const splitOf = (url: string) => (Number.parseInt(createHash("sha256").update(url).digest("hex").slice(0, 2), 16) % 2 === 0 ? "calibration" : "holdout");

async function build(): Promise<Pair[]> {
  const brands = (await readdir(DIR, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  const refs: { brand: string; url: string; fp: ImageFingerprint; legacy: bigint; file: string }[] = [];
  const pairs: Pair[] = [];
  let dupes = 0;
  for (const b of brands) {
    let list: { url: string; file: string }[] = [];
    try {
      list = JSON.parse(await readFile(join(DIR, b, "refs.json"), "utf8"));
    } catch {
      continue;
    }
    for (const r of list) {
      const buf = await readFile(join(DIR, b, r.file));
      const fp = await fingerprint(buf, { windows: true });
      if (!fp) continue;
      // The same photo twice (a reseller's copy of an official photo) is not a negative pair: keep one.
      if (refs.some((x) => x.brand === b && compareImages(x.fp, fp, { d: 8, p: 8 }).verdict !== "no_copy")) {
        dupes++;
        continue;
      }
      const legacy = (await dHash(buf)) as bigint;
      refs.push({ brand: b, url: r.url, fp, legacy, file: join(DIR, b, r.file) });
      for (const t of await transforms(buf)) {
        const f = await fingerprint(t.data);
        if (!f) continue;
        pairs.push({ brand: b, split: splitOf(r.url), label: "copy", kind: t.kind, ref: r.url, other: t.kind, ...distances(fp, f), legacyD: hamming(legacy, (await dHash(t.data)) as bigint) });
      }
    }
  }
  console.error(`${refs.length} reference photos (${dupes} repeats left out)`);
  // Negatives: every other photo of the same brand (hard: same studio and product line), and of other brands.
  for (const a of refs)
    for (const b of refs) {
      if (a === b || a.fp.sha256 === b.fp.sha256) continue;
      const same = a.brand === b.brand;
      // Other brands: a deterministic ~15% sample (the easy negatives; the same brand's photos are the hard ones).
      if (!same && (a.url > b.url || Number.parseInt(createHash("sha256").update(a.url + b.url).digest("hex").slice(0, 2), 16) > 38)) continue;
      // Both halves in the same split, so holdout photos never calibrate thresholds.
      if (splitOf(a.url) !== splitOf(b.url)) continue;
      pairs.push({ brand: a.brand, split: splitOf(a.url), label: "not_copy", kind: same ? "same_brand_other_photo" : "other_brand_photo", ref: a.file, other: b.file, ...distances(a.fp, b.fp), legacyD: hamming(a.legacy, b.legacy) });
      // And the copier's edits applied to another photo must not make it match either (mirror of another photo).
    }
  return pairs;
}

type Rule = (p: Pair) => boolean;
const ruleFor =
  (td: number, tp: number, cd = MATCH_CROP_MAX.d, cp = MATCH_CROP_MAX.p): Rule =>
  (p) => {
    const lim = (x: number, y: number): [number, number] => (p.plain ? [Math.min(x, PLAIN_MAX.d), Math.min(y, PLAIN_MAX.p)] : [x, y]);
    const [maxD, maxP] = lim(td, tp);
    const [cD, cP] = lim(Math.min(cd, td), Math.min(cp, tp));
    return p.sha || p.front.some(([d, q]) => d <= maxD && q <= maxP) || p.cropFront.some(([d, q]) => d <= cD && q <= cP);
  };
/** The rule before this change: dHash of the full picture only, at most 10 bits. */
const legacy: Rule = (p) => p.sha || p.legacyD <= SAME_PHOTO_MAX_DISTANCE;

function measure(pairs: Pair[], rule: Rule) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const p of pairs) {
    const hit = rule(p);
    if (p.label === "copy") hit ? tp++ : fn++;
    else hit ? fp++ : tn++;
  }
  return { tp, fp, fn, tn, precision: tp + fp ? tp / (tp + fp) : 1, recall: tp + fn ? tp / (tp + fn) : 0, n: pairs.length };
}

async function evaluate() {
  const pairs = await build();
  const cal = pairs.filter((p) => p.split === "calibration");
  const hold = pairs.filter((p) => p.split === "holdout");
  // Threshold choice on calibration only: among limits without a false positive, the strictest pair whose recall is
  // within one point of the best (a margin against a calibration set that happens to lack close negatives).
  const grid: { td: number; tp: number; recall: number }[] = [];
  for (let td = 4; td <= 20; td++)
    for (let tq = 4; tq <= 24; tq++) {
      const m = measure(cal, ruleFor(td, tq));
      if (m.fp === 0) grid.push({ td, tp: tq, recall: m.recall });
    }
  const top = Math.max(...grid.map((g) => g.recall));
  const best = grid.filter((g) => g.recall >= top - 0.01).sort((a, b) => a.td + a.tp - (b.td + b.tp) || b.recall - a.recall)[0] as { td: number; tp: number; recall: number };
  const chosen = ruleFor(best.td, best.tp);
  const byKind = (set: Pair[], rule: Rule) =>
    Object.fromEntries(
      [...new Set(set.map((p) => p.kind))].map((k) => {
        const s = set.filter((p) => p.kind === k);
        const hits = s.filter(rule).length;
        return [k, `${hits}/${s.length}`];
      }),
    );
  const out = {
    chosen: { maxDHash: best.td, maxPHash: best.tp },
    pairs: { calibration: cal.length, holdout: hold.length, copies: pairs.filter((p) => p.label === "copy").length, notCopies: pairs.filter((p) => p.label === "not_copy").length },
    brands: [...new Set(pairs.map((p) => p.brand))],
    production: { limits: { whole: [MATCH_MAX_DHASH, MATCH_MAX_PHASH], crop: [MATCH_CROP_MAX.d, MATCH_CROP_MAX.p] }, holdout: measure(hold, ruleFor(MATCH_MAX_DHASH, MATCH_MAX_PHASH)), holdoutByKind: byKind(hold, ruleFor(MATCH_MAX_DHASH, MATCH_MAX_PHASH)) },
    calibration: { after: measure(cal, chosen), before: measure(cal, legacy) },
    holdout: { after: measure(hold, chosen), before: measure(hold, legacy) },
    holdoutByKindAfter: byKind(hold, chosen),
    holdoutByKindBefore: byKind(hold, legacy),
    falsePositivesHoldout: hold.filter((p) => p.label === "not_copy" && chosen(p)).slice(0, 20),
    falseNegativesHoldout: hold.filter((p) => p.label === "copy" && !chosen(p)).slice(0, 30).map((p) => ({ kind: p.kind, ref: p.ref, front: p.front, cropFront: p.cropFront })),
    hardestNegatives: pairs
      .filter((p) => p.label === "not_copy")
      .map((p) => ({ ...p, worst: Math.min(...[...p.front, ...p.cropFront].map(([d, q]) => Math.max(d, q))) }))
      .sort((a, b) => a.worst - b.worst)
      .slice(0, 10),
  };
  await writeFile(join(DIR, "results.json"), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...out, falsePositivesHoldout: out.falsePositivesHoldout.length, hardestNegatives: out.hardestNegatives.map((h) => ({ kind: h.kind, brand: h.brand, front: h.front })), falseNegativesHoldout: out.falseNegativesHoldout.length }, null, 1));
}

if (positionals[0] === "collect") await collect();
else if (positionals[0] === "eval") await evaluate();
else console.error("usage: image-eval collect --brands a,b | eval");
