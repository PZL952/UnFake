import Link from "next/link";
import { Card, Defanged, fmtDate, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { CASE_STATUSES } from "@/ops/caseFlow";

export const metadata = { title: "Cases" };

export default async function Cases({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const { db } = await requireStaff();
  let q = db.from("cases").select("id, title, status, target_url, updated_at, organizations(name), brands(name)").order("updated_at", { ascending: false }).limit(300);
  if (status && (CASE_STATUSES as readonly string[]).includes(status)) q = q.eq("status", status as (typeof CASE_STATUSES)[number]);
  const { data: rows } = await q;
  return (
    <>
      <h1>Cases</h1>
      <nav className="flex flex-wrap gap-3 text-sm">
        <Link className="link" href="/ops/cases">all</Link>
        {CASE_STATUSES.map((s) => <Link key={s} className="link" href={`/ops/cases?status=${s}`}>{s.replaceAll("_", " ")}</Link>)}
      </nav>
      <Card>
        <table>
          <thead><tr><th>Case</th><th>Customer / brand</th><th>Target</th><th>Status</th><th>Updated</th></tr></thead>
          <tbody>
            {(rows ?? []).map((c) => (
              <tr key={c.id}>
                <td><Link className="link font-medium" href={`/ops/cases/${c.id}`}>{c.title}</Link></td>
                <td>{c.organizations?.name} / {c.brands?.name}</td>
                <td><Defanged url={c.target_url} /></td>
                <td><StatusBadge status={c.status} /></td>
                <td className="text-xs">{fmtDate(c.updated_at)}</td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={5} className="text-stone-500">No cases.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
