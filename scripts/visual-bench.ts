/**
 * Standalone visual discovery benchmark (not part of the production engine). Sends the same 50 reference photos
 * (.cache/vb/refs.json, 10 core products x 5 research brands, chosen by hand) to each image search provider and keeps
 * the raw API responses in .cache/vb/raw/<provider>/<n>.json. Paid calls only for providers whose key is set.
 *
 *   pnpm tsx scripts/visual-bench.ts fetch --provider dataforseo|serpapi_exact|serpapi_products|gcv
 *   pnpm tsx scripts/visual-bench.ts normalize        (.cache/vb/results.json: one row per provider/ref/rank)
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { provider: { type: "string" }, only: { type: "string" } } });
const DIR = ".cache/vb";
interface Ref {
  brand: string;
  idx: number;
  url: string;
  source: string;
  file: string;
}
const refs = JSON.parse(await readFile(join(DIR, "refs.json"), "utf8")) as Ref[];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const raw = (p: string) => join(DIR, "raw", p);

async function dataforseo(dir = "dataforseo", pages = 0) {
  const auth = `Basic ${Buffer.from(`${process.env.DATAFORSEO_LOGIN}:${process.env.DATAFORSEO_PASSWORD}`).toString("base64")}`;
  const base = "https://api.dataforseo.com/v3/serp/google/search_by_image";
  await mkdir(raw(dir), { recursive: true });
  const t0 = Date.now();
  // Resume: tasks saved while still queued are polled again by their id (no new charge).
  const queued = new Map<string, number>();
  for (const f of await readdir(raw(dir))) {
    const t = JSON.parse(await readFile(join(raw(dir), f), "utf8")).response?.tasks?.[0];
    if (t && (t.status_code === 40601 || t.status_code === 40602)) queued.set(t.id, Number(f.replace(".json", "")));
  }
  const res = queued.size ? undefined : await fetch(`${base}/task_post`, {
    method: "POST",
    headers: { authorization: auth, "content-type": "application/json" },
    body: JSON.stringify(refs
      .map((r, i) => ({ image_url: r.url, location_code: 2528, language_code: "nl", priority: 1, tag: String(i), ...(pages ? { max_crawl_pages: pages } : {}) }))
      .filter((t) => !values.only || values.only.split(",").includes(t.tag))),
  });
  const posted = res ? ((await res.json()) as { tasks: { id: string; status_code: number; data: { tag: string } }[] }) : { tasks: [] };
  const pending = new Map([...queued, ...posted.tasks.filter((t) => t.status_code === 20100).map((t) => [t.id, Number(t.data.tag)] as [string, number])]);
  console.error(`posted ${pending.size}/${refs.length}`);
  while (pending.size && Date.now() - t0 < 30 * 60_000) {
    await sleep(20000);
    for (const [id, i] of [...pending]) {
      const got = (await (await fetch(`${base}/task_get/advanced/${id}`, { headers: { authorization: auth } })).json()) as { tasks: { status_code: number; cost: number }[] };
      const t = got.tasks?.[0];
      // 40601/40602: still queued or being processed.
      if (t && t.status_code !== 40601 && t.status_code !== 40602) {
        await writeFile(join(raw(dir), `${i}.json`), JSON.stringify({ ms: Date.now() - t0, response: got }));
        pending.delete(id);
      }
    }
    console.error(`waiting for ${pending.size}`);
  }
}

async function serpapi(type: "exact_matches" | "products") {
  const key = process.env.SERPAPI_KEY;
  if (!key) throw new Error("SERPAPI_KEY missing");
  const dir = raw(`serpapi_${type === "exact_matches" ? "exact" : "products"}`);
  await mkdir(dir, { recursive: true });
  const done = new Set(await readdir(dir));
  for (const [i, r] of refs.entries()) {
    if (done.has(`${i}.json`) || (values.only && !values.only.split(",").includes(String(i)))) continue;
    const t = Date.now();
    const params = new URLSearchParams({ engine: "google_lens", url: r.url, type, hl: "nl", country: "nl", api_key: key });
    const res = await fetch(`https://serpapi.com/search.json?${params}`);
    const json = (await res.json()) as Record<string, unknown>;
    delete (json.search_parameters as Record<string, unknown> | undefined)?.api_key;
    await writeFile(join(dir, `${i}.json`), JSON.stringify({ ms: Date.now() - t, status: res.status, response: json }));
    console.error(i, res.status, Object.keys(json).join(","));
  }
}

async function gcv() {
  const key = process.env.GOOGLE_VISION_API_KEY;
  if (!key) throw new Error("GOOGLE_VISION_API_KEY missing");
  const dir = raw("gcv");
  await mkdir(dir, { recursive: true });
  const done = new Set(await readdir(dir));
  for (const [i, r] of refs.entries()) {
    if (done.has(`${i}.json`)) continue;
    const t = Date.now();
    // The image bytes we already hold (same picture for every provider), not a URL Google may fail to fetch.
    const content = (await readFile(r.file)).toString("base64");
    const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${key}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requests: [{ image: { content }, features: [{ type: "WEB_DETECTION", maxResults: 50 }], imageContext: { webDetectionParams: { includeGeoResults: true } } }] }),
    });
    await writeFile(join(dir, `${i}.json`), JSON.stringify({ ms: Date.now() - t, status: res.status, response: await res.json() }));
    console.error(i, res.status);
  }
}

export interface Row {
  provider: string;
  ref: number;
  brand: string;
  rank: number;
  url: string;
  host: string;
  title?: string;
  /** The provider's own label of the match, when it gives one (exact/partial/product/visual). */
  kind?: string;
  image?: string;
}

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

