import Link from "next/link";
import { Button, Card, CategoryBadge, Defanged, fmtDate, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { reviewFinding } from "../actions";

export const metadata = { title: "Review queue" };

const STATUSES = ["new", "watch", "confirmed_threat", "dismissed", "all"] as const;

export default async function Findings({ searchParams }: { searchParams: Promise<{ brand?: string; org?: string; status?: string; min?: string; category?: string; q?: string }> }) {
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as string) : "new";
  const min = Number(sp.min ?? 30);
  const { db } = await requireStaff();
  let q = db
    .from("findings")
    .select("id, url, registrable_domain, category, score, review_status, last_seen, retrieval, sources, facts, brands(name)")
    .gte("score", Number.isFinite(min) ? min : 30)
    .order("score", { ascending: false })
    .order("last_seen", { ascending: false })
    .limit(200);
  if (status !== "all") q = q.eq("review_status", status);
  if (sp.brand) q = q.eq("brand_id", sp.brand);
  if (sp.org) q = q.eq("org_id", sp.org);
  if (sp.category) q = q.eq("category", sp.category);
  // Domain search: letters, digits, dots and hyphens only (no PostgREST pattern characters from the URL).
  const search = (sp.q ?? "").toLowerCase().replace(/[^a-z0-9.-]/g, "").slice(0, 100);
  if (search) q = q.ilike("registrable_domain", `%${search}%`);
  const { data: rows } = await q;
  // One row per domain (and brand): the highest-scoring URL leads, the others stay one click away.
  const groups = new Map<string, NonNullable<typeof rows>>();
  for (const f of rows ?? []) {
    const key = `${f.brands?.name ?? ""}|${f.registrable_domain}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const here = `/ops/findings?${new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <h1>Review queue</h1>
      <form className="flex flex-wrap items-end gap-3 text-sm">
        {sp.brand && <input type="hidden" name="brand" value={sp.brand} />}
        {sp.org && <input type="hidden" name="org" value={sp.org} />}
        <label>Status<select name="status" defaultValue={status}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Min score<input name="min" type="number" defaultValue={min} className="w-24" /></label>
        <label>Domain<input name="q" defaultValue={sp.q ?? ""} placeholder="e.g. littledutchbe" className="w-48" /></label>
        <Button variant="secondary" type="submit">Filter</Button>
        <span className="text-stone-500">
          {groups.size} domains, {rows?.length ?? 0} URLs shown (max 200)
        </span>
      </form>
      <Card>
        <table>
          <thead>
            <tr><th>Score</th><th>Category</th><th>Target</th><th>Brand</th><th>Seen</th><th>Status</th><th>Quick review</th></tr>
          </thead>
          <tbody>
            {[...groups.values()].map(([f, ...more]) => {
              if (!f) return null;
              const title = (f.facts as { title?: string })?.title;
              return (
                <tr key={f.id}>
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
                      {[f, ...more].map((m) => <input key={m.id} type="hidden" name="id" value={m.id} />)}
                      <input type="hidden" name="back" value={here} />
                      <button name="review_status" value="dismissed" className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100" type="submit">Dismiss</button>
                      <button name="review_status" value="watch" className="rounded border border-stone-300 px-2 py-0.5 text-xs hover:bg-stone-100" type="submit">Watch</button>
                    </form>
                    {more.length > 0 && <div className="mt-1 text-xs text-stone-400">applies to all {more.length + 1} URLs</div>}
                  </td>
                </tr>
              );
            })}
            {!rows?.length && <tr><td colSpan={7} className="text-stone-500">Nothing to review with these filters.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
