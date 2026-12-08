import Link from "next/link";
import { Card, Notice } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { CASE_STATUS_NL, fmtDateNl } from "@/lib/portal";
import { authorizationValid } from "@/ops/caseFlow";

export const metadata = { title: "Overzicht" };

export default async function PortalHome() {
  const { db, current } = await requireMember();
  const [{ data: brands }, { data: cases }, { data: scans }, { data: auths }] = await Promise.all([
    db.from("brands").select("id, name, monitoring_enabled, monitoring_interval_hours").eq("org_id", current.orgId).order("name"),
    db.from("cases").select("id, title, status, updated_at").eq("org_id", current.orgId).order("updated_at", { ascending: false }).limit(200),
    db.from("scans").select("brand_id, finished_at").eq("org_id", current.orgId).eq("status", "done").order("finished_at", { ascending: false }).limit(200),
    db.from("authorizations").select("brand_id, valid_from, valid_until, revoked_at").eq("org_id", current.orgId),
  ]);
  const unsigned = (brands ?? []).filter((b) => !(auths ?? []).some((a) => a.brand_id === b.id && authorizationValid(a)));
  const lastScan = new Map<string, string>();
  for (const s of scans ?? []) if (s.finished_at && !lastScan.has(s.brand_id)) lastScan.set(s.brand_id, s.finished_at);
  const waiting = (cases ?? []).filter((c) => c.status === "awaiting_approval");
  const open = (cases ?? []).filter((c) => !["removed", "not_removed", "closed"].includes(c.status));
  const removed = (cases ?? []).filter((c) => c.status === "removed");
  return (
    <>
      <h1>Overzicht</h1>
      {unsigned.length > 0 && (
        <Notice tone="amber">
          Voor {unsigned.map((b) => b.name).join(", ")} is nog geen machtiging getekend. Zonder machtiging kunnen we niets melden.{" "}
          <Link className="link" href="/portal/machtiging">{current.role === "approver" ? "Nu tekenen" : "Bekijken"}</Link>
        </Notice>
      )}
      {waiting.length > 0 && (
        <Notice tone="amber">
          {waiting.length === 1 ? "Er wacht 1 zaak" : `Er wachten ${waiting.length} zaken`} op jouw akkoord.{" "}
          {current.role === "approver" ? (
            <Link className="link" href="/portal/cases?status=awaiting_approval">Bekijken</Link>
          ) : (
            "Iemand met de rol Beslisser in jouw organisatie kan ze goedkeuren."
          )}
        </Notice>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Open zaken", open.length, "/portal/cases"],
          ["Wacht op akkoord", waiting.length, "/portal/cases?status=awaiting_approval"],
          ["Verwijderd en gecontroleerd", removed.length, "/portal/cases?status=removed"],
        ].map(([label, n, href]) => (
          <Link key={label as string} href={href as string}>
            <Card className="hover:border-brand">
              <p className="text-sm text-stone-500">{label}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{n}</p>
            </Card>
          </Link>
        ))}
      </div>
      <Card title="Je merken">
        <table>
          <thead>
            <tr><th>Merk</th><th>Monitoring</th><th>Laatste scan</th></tr>
          </thead>
          <tbody>
            {(brands ?? []).map((b) => (
              <tr key={b.id}>
                <td className="font-medium">{b.name}</td>
                <td>{b.monitoring_enabled ? `Actief, elke ${b.monitoring_interval_hours >= 24 ? `${Math.round(b.monitoring_interval_hours / 24)} dag(en)` : `${b.monitoring_interval_hours} uur`}` : "Nog niet actief"}</td>
                <td>{fmtDateNl(lastScan.get(b.id))}</td>
              </tr>
            ))}
            {!brands?.length && <tr><td colSpan={3} className="text-stone-500">We zijn je merk nog aan het instellen.</td></tr>}
          </tbody>
        </table>
      </Card>
      <Card title="Laatst bijgewerkte zaken">
        <ul className="divide-y divide-stone-100 text-sm">
          {(cases ?? []).slice(0, 8).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-4 py-2">
              <Link className="link" href={`/portal/cases/${c.id}`}>{c.title}</Link>
              <span className="whitespace-nowrap text-stone-500">{CASE_STATUS_NL[c.status] ?? c.status} · {fmtDateNl(c.updated_at)}</span>
            </li>
          ))}
          {!cases?.length && <li className="py-2 text-stone-500">Nog geen zaken.</li>}
        </ul>
      </Card>
    </>
  );
}
