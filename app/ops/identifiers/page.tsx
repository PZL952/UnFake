import Link from "next/link";
import { Badge, Card, Defanged, fmtDate } from "@/components/ui";
import { IDENTIFIER_LABEL, type IdentifierKind, legalEntities, SPECIFIC_KINDS } from "@/discovery/siteIds";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Identifiers" };

type Row = { kind: string; value: string; registrable_domain: string; role: string; brand_id: string; source_url: string | null; first_seen: string; last_seen: string; brands: { name: string } | null };
const SELECT = "kind, value, registrable_domain, role, brand_id, source_url, first_seen, last_seen, brands(name)";
const label = (k: string) => IDENTIFIER_LABEL[k as IdentifierKind] ?? k;

/**
 * Search the identifier store: a tracking/pixel/consent/shop id, KvK/VAT number or company name finds every site
 * (any brand) where it was seen; a domain shows its identifiers and the other sites that share them.
 */
export default async function Identifiers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw } = await searchParams;
  // Letters, digits and a few separators only: the value goes into an equality filter, never a pattern.
  const q = (raw ?? "").trim().replace(/[^\p{L}0-9 ._:/&-]/gu, "").slice(0, 120);
  const { db } = await requireStaff();
  const isDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(q) && !/^(G|UA|AW|GTM)-/i.test(q);
  let own: Row[] = [];
  let shared: Row[] = [];
  if (q && isDomain) {
    const { data } = await db.from("site_identifiers").select(SELECT).eq("registrable_domain", q.toLowerCase()).order("kind").limit(500);
    own = (data ?? []) as Row[];
    const values = [...new Set(own.filter((r) => SPECIFIC_KINDS.has(r.kind as IdentifierKind)).map((r) => r.value))].slice(0, 200);
    if (values.length) {
      const { data: s } = await db.from("site_identifiers").select(SELECT).in("value", values).neq("registrable_domain", q.toLowerCase()).limit(1000);
      shared = ((s ?? []) as Row[]).filter((r) => own.some((o) => o.kind === r.kind && o.value === r.value));
    }
  } else if (q) {
    // Company names are stored normalized ("fixture toys bv"); VAT numbers without spaces or dots.
    const variants = [...new Set([q, q.toUpperCase().replace(/[\s.]/g, ""), ...legalEntities(q)])];
    const { data } = await db.from("site_identifiers").select(SELECT).in("value", variants).order("last_seen", { ascending: false }).limit(500);
    shared = (data ?? []) as Row[];
  }
  // Links to the findings of these domains.
  const domains = [...new Set([...own, ...shared].map((r) => r.registrable_domain))].slice(0, 200);
  const { data: findings } = domains.length
    ? await db.from("findings").select("id, brand_id, registrable_domain, score").in("registrable_domain", domains).order("score", { ascending: false }).limit(1000)
    : { data: [] };
  const findingOf = new Map<string, string>();
  for (const f of findings ?? []) if (!findingOf.has(`${f.brand_id}|${f.registrable_domain}`)) findingOf.set(`${f.brand_id}|${f.registrable_domain}`, f.id);
  const siteCell = (r: Row) => {
    const id = findingOf.get(`${r.brand_id}|${r.registrable_domain}`);
    return id ? <Link className="link mono" href={`/ops/findings/${id}`}>{r.registrable_domain.replace(/\./g, "[.]")}</Link> : <span className="mono">{r.registrable_domain.replace(/\./g, "[.]")}</span>;
  };
  const table = (rows: Row[], showValue: boolean) => (
    <table>
      <thead>
        <tr><th>Site</th><th>Brand</th><th>Role</th>{showValue && <><th>Identifier</th><th>Value</th></>}<th>Seen on</th><th>First / last seen</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.brand_id}|${r.registrable_domain}|${r.kind}|${r.value}`}>
            <td>{siteCell(r)}</td>
            <td>{r.brands?.name ?? "?"}</td>
            <td><Badge tone={r.role === "official" ? "green" : "gray"}>{r.role}</Badge></td>
            {showValue && (
              <>
                <td className="text-stone-500">{label(r.kind)}</td>
                <td><Link className="link mono" href={`/ops/identifiers?q=${encodeURIComponent(r.value)}`}>{r.value.length > 40 ? `${r.value.slice(0, 40)}…` : r.value}</Link></td>
              </>
            )}
            <td className="text-xs">{r.source_url && (/^https?:/.test(r.source_url) ? <Defanged url={r.source_url} /> : <span className="mono">{r.source_url}</span>)}</td>
            <td className="text-xs whitespace-nowrap">{fmtDate(r.first_seen)} / {fmtDate(r.last_seen)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <>
      <h1>Identifiers</h1>
      <p className="text-sm text-stone-600">
        Tracking, pixel, consent and shop ids, KvK/VAT numbers, company names and certificates read from suspicious and official sites, across all brands. A shared value is a lead to
        check, not proof that sites belong together: agencies, themes and copied templates share ids too.
      </p>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="GTM-ABC123, 1234567890123, 12345678, fixture-shop.example" className="max-w-md" />
        <button type="submit" className="link">Search</button>
      </form>
      {q && isDomain && (
        <>
          <Card title={`Identifiers of ${q} (${own.length})`}>{own.length ? table(own, true) : <p className="text-sm text-stone-500">Nothing stored for this domain.</p>}</Card>
          <Card title={`Other sites with the same values (${new Set(shared.map((r) => r.registrable_domain)).size})`}>
            {shared.length ? table(shared, true) : <p className="text-sm text-stone-500">No other site shares a specific identifier with this domain.</p>}
          </Card>
        </>
      )}
      {q && !isDomain && (
        <Card title={`Sites with ${q} (${new Set(shared.map((r) => r.registrable_domain)).size})`}>
          {shared.length ? table(shared, true) : <p className="text-sm text-stone-500">Not seen on any site yet.</p>}
        </Card>
      )}
    </>
  );
}
