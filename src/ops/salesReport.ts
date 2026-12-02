/**
 * Sales (teaser) report for a prospect: shows WHAT we found for their brand (platform, kind of abuse, a photo of
 * the product, prices) without WHERE (no URLs, domains, shop or seller names, account handles, page titles), so
 * the prospect sees the problem but needs Unfake to act on it. Built only from findings a human confirmed.
 *
 * Pure: no I/O. Images are fetched and re-encoded separately (reportImage.ts) and passed in as data URIs.
 */
import type { Candidate } from "../discovery/types";
import type { Json } from "../lib/database.types";
import { isPlatformUrl } from "../lib/platformLink";

export interface SalesFindingRow {
  id: string;
  url: string;
  registrable_domain: string;
  first_seen: string;
  category: string | null;
  score: number;
  facts: Json;
}

export type PlatformKind = "marketplace" | "social" | "search" | "webshop";

export interface SalesItem {
  id: string;
  platform: string;
  platformKind: PlatformKind;
  kind: string;
  firstSeen: string;
  price?: { amount: number; currency: string };
  /** Percentage below the brand's own price (official list) or the old price on the page. */
  pctBelow?: number;
  pctBelowOf?: "official" | "old_price";
  /** Image sources to try, best first. Internal only: never rendered. */
  imageUrls: string[];
  /** The finding's URL. Rendered only when the report is made with links. */
  url: string;
}

export interface SalesReport {
  brand: string;
  total: number;
  platforms: [string, number][];
  kinds: [string, number][];
  maxPctBelow?: number;
  /** Unreviewed or watched findings at review priority: threats still being investigated (not confirmed). */
  pending: number;
  items: SalesItem[];
}

const PLATFORMS: [RegExp, string, PlatformKind][] = [
  [/^alibaba\.com$/, "Alibaba", "marketplace"],
  [/^aliexpress\.[a-z.]+$/, "AliExpress", "marketplace"],
  [/^amazon\.[a-z.]+$/, "Amazon", "marketplace"],
  [/^bol\.com$/, "bol", "marketplace"],
  [/^temu\.com$/, "Temu", "marketplace"],
  [/^dhgate\.com$/, "DHgate", "marketplace"],
  [/^ebay\.[a-z.]+$/, "eBay", "marketplace"],
  [/^marktplaats\.nl$/, "Marktplaats", "marketplace"],
  [/^2dehands\.be$/, "2dehands", "marketplace"],
  [/^vinted\.[a-z.]+$/, "Vinted", "marketplace"],
  [/^etsy\.com$/, "Etsy", "marketplace"],
  [/^wish\.com$/, "Wish", "marketplace"],
  [/^shein\.com$/, "Shein", "marketplace"],
  [/^joom\.com$/, "Joom", "marketplace"],
  [/^made-in-china\.com$/, "Made-in-China", "marketplace"],
  [/^lightinthebox\.com$/, "LightInTheBox", "marketplace"],
  [/^kaufland\.[a-z.]+$/, "Kaufland", "marketplace"],
  [/^cdiscount\.com$/, "Cdiscount", "marketplace"],
  [/^allegro\.pl$/, "Allegro", "marketplace"],
  [/^fruugo\.[a-z.]+$/, "Fruugo", "marketplace"],
  [/^instagram\.com$/, "Instagram", "social"],
  [/^facebook\.com$/, "Facebook", "social"],
  [/^tiktok\.com$/, "TikTok", "social"],
  [/^pinterest\.[a-z.]+$/, "Pinterest", "social"],
  [/^youtube\.com$/, "YouTube", "social"],
  [/^google\.[a-z.]+$/, "Google Shopping", "search"],
];

/** Platform name for a registrable domain. Any other domain is a stand-alone webshop, shown without its name. */
export function platformOf(domain: string): { name: string; kind: PlatformKind } {
  const d = domain.toLowerCase();
  for (const [re, name, kind] of PLATFORMS) if (re.test(d)) return { name, kind };
  return { name: "Losse webshop", kind: "webshop" };
}

const httpsUrl = (u: unknown): string | undefined => {
  if (typeof u !== "string") return undefined;
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : undefined;
  } catch {
    return undefined;
  }
};

