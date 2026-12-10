import type { UsageRow } from "./budget";
import type { BrandProfile, Candidate } from "./types";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);

/** Defanged URL text: reports must never make suspicious links one click away. */
const defang = (u: string) => esc(u.replace(/^http/, "hxxp").replace(/\./g, "[.]"));

const LABEL: Record<string, string> = {
  suspected_fake_webshop: "Suspected fake webshop",
  suspected_impersonation: "Suspected impersonation",
  insufficient_evidence: "Insufficient evidence",
  parked_or_for_sale: "Parked / for sale",
  inactive_or_suspended: "Inactive / suspended (historical)",
  no_website: "Registered, no website",
  unrelated_business: "Unrelated business",
  coupon_or_deal_site: "Coupon / deal site",
  potential_legitimate_reseller: "Potential legitimate reseller",
  authorized_or_brand_owned: "Brand-owned / authorized",
  compatible_accessory: "Compatible third-party accessory",
  secondhand_resale: "Second-hand resale",
  official: "Official",
};

export function renderReport(brand: BrandProfile, all: Candidate[], metrics: Record<string, unknown>, usage: UsageRow[]): string {
  const ranked = [...all].sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0));
  const queue = ranked.filter((c) => (c.assessment?.score ?? 0) >= 30);
  const watch = ranked.filter((c) => !queue.includes(c) && (c.assessment?.score ?? 0) >= 15);
  const row = (c: Candidate) => `<tr>
<td><b>${esc(c.assessment?.score ?? "")}</b></td>
<td>${esc(LABEL[c.assessment?.category ?? ""] ?? c.assessment?.category ?? "unassessed")}</td>
<td class="mono">${defang(c.registrableDomain)}${c.page?.finalUrl && !c.page.finalUrl.includes(c.registrableDomain) ? `<br><small>→ ${defang(c.page.finalUrl)}</small>` : ""}</td>
<td>${esc(c.title ?? "")}</td>
<td><small>${esc(c.domain?.registeredAt?.slice(0, 10) ?? "?")} · ${esc(c.domain?.registrar ?? "")} ${c.domain?.archivedSnapshot ? `· archived ${esc(c.domain.archivedSnapshot.timestamp.slice(0, 8))}` : ""} ${c.domain?.ipNetwork ? `· ${esc(c.domain.ipNetwork)} ${esc(c.domain.ipCountry ?? "")}` : ""}</small></td>
<td><small>${(c.assessment?.signals ?? []).map(esc).join("<br>")}</small></td>
<td><small>${c.provenance.map((p) => `${esc(p.source)}: ${esc(p.query)}`).join("<br>")}</small></td>
</tr>`;
  const head = `<tr><th>Priority</th><th>Assessment</th><th>Domain</th><th>Page title</th><th>Registration / hosting</th><th>Observed signals</th><th>Provenance</th></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Unfake discovery PoC: ${esc(brand.name)}</title>
<style>
:root{--fg:#0f1712;--muted:#5b6660;--line:#e3e8e5;--accent:#0f9d6b}
body{font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:var(--fg);max-width:1200px;margin:32px auto;padding:0 16px}
h1{font-size:24px;margin:0}h2{font-size:17px;margin-top:32px;border-bottom:1px solid var(--line);padding-bottom:6px}
.tag{color:var(--accent);font-weight:600}.muted{color:var(--muted)}table{border-collapse:collapse;width:100%}
td,th{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}th{font-size:12px;color:var(--muted)}
.mono{font-family:ui-monospace,monospace;font-size:12px}.box{background:#f6f8f7;border:1px solid var(--line);padding:12px 16px;border-radius:6px}
</style></head><body>
<p class="tag">Unfake · discovery proof of concept · internal research</p>
<h1>${esc(brand.name)}</h1>
<p class="muted">Generated ${esc(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC. Research example; not a customer; no enforcement authorization.</p>
<div class="box"><b>Read this first.</b> Every row is an <i>investigation candidate</i> found with automated, deterministic checks.
Nothing here is confirmed infringement or fraud. Priority is an ordering for human review, not a probability.
URLs are defanged (hxxp, [.]) on purpose: open suspicious sites only in an isolated browser.</div>
<h2>Run metrics</h2><table>${Object.entries(metrics).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="mono">${esc(v)}</td></tr>`).join("")}</table>
<h2>External requests</h2><table><tr><th>Provider</th><th>Kind</th><th>Requests</th><th>Errors</th><th>Est. USD</th></tr>
${usage.map((u) => `<tr><td>${esc(u.provider)}</td><td>${esc(u.kind)}</td><td>${u.requests}</td><td>${u.errors}</td><td>${u.estUsd.toFixed(4)}</td></tr>`).join("")}</table>
<h2>Review queue (priority ≥ 30): ${queue.length}</h2><table>${head}${queue.map(row).join("")}</table>
<h2>Watchlist (priority 15–29): ${watch.length}</h2><table>${head}${watch.map(row).join("")}</table>
<h2>Other candidates (dismissed / official / brand-owned): ${all.length - queue.length - watch.length}</h2><table>${head}${ranked.filter((c) => !queue.includes(c) && !watch.includes(c)).map(row).join("")}</table>
<h2>Limitations</h2><ul>
<li>Domain discovery only covers generated lookalikes, a free sample feed of newly registered domains, and whatever search APIs were configured for this run.</li>
<li>Pages are fetched once, without JavaScript, from a datacenter IP. Fake shops often cloak or block bots, so "unavailable" is not "clean".</li>
<li>RDAP registration dates are unavailable for some ccTLDs; registrant identity is not collected.</li>
</ul></body></html>`;
}
