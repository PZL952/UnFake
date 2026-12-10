import Link from "next/link";
import { AutoRefresh } from "@/components/app/AutoRefresh";
import { Card, fmtDate, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Scans" };

export default async function Scans() {
  const { db } = await requireStaff();
  const { data: rows } = await db.from("scans").select("id, kind, status, created_at, finished_at, error, usage, organizations(name), brands(name)").order("created_at", { ascending: false }).limit(100);
  // Active scans: running first, then the queue in the order the job runner takes them (oldest first).
  const { data: activeRows } = await db.from("scans").select("id, kind, status, created_at, started_at, options, organizations(name), brands(name)").in("status", ["queued", "running"]).order("created_at", { ascending: true }).limit(50);
  const active = [...(activeRows ?? [])].sort((a, b) => (a.status === b.status ? 0 : a.status === "running" ? -1 : 1));
  const mins = (iso: string | null) => (iso ? Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000)) : null);
  let queuePos = 0;
  return (
    <>
      {active.length > 0 && <AutoRefresh seconds={15} />}
      <h1>Scans</h1>
      <Card title={`Active scans (${active.length})`}>
        {active.length ? (
          <>
            <table>
              <thead><tr><th>Customer / brand</th><th>Kind</th><th>Status</th><th>Time</th></tr></thead>
              <tbody>
                {active.map((s) => {
                  const ct = (s.options as { ct?: boolean } | null)?.ct;
                  const pos = s.status === "queued" ? ++queuePos : 0;
                  return (
                    <tr key={s.id}>
                      <td><Link className="link" href={`/ops/scans/${s.id}`}>{s.organizations?.name} / {s.brands?.name}</Link></td>
                      <td>{s.kind}{ct ? " (CT)" : ""}</td>
                      <td><StatusBadge status={s.status} />{pos > 0 && <span className="ml-2 text-xs text-stone-500">#{pos} in queue</span>}</td>
                      <td className="tabular-nums text-sm">{s.status === "running" ? `running ${mins(s.started_at) ?? 0} min` : `waiting ${mins(s.created_at) ?? 0} min`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-stone-500">One scan runs at a time (up to ~12 minutes); the next one starts on the following cron tick, every 5 minutes. This list refreshes itself.</p>
          </>
        ) : (
          <p className="text-sm text-stone-500">No scans running or waiting.</p>
        )}
      </Card>
      <Card title="All scans">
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