export function salesItem(row: SalesFindingRow): SalesItem {
  const facts = (row.facts ?? {}) as Partial<Candidate>;
  const p = platformOf(row.registrable_domain);
  const platform = facts.ad ? "Facebook / Instagram" : p.name;
  const platformKind: PlatformKind = facts.ad ? "social" : p.kind;
  const photoMatch = (facts.provenance ?? []).some((x) => x.source === "dataforseo_search_by_image");
  const kind = facts.ad
    ? "Advertentie"
    : photoMatch
      ? "Gebruikt jouw productfoto"
      : row.category === "suspected_fake_webshop"
        ? "Nepwebshop"
        : row.category === "suspected_impersonation"
          ? "Imitatie van je merk"
          : row.category === "suspected_copied_content"
            ? "Gekopieerde content"
            : platformKind === "social"
              ? "Aanbod via social media"
              : "Namaakaanbod";

  // Product on the page: one that names the brand and has a price, else any with a price or image.
  const products = facts.page?.products ?? [];
  const product = products.find((x) => x.mentionsBrand && x.price !== undefined) ?? products.find((x) => x.price !== undefined) ?? products.find((x) => x.image);
  let price: SalesItem["price"];
  if (facts.price !== undefined && facts.price > 0) price = { amount: facts.price, currency: facts.currency ?? "EUR" };
  else if (product?.price !== undefined && product.price > 0) price = { amount: product.price, currency: product.currency };
  let pctBelow: number | undefined;
  let pctBelowOf: SalesItem["pctBelowOf"];
  if (product?.official && product.official.pctBelow > 0) [pctBelow, pctBelowOf] = [product.official.pctBelow, "official"];
  else if (product?.discountPct && product.discountPct > 0) [pctBelow, pctBelowOf] = [product.discountPct, "old_price"];

  const imageUrls = [facts.imageUrl, product?.image, ...products.filter((x) => x.mentionsBrand).map((x) => x.image)]
    .map(httpsUrl)
    .filter((u): u is string => !!u);
  return { id: row.id, url: row.url, platform, platformKind, kind, firstSeen: row.first_seen, price, pctBelow, pctBelowOf, imageUrls: [...new Set(imageUrls)].slice(0, 3) };
}

const tally = (xs: string[]): [string, number][] => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

/** Report model from confirmed findings. `maxItems` cards are shown; the counts cover all of them. */
export function buildSalesReport(brand: string, rows: SalesFindingRow[], maxItems = 12, pending = 0): SalesReport {
  const all = rows.map(salesItem);
  // Show a varied selection: best-scored first, but one per platform before a second from the same platform.
  const byScore = rows.map((r, i) => ({ r, item: all[i] as SalesItem })).sort((a, b) => b.r.score - a.r.score);
  const picked: SalesItem[] = [];
  const seen = new Map<string, number>();
  for (let round = 0; picked.length < Math.min(maxItems, all.length); round++) {
    for (const { item } of byScore) {
      if (picked.length >= maxItems) break;
      if (picked.includes(item) || (seen.get(item.platform) ?? 0) > round) continue;
      seen.set(item.platform, (seen.get(item.platform) ?? 0) + 1);
      picked.push(item);
    }
  }
  const pcts = all.map((i) => i.pctBelow).filter((n): n is number => n !== undefined);
  return {
    brand,
    total: all.length,
    platforms: tally(all.map((i) => i.platform)),
    kinds: tally(all.map((i) => i.kind)),
    maxPctBelow: pcts.length ? Math.max(...pcts) : undefined,
    pending,
    items: picked,
  };
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);

const money = (p: { amount: number; currency: string }) => {
  try {
    return new Intl.NumberFormat("nl-NL", { style: "currency", currency: p.currency || "EUR" }).format(p.amount);
  } catch {
    return `${p.amount.toFixed(2)} ${p.currency}`;
  }
};
const monthNl = (iso: string) => new Date(iso).toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "Europe/Amsterdam" });
const dateNl = (d: Date) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Amsterdam" });

/** URL without scheme, "www." and query string; long paths cut in the middle. */
export const shortUrl = (u: string) => {
  try {
    const x = new URL(u);
    const t = `${x.hostname.replace(/^www\./, "")}${x.pathname === "/" ? "" : x.pathname}`;
    return t.length > 70 ? `${t.slice(0, 48)}…${t.slice(-18)}` : t;
  } catch {
    return u.slice(0, 70);
  }
};

const listNl = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} en ${xs[xs.length - 1]}`);

/** Inline handler for the print button; its CSP hash is computed by the route. */
export const PRINT_HANDLER = "window.print()";

const LOCK = `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M4.5 7V5a3.5 3.5 0 1 1 7 0v2h.5A1 1 0 0 1 13 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h.5Zm1.5 0h4V5a2 2 0 1 0-4 0v2Z"/></svg>`;

