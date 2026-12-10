import { Badge, Card } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { ctStatus } from "@/ops/ctWatch";

export const metadata = { title: "CT monitor" };
export const dynamic = "force-dynamic";

const num = (n: number | null | undefined) => (n === null || n === undefined ? "–" : n.toLocaleString("en-US"));
const mins = (s: number | null) => (s === null ? "never" : s < 120 ? `${s} s` : `${Math.round(s / 60)} min`);

/** Staff-only status of the Certificate Transparency monitor: checkpoints, latency, volume and coverage per log. */
export default async function CtMonitor() {
  const { db } = await requireStaff();
  const s = await ctStatus(db);
  if ("error" in s) {
    return (
      <>
        <h1>CT monitor</h1>
        <Card title="Not running">
          <p className="text-sm text-stone-600">{s.error}. Apply supabase/migrations/20261210120000_ct_monitor.sql in the Supabase SQL Editor.</p>
        </Card>
      </>
    );
  }
  return (
    <>
      <h1>CT monitor</h1>
      <Card title="Logs">
        <p className="mb-3 text-sm text-stone-600">
          Reads new certificates from public CT logs every minute and matches them against all customer brands. Latency = age of the newest processed
          certificate; alert above {s.alertLagMinutes} min. Measured coverage = share of fake-shop domains (10-minute sample, 14 logs) this log contains.
        </p>
        <table className="w-full text-sm">
          <thead className="text-left text-stone-500">
            <tr><th>Log</th><th>Status</th><th>Latency</th><th>Backlog</th><th>Entries</th><th>GB</th><th>Skipped</th><th>Coverage</th><th>Only here (30d)</th></tr>
          </thead>
          <tbody>
            {s.logs.map((l) => (
              <tr key={l.id} className="border-t border-stone-200">
                <td className="py-1">{l.id}</td>
                <td>
                  {!l.enabled ? <Badge>off</Badge> : l.lagging || l.lastError ? <Badge tone="red">{l.lastError ? "error" : "behind"}</Badge> : <Badge tone="green">ok</Badge>}
                  {l.lastError && <div className="text-xs text-red-700">{l.lastError}</div>}
                </td>
                <td>{mins(l.lagSeconds)}</td>
                <td>{num(l.backlog)}</td>
                <td>{num(l.entriesTotal)}</td>
                <td>{l.gbTotal}</td>
                <td>{num(l.skippedTotal)}</td>
                <td>{l.measuredCoverage === null ? "–" : `${Math.round(l.measuredCoverage * 100)}%`}</td>
                <td>{l.uniqueDomains30d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title="Matches (30 days)">
        <p className="text-sm">
          {s.matches30d.total} brand domains seen · {s.matches30d.pending} waiting for inspection · {s.matches30d.forwarded} inspected by a scan (see Findings, source ct_log).
        </p>
      </Card>
      <Card title="Last 7 days">
        <table className="w-full text-sm">
          <thead className="text-left text-stone-500">
            <tr><th>Day</th><th>Log</th><th>Entries</th><th>GB</th><th>CPU min</th><th>Matches</th><th>Skipped</th><th>Errors</th></tr>
          </thead>
          <tbody>
            {s.daily.map((d) => (
              <tr key={`${d.day}-${d.log_id}`} className="border-t border-stone-200">
                <td className="py-1">{d.day}</td><td>{d.log_id}</td><td>{num(d.entries)}</td><td>{(d.bytes / 1e9).toFixed(1)}</td>
                <td>{(d.cpu_ms / 60_000).toFixed(1)}</td><td>{d.matches}</td><td>{num(d.skipped)}</td><td>{d.errors}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
