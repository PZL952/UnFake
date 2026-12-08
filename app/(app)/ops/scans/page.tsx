import Link from "next/link";
import { Card, fmtDate, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Scans" };

export default async function Scans() {
  const { db } = await requireStaff();
  const { data: rows } = await db.from("scans").select("id, kind, status, created_at, finished_at, error, usage, organizations(name), brands(name)").order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <h1>Scans</h1>
      <Card>
        <table>
          <thead><tr><th>Started</th><th>Customer / brand</th><th>Kind</th><th>Status</th><th>Est. cost</th></tr></thead>
          <tbody>
            {(rows ?? []).map((s) => {
              const usd = ((s.usage as { estUsd: number }[] | null) ?? []).reduce((n, u) => n + u.estUsd, 0);
              return (
                <tr key={s.id}>
                  <td><Link className="link" href={`/ops/scans/${s.id}`}>{fmtDate(s.created_at)}</Link></td>
                  <td>{s.organizations?.name} / {s.brands?.name}</td>
                  <td>{s.kind}</td>
                  <td><StatusBadge status={s.status} />{s.error && <div className="text-xs text-red-700">{s.error.slice(0, 120)}</div>}</td>
                  <td className="tabular-nums">{s.usage ? `$${usd.toFixed(3)}` : "–"}</td>
                </tr>
              );
            })}
            {!rows?.length && <tr><td colSpan={5} className="text-stone-500">No scans yet.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