async function normalize() {
  const rows: Row[] = [];
  const read = async (p: string, i: number) => JSON.parse(await readFile(join(raw(p), `${i}.json`), "utf8").catch(() => "null"));
  for (const [i, r] of refs.entries()) {
    const push = (provider: string, list: Omit<Row, "provider" | "ref" | "brand" | "rank" | "host">[]) =>
      rows.push(...list.filter((x) => x.url).map((x, k) => ({ provider, ref: i, brand: r.brand, rank: k + 1, host: host(x.url), ...x })));
    const d = await read("dataforseo", i);
    const items = (d?.response?.tasks?.[0]?.result?.[0]?.items ?? []) as Record<string, unknown>[];
    push(
      "dataforseo",
      items.filter((x) => x.type === "organic" && !/^https?:\/\/([a-z]+\.)?google\./i.test(String(x.url))).map((x) => ({ url: String(x.url ?? ""), title: x.title as string, kind: "organic" })),
    );
    // The "images" block holds ~60 image matches per photo that the engine's parser ignored until 2026-12-08.
    push(
      "dataforseo_images",
      items
        .filter((x) => x.type === "images")
        .flatMap((x) => (x.items ?? []) as Record<string, string>[])
        .map((x) => ({ url: x.url ?? "", title: x.alt ?? undefined, kind: "image", image: x.image_url })),
    );
    const se = await read("serpapi_exact", i);
    push("serpapi_exact", ((se?.response?.exact_matches ?? []) as Record<string, string>[]).map((x) => ({ url: x.link ?? "", title: x.title, kind: "exact", image: x.image ?? x.thumbnail })));
    const sp = await read("serpapi_products", i);
    push("serpapi_products", ((sp?.response?.visual_matches ?? sp?.response?.products ?? []) as Record<string, string>[]).map((x) => ({ url: x.link ?? "", title: x.title, kind: "product", image: x.image ?? x.thumbnail })));
    const g = await read("gcv", i);
    const web = g?.response?.responses?.[0]?.webDetection ?? {};
    push(
      "gcv",
      ((web.pagesWithMatchingImages ?? []) as { url: string; pageTitle?: string; fullMatchingImages?: { url: string }[]; partialMatchingImages?: { url: string }[] }[]).map((p) => ({
        url: p.url,
        title: p.pageTitle?.replace(/<[^>]+>/g, ""),
        kind: p.fullMatchingImages?.length ? "full" : p.partialMatchingImages?.length ? "partial" : "page",
        image: p.fullMatchingImages?.[0]?.url ?? p.partialMatchingImages?.[0]?.url,
      })),
    );
  }
  await writeFile(join(DIR, "results.json"), JSON.stringify(rows));
  const by = (k: (r: Row) => string) => {
    const a: Record<string, number> = {};
    for (const r of rows) a[k(r)] = (a[k(r)] ?? 0) + 1;
    return Object.entries(a);
  };
  console.log("rows per provider", by((r) => r.provider));
  console.log("unique hosts per provider", Object.fromEntries([...new Set(rows.map((r) => r.provider))].map((p) => [p, new Set(rows.filter((r) => r.provider === p).map((r) => r.host)).size])));
}

const p = values.provider;
if (positionals[0] === "fetch" && p === "dataforseo") await dataforseo();
else if (positionals[0] === "fetch" && p === "dataforseo_deep") await dataforseo("dataforseo_deep", Number(process.env.DFS_PAGES ?? 10));
else if (positionals[0] === "fetch" && p === "serpapi_exact") await serpapi("exact_matches");
else if (positionals[0] === "fetch" && p === "serpapi_products") await serpapi("products");
else if (positionals[0] === "fetch" && p === "gcv") await gcv();
else if (positionals[0] === "normalize") await normalize();
else console.error("usage: fetch --provider dataforseo|serpapi_exact|serpapi_products|gcv | normalize");
