import Link from "next/link";
import { SelectAll } from "@/components/SelectAll";
import { Button, Card, CategoryBadge, Defanged, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { reviewFinding } from "../actions";

export const metadata = { title: "Review queue" };

const STATUSES = ["new", "watch", "confirmed_threat", "dismissed", "all"] as const;
const BULK = "bulk-review";

export default async function Findings({ searchParams }: { searchParams: Promise<{ brand?: string; org?: string; status?: string; min?: string; category?: string; q?: string; error?: string }> }) {
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as string) : "new";
  const min = Number.isFinite(Number(sp.min ?? 30)) ? Number(sp.min ?? 30) : 30;
  const { db } = await requireStaff();
  let q = db
    .from("findings")
    .select("id, org_id, url, registrable_domain, category, score, review_status, last_seen, retrieval, sources, facts, brands(name), organizations(name)")
    .gte("score", min)
    .order("score", { ascending: false })
    .order("last_seen", { ascending: false })
    .limit(500);
  // Per-customer counts for the customer picker (same status and score filters, counted per domain).
  let counts = db.from("findings").select("org_id, brand_id, registrable_domain, organizations(name)").gte("score", min).limit(10000);
  if (status !== "all") {
    q = q.eq("review_status", status);
    counts = counts.eq("review_status", status);
  }
  if (sp.brand) q = q.eq("brand_id", sp.brand);
  if (sp.org) q = q.eq("org_id", sp.org);
  if (sp.category) q = q.eq("category", sp.category);
  // Domain search: letters, digits, dots and hyphens only (no PostgREST pattern characters from the URL).
  const search = (sp.q ?? "").toLowerCase().replace(/[^a-z0-9.-]/g, "").slice(0, 100);
  if (search) q = q.ilike("registrable_domain", `%${search}%`);
  const [{ data: rows }, { data: countRows }] = await Promise.all([q, counts]);

  const perOrg = new Map<string, { name: string; domains: Set<string> }>();
  for (const r of countRows ?? []) {
    const o = perOrg.get(r.org_id) ?? { name: r.organizations?.name ?? "?", domains: new Set<string>() };
    o.domains.add(`${r.brand_id}|${r.registrable_domain}`);
    perOrg.set(r.org_id, o);
  }
  const customers = [...perOrg.entries()].map(([id, o]) => ({ id, name: o.name, count: o.domains.size })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (sp.org && !perOrg.has(sp.org)) {
    const { data: o } = await db.from("organizations").select("name").eq("id", sp.org).maybeSingle();
    customers.unshift({ id: sp.org, name: o?.name ?? "this customer", count: 0 });
  }

  // One row per domain (and brand): the highest-scoring URL leads, the others stay one click away.
  // Grouped per customer, the customer with the most domains first.
  type Row = NonNullable<typeof rows>[number];
  const byOrg = new Map<string, { name: string; groups: Map<string, Row[]> }>();
  for (const f of rows ?? []) {
    const o = byOrg.get(f.org_id) ?? { name: f.organizations?.name ?? "?", groups: new Map<string, Row[]>() };
    const key = `${f.brands?.name ?? ""}|${f.registrable_domain}`;
    o.groups.set(key, [...(o.groups.get(key) ?? []), f]);
    byOrg.set(f.org_id, o);
  }
  const sections = [...byOrg.entries()].sort((a, b) => b[1].groups.size - a[1].groups.size || a[1].name.localeCompare(b[1].name));
  const domainCount = sections.reduce((n, [, o]) => n + o.groups.size, 0);
  const params = (extra: Record<string, string | undefined>) =>
    new URLSearchParams(Object.entries({ ...sp, error: undefined, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  const here = `/ops/findings?${params({})}`;
  const bulkButton = "rounded border border-stone-300 bg-white px-2.5 py-1 text-xs hover:bg-stone-100";

  return (
    <>
      <h1>Review queue</h1>
      {sp.error && <Notice tone="red">{sp.error}</Notice>}
      <nav className="flex flex-wrap gap-1.5 text-sm" aria-label="Customer">
        <Link href={`/ops/findings?${params({ org: undefined })}`} aria-current={!sp.org ? "page" : undefined} className={`rounded-full border px-3 py-1 ${!sp.org ? "border-brand bg-white font-medium" : "border-stone-200 text-stone-600 hover:border-stone-400"}`}>
          All customers <span className="tabular-nums text-stone-500">{customers.reduce((n, c) => n + c.count, 0)}</span>
        </Link>
        {customers.map((c) => (
          <Link key={c.id} href={`/ops/findings?${params({ org: c.id, brand: undefined })}`} aria-current={sp.org === c.id ? "page" : undefined} className={`rounded-full border px-3 py-1 ${sp.org === c.id ? "border-brand bg-white font-medium" : "border-stone-200 text-stone-600 hover:border-stone-400"}`}>
            {c.name} <span className="tabular-nums text-stone-500">{c.count}</span>
          </Link>
        ))}
      </nav>
      <form className="flex flex-wrap items-end gap-3 text-sm">
        {sp.brand && <input type="hidden" name="brand" value={sp.brand} />}
        {sp.org && <input type="hidden" name="org" value={sp.org} />}
        {sp.category && <input type="hidden" name="category" value={sp.category} />}
        <label>Status<select name="status" defaultValue={status}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Min score<input name="min" type="number" defaultValue={min} className="w-24" /></label>
        <label>Domain<input name="q" defaultValue={sp.q ?? ""} placeholder="e.g. littledutchbe" className="w-48" /></label>
        <Button variant="secondary" type="submit">Filter</Button>
        {min >= 30 && (
          <Link className="link" href={`/ops/findings?${params({ min: "20", category: "insufficient_evidence" })}`} title="Brand-named sites nobody could read yet (blocked, bot check, error): kept at 20-29 until a screenshot or earlier copy shows them">
            Watchlist (unreadable look-alikes)
          </Link>
        )}
        <span className="text-stone-500">
          {domainCount} domains, {rows?.length ?? 0} URLs shown (max 500)
          {sp.category && <> · category {sp.category} <Link className="link" href={`/ops/findings?${params({ category: undefined })}`}>clear</Link></>}
          {sp.brand && <> · one brand <Link className="link" href={`/ops/findings?${params({ brand: undefined })}`}>clear</Link></>}
        </span>
      </form>

      {/* Bulk review: row checkboxes belong to this form via form=…, so the per-row quick forms stay separate. */}
      <form id={BULK} action={reviewFinding} className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-stone-50/95 px-3 py-2 text-sm backdrop-blur">
        <input type="hidden" name="back" value={here} />
        <span className="text-stone-600">Selected:</span>
        <button name="review_status" value="dismissed" className={bulkButton} type="submit">Dismiss</button>
        <button name="review_status" value="watch" className={bulkButton} type="submit">Watch</button>
        {status !== "new" && <button name="review_status" value="new" className={bulkButton} type="submit">Back to new</button>}
        <span className="text-xs text-stone-500">Applies to every URL on the selected domains. Confirming a threat stays one by one (Confirm on single-URL rows, or on the finding page).</span>
      </form>

      {sections.map(([orgId, o]) => (
        <Card
          key={orgId}
          title={`${o.name} · ${o.groups.size} domain${o.groups.size === 1 ? "" : "s"}`}
          actions={<span className="flex gap-3 text-sm">{!sp.org && <Link className="link" href={`/ops/findings?${params({ org: orgId, brand: undefined })}`}>Only this customer</Link>}<Link className="link" href={`/ops/orgs/${orgId}`}>Customer page</Link></span>}
        >
          <table id={`org-${orgId}`}>
            <thead>
              <tr><th className="w-6"><SelectAll form={BULK} scope={`org-${orgId}`} label={`Select all for ${o.name}`} /></th><th>Score</th><th>Category</th><th>Target</th><th>Brand</th><th>Seen</th><th>Status</th><th>Quick review</th></tr>
            </thead>
            <tbody>
              {[...o.groups.values()].map(([f, ...more]) => {
                if (!f) return null;
                const title = (f.facts as { title?: string })?.title;
                const ids = [f, ...more].map((m) => m.id);
                return (
                  <tr key={f.id}>
                    <td><input type="checkbox" name="id" value={ids.join(",")} form={BULK} aria-label={`Select ${f.registrable_domain}`} /></td>
                    <td className="font-semibold tabular-nums">{f.score}</td>
                    <td><CategoryBadge category={f.category} />{f.retrieval === "unavailable" && <div className="text-xs text-stone-400">unavailable</div>}</td>
                    <td>
                      <Link href={`/ops/findings/${f.id}`} className="link font-medium">{f.registrable_domain}</Link>
                      <div><Defanged url={f.url} /></div>
                      {title && <div className="text-xs text-stone-500">{title.slice(0, 90)}</div>}
                      {more.length > 0 && (
                        <details className="mt-1 text-xs">
                          <summary className="cursor-pointer text-stone-500">+{more.length} more URL{more.length > 1 ? "s" : ""} on this domain</summary>
                          <ul className="mt-1 space-y-1">
                            {more.map((m) => (
                              <li key={m.id}>
                                <Link href={`/ops/findings/${m.id}`} className="link">{m.score}</Link> · <Defanged url={m.url} /> · {m.review_status}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </td>
                    <td>{f.brands?.name}</td>
                    <td className="text-xs">{fmtDate(f.last_seen)}</td>
                    <td><StatusBadge status={f.review_status} /></td>
                    <td>
                      <form action={reviewFinding} className="flex gap-1">
                        {ids.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
                        <input type="hidden" name="back" value={here} />
                        <button name="review_status" value="dismissed" className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100" type="submit">Dismiss</button>
                        <button name="review_status" value="watch" className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100" type="submit">Watch</button>
                        {ids.length === 1 && f.review_status !== "confirmed_threat" && (
                          <button name="review_status" value="confirmed_threat" className="rounded border border-red-300 px-2 py-0.5 text-xs text-red-800 hover:bg-red-50" type="submit" title="Confirmed fake: counts in the sales report">Confirm</button>
                        )}
                      </form>
                      {more.length > 0 && <div className="mt-1 text-xs text-stone-400">applies to all {more.length + 1} URLs</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ))}
      {!rows?.length && (
        <Card>
          <p className="text-sm text-stone-500">Nothing to review with these filters.</p>
        </Card>
      )}
    </>
  );
}