export interface RenderOptions {
  generatedAt: Date;
  contactEmail?: string | null;
  siteUrl?: string;
  /** Screen-only toolbar link to download this report as a file; left out in the downloaded file itself. */
  downloadHref?: string;
  /** Show each finding's URL (platform listings as links, other sites as plain text). Off = teaser without links. */
  showLinks?: boolean;
}

/** Self-contained HTML (inline CSS, images as data URIs): can be emailed, opened offline, or printed to PDF. */
export function renderSalesReport(r: SalesReport, images: Map<string, string>, o: RenderOptions): string {
  const topPlatforms = r.platforms.map(([p]) => p).filter((p) => p !== "Losse webshop").slice(0, 3);
  const webshops = r.platforms.find(([p]) => p === "Losse webshop")?.[1] ?? 0;
  const where = [...topPlatforms, ...(webshops ? [webshops === 1 ? "een losse webshop" : `${webshops} losse webshops`] : [])];
  const maxCount = Math.max(1, ...r.platforms.map(([, n]) => n));
  const card = (i: SalesItem) => {
    const img = images.get(i.id);
    return `<article class="card">
<div class="ph">${img ? `<img src="${img}" alt="Gevonden product">` : `<div class="noimg"><span>${esc(i.platform)}</span></div>`}<span class="pill">${esc(i.platform)}</span></div>
<div class="body"><p class="kind">${esc(i.kind)}</p>
${i.price ? `<p class="price">${esc(money(i.price))}${i.pctBelow ? ` <span class="off">−${i.pctBelow}%</span>` : ""}</p>${i.pctBelow ? `<p class="small">${i.pctBelowOf === "official" ? "onder jouw eigen prijs" : "korting volgens de aanbieder"}</p>` : ""}` : ""}
<p class="small">Gevonden in ${esc(monthNl(i.firstSeen))}</p>
${o.showLinks ? `<p class="url">${isPlatformUrl(i.url) ? `<a href="${esc(i.url)}">${esc(shortUrl(i.url))}</a>` : esc(shortUrl(i.url))}</p>` : `<p class="locked">${LOCK} Link en verkoper bij Unfake bekend</p>`}</div></article>`;
  };
  const more = r.total - r.items.length;
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Scanrapport ${esc(r.brand)} · Unfake</title>
<style>
:root{--ink:#0b0f0d;--fg:#14201a;--muted:#5d6b64;--line:#e4ebe7;--mint:#7ee2aa;--deep:#0f9d6b;--soft:#f3f8f5}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#fff;color:var(--fg);font:15px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
.wrap{max-width:1040px;margin:0 auto;padding:0 24px}
header.top{background:var(--ink);color:#e9f3ee;padding:22px 0 56px}
.bar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.logo{font-weight:800;font-size:24px;letter-spacing:-.02em;color:#fff}.logo i{color:var(--mint);font-style:normal}
.conf{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#9fb3a9}
.hero{margin-top:44px}.eyebrow{color:var(--mint);font-weight:600;margin:0 0 8px}
h1{font-size:44px;line-height:1.08;letter-spacing:-.025em;margin:0;max-width:820px;color:#fff}
.lead{color:#c3d3cb;font-size:18px;max-width:700px;margin:16px 0 0}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:-32px}.stats.four{grid-template-columns:repeat(4,1fr)}
.stat.hot b{color:#b4261a}
.url{margin:12px 0 0;padding-top:10px;border-top:1px dashed var(--line);font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted);word-break:break-all}.url a{color:var(--deep)}
.pending{display:flex;gap:18px;align-items:center;margin:20px 0 0;border:1px solid #f3c9c2;background:#fff6f4;border-radius:14px;padding:18px 22px}
.pending b{font-size:40px;line-height:1;color:#b4261a;letter-spacing:-.02em}.pending p{margin:0;color:var(--fg)}
.stat{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;box-shadow:0 6px 24px rgba(11,15,13,.06)}
.stat b{display:block;font-size:34px;line-height:1.1;letter-spacing:-.02em}.stat span{color:var(--muted);font-size:14px}
h2{font-size:22px;letter-spacing:-.01em;margin:44px 0 14px}
.split{display:grid;grid-template-columns:1fr 1fr;gap:24px}
.panel{border:1px solid var(--line);border-radius:14px;padding:18px 20px}
.row{display:grid;grid-template-columns:150px 1fr 32px;align-items:center;gap:10px;margin:8px 0;font-size:14px}
.track{height:10px;background:var(--soft);border-radius:6px;overflow:hidden}.fill{height:100%;background:var(--deep);border-radius:6px}
.n{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.chips{display:flex;flex-wrap:wrap;gap:8px}.chip{background:var(--soft);border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:14px}.chip b{margin-left:6px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.card{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#fff;break-inside:avoid}
.ph{position:relative;aspect-ratio:4/3;background:var(--soft);display:flex;align-items:center;justify-content:center}
.ph img{width:100%;height:100%;object-fit:contain;background:#fff}
.noimg{color:var(--muted);font-weight:700;font-size:20px}
.pill{position:absolute;left:10px;top:10px;background:var(--ink);color:#fff;font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px}
.body{padding:14px 16px 16px}.kind{font-weight:700;margin:0 0 4px}.price{margin:0;font-size:18px;font-weight:700}
.off{background:#ffe7e3;color:#b4261a;font-size:13px;padding:2px 8px;border-radius:999px;vertical-align:2px}
.small{color:var(--muted);font-size:13px;margin:2px 0 0}
.locked{display:flex;gap:6px;align-items:center;color:var(--muted);font-size:12px;margin:12px 0 0;padding-top:10px;border-top:1px dashed var(--line)}
.more{margin:16px 0 0;color:var(--muted)}
.cta{margin:48px 0 0;background:var(--ink);color:#e9f3ee;border-radius:18px;padding:32px}
.cta h2{color:#fff;margin:0 0 6px}.cta p{color:#c3d3cb;margin:0;max-width:720px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:22px}
.step{border:1px solid #24312b;border-radius:12px;padding:16px}.step b{color:var(--mint);display:block;margin-bottom:4px}
.contact{margin-top:22px;font-weight:600;color:#fff}.contact a{color:var(--mint)}
footer{color:var(--muted);font-size:12px;padding:28px 0 40px}
.tools{display:flex;gap:8px;margin-top:16px}
.tools a,.tools button{font:600 14px/1 inherit;font-family:inherit;background:var(--deep);color:#fff;border:0;border-radius:10px;padding:12px 16px;text-decoration:none;cursor:pointer;}
@media (max-width:760px){h1{font-size:32px}.stats,.stats.four,.split,.steps{grid-template-columns:1fr}.grid{grid-template-columns:1fr 1fr}.row{grid-template-columns:110px 1fr 28px}}
@media (max-width:480px){.grid{grid-template-columns:1fr}.wrap{padding:0 16px}}
@media print{
@page{size:A4;margin:12mm}
body{font-size:11px}.wrap{max-width:none;padding:0}.tools{display:none}
header.top{background:none;color:var(--fg);padding:0 0 14px;border-bottom:3px solid var(--deep)}
.logo{color:var(--ink)}.logo i{color:var(--deep)}.conf{color:var(--muted)}
.hero{margin-top:14px}.eyebrow{color:var(--deep)}h1{color:var(--ink);font-size:24px;max-width:none}.lead{color:var(--fg);font-size:12px;max-width:none;margin-top:8px}
.stats,.stats.four{margin-top:14px;gap:8px;grid-template-columns:repeat(4,1fr)}.stat{box-shadow:none;padding:10px 12px}.stat b{font-size:22px}.stat span{font-size:11px}
h2{font-size:15px;margin:18px 0 8px;break-after:avoid}.split{grid-template-columns:1fr 1fr;gap:14px}.panel{padding:10px 12px}.row{margin:4px 0;font-size:11px;grid-template-columns:110px 1fr 24px}
.grid{grid-template-columns:repeat(4,1fr);gap:8px}.card{break-inside:avoid;border-radius:8px}.ph{aspect-ratio:1/1}.noimg{font-size:13px}
.body{padding:8px 10px}.price{font-size:13px}.small,.locked,.url{font-size:9px}.pill{font-size:9px;padding:2px 7px}
.pending{break-inside:avoid;padding:10px 14px}.pending b{font-size:26px}
.cta{background:none;color:var(--fg);border:2px solid var(--deep);break-inside:avoid;padding:16px;margin-top:18px}.cta h2{color:var(--ink);margin-top:0}.cta p{color:var(--fg)}
.steps{grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.step{border-color:var(--line);padding:10px}.step b{color:var(--deep)}.contact,.contact a{color:var(--deep)}
footer{padding:10px 0 0}
}
</style></head><body>
<header class="top"><div class="wrap">
<div class="bar"><span class="logo">unfake<i>.</i></span><span class="conf">Vertrouwelijk · scanrapport · ${esc(dateNl(o.generatedAt))}</span></div>
${o.downloadHref ? `<div class="tools"><a href="${esc(o.downloadHref)}">Download</a><button type="button" onclick="${PRINT_HANDLER}">Print / PDF</button></div>` : ""}
<div class="hero"><p class="eyebrow">Scanrapport voor ${esc(r.brand)}</p>
<h1>We vonden ${r.total} ${r.total === 1 ? "plek" : "plekken"} waar ${esc(r.brand)} wordt nagemaakt of misbruikt.</h1>
<p class="lead">${where.length ? `Onder meer op ${esc(listNl(where))}.` : ""} Elke vondst is door ons team beoordeeld.${r.pending ? ` En we zijn nog niet klaar: nog ${r.pending} mogelijke ${r.pending === 1 ? "dreiging staat" : "dreigingen staan"} klaar voor onderzoek.` : ""} ${o.showLinks ? "Hieronder zie je wat we vonden en waar." : "Hieronder zie je wat we vonden; de links, verkopers en het bewijs delen we zodra we voor je aan de slag gaan."}</p></div>
</div></header>
<main class="wrap">
<section class="stats${r.pending ? " four" : ""}">
<div class="stat"><b>${r.total}</b><span>bevestigde ${r.total === 1 ? "vondst" : "vondsten"}</span></div>
<div class="stat"><b>${r.platforms.length}</b><span>${r.platforms.length === 1 ? "platform of kanaal" : "platforms en kanalen"}</span></div>
${r.maxPctBelow ? `<div class="stat"><b>tot −${r.maxPctBelow}%</b><span>goedkoper aangeboden</span></div>` : `<div class="stat"><b>${r.kinds.length}</b><span>${r.kinds.length === 1 ? "soort misbruik" : "soorten misbruik"}</span></div>`}
${r.pending ? `<div class="stat hot"><b>+${r.pending}</b><span>nog in onderzoek</span></div>` : ""}
</section>
<div class="split">
<div><h2>Waar we het vonden</h2><div class="panel">${r.platforms.map(([p, n]) => `<div class="row"><span>${esc(p)}</span><div class="track"><div class="fill" style="width:${Math.round((n / maxCount) * 100)}%"></div></div><span class="n">${n}</span></div>`).join("")}</div></div>
<div><h2>Wat we vonden</h2><div class="chips">${r.kinds.map(([k, n]) => `<span class="chip">${esc(k)}<b>${n}</b></span>`).join("")}</div></div>
</div>
<h2>Een greep uit de vondsten</h2>
<div class="grid">${r.items.map(card).join("")}</div>
${more > 0 ? `<p class="more">En nog ${more} andere bevestigde ${more === 1 ? "vondst" : "vondsten"}.</p>` : ""}
${r.pending ? `<div class="pending"><b>${r.pending}</b><p><strong>Mogelijke dreigingen die nog op onderzoek wachten.</strong> Onze scan vond meer verdachte aanbiedingen, webshops en accounts rond ${esc(r.brand)}. Die beoordelen we één voor één zodra we voor je aan de slag gaan.</p></div>` : ""}
<section class="cta"><h2>Zo halen we dit offline</h2>
<p>Unfake zoekt continu naar namaak, nepwebshops en misbruik van je merk, en laat het weghalen. Jij houdt de regie: we dienen niets in zonder jouw akkoord.</p>
<div class="steps">
<div class="step"><b>1. Bewijs</b>Per vondst leggen we vast wat er te zien is, met screenshots en tijdstempels.</div>
<div class="step"><b>2. Verwijderen</b>Na jouw akkoord dienen we het verwijderverzoek in bij het platform, de registrar of de hoster.</div>
<div class="step"><b>3. Blijven volgen</b>We controleren of het echt weg is en houden nieuwe vondsten in de gaten.</div>
</div>
${o.contactEmail || o.siteUrl ? `<p class="contact">${o.contactEmail ? `<a href="mailto:${esc(o.contactEmail)}">${esc(o.contactEmail)}</a>` : ""}${o.contactEmail && o.siteUrl ? " · " : ""}${o.siteUrl ? `<a href="${esc(o.siteUrl)}">${esc(o.siteUrl.replace(/^https?:\/\//, ""))}</a>` : ""}</p>` : ""}
</section>
</main>
<footer class="wrap">Unfake · Protect what's real. Dit rapport is vertrouwelijk en alleen bedoeld voor ${esc(r.brand)}.</footer>
</body></html>`;
}
