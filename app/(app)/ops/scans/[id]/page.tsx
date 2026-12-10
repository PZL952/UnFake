import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/app/AutoRefresh";
import { Button, Card, fmtDate, Notice, StatusBadge } from "@/components/ui";
import type { UsageRow } from "@/discovery/budget";
import { requireStaff } from "@/lib/auth";
import { retryScan } from "../../actions";

export default async function ScanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { db } = await requireStaff();
  const { data: s } = await db.from("scans").select("*, brands(id, name), organizations(name)").eq("id", id).maybeSingle();
  if (!s) notFound();
  const metrics = (s.metrics ?? {}) as Record<string, string | number>;
  const usage = (s.usage ?? []) as unknown as UsageRow[];
  return (
    <>
      {(s.status === "queued" || s.status === "running") && <AutoRefresh seconds={15} />}
      <p className="text-sm"><Link className="link" href={`/ops/brands/${s.brands?.id}`}>{s.organizations?.name} / {s.brands?.name}</Link></p>
      <div className="flex items-center gap-3"><h1>Scan {fmtDate(s.created_at)}</h1><StatusBadge status={s.status} /></div>
      {s.status === "queued" && <Notice tone="amber">Waiting for the job runner: one scan runs at a time and the next starts on the following cron tick (every 5 minutes). This page refreshes itself.</Notice>}
      {s.error && <Notice tone="red">{s.error}</Notice>}
      {error && <Notice tone="red">{error}</Notice>}
      {(s.status === "failed" || s.status === "cancelled") && (
        <form action={retryScan}>
          <input type="hidden" name="scan_id" value={id} />
          <Button type="submit" variant="secondary">Retry scan (same options)</Button>
        </form>
      )}
      {s.status === "done" && (
        <p className="text-sm">
          <Link className="link" href={`/ops/findings?brand=${s.brands?.id}`}>Review findings</Link> · <a className="link" href={`/ops/scans/${id}/report`} target="_blank" rel="noreferrer">Prospect report (HTML)</a> · <a className="link" href={`/ops/brands/${s.brands?.id}/sales-report`} target="_blank" rel="noreferrer">Sales report (confirmed findings)</a>
        </p>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Metrics">
          <table><tbody>{Object.entries(metrics).map(([k, v]) => <tr key={k}><td className="text-stone-500">{k}</td><td className="mono">{String(v)}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Usage and estimated cost">
          <table>
            <thead><tr><th>Provider</th><th>Kind</th><th>Requests</th><th>Errors</th><th>Est. USD</th></tr></thead>
            <tbody>{usage.map((u) => <tr key={u.provider}><td>{u.provider}</td><td>{u.kind}</td><td>{u.requests}</td><td>{u.errors}</td><td>{u.estUsd.toFixed(4)}</td></tr>)}</tbody>
          </table>
          <p className="mt-2 text-xs text-stone-500">Options: {JSON.stringify(s.options)} · started {fmtDate(s.started_at)} · finished {fmtDate(s.finished_at)}</p>
        </Card>
      </div>
    </>
  );
}
