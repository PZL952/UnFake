import Link from "next/link";
import { Card } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { CATEGORY_NL, fmtDateNl } from "@/lib/portal";
import { buildMonthlyReport, monthRange } from "@/ops/monthlyReport";

export const metadata = { title: "Maandrapport" };

const currentMonth = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" }).slice(0, 7);
const shift = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const monthName = (month: string) =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "Europe/Amsterdam" });

export default async function PortalReport({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: param } = await searchParams;
  const month = param && /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : currentMonth();
  const { db, current } = await requireMember();
  const { from, to } = monthRange(month);
  const [{ data: cases }, { data: events }, { data: findings }, { data: scans }, { data: brands }] = await Promise.all([
    db.from("cases").select("id, title, status, created_at").eq("org_id", current.orgId).limit(5000),
    db.from("case_events").select("case_id, kind, to_status, created_at").eq("org_id", current.orgId).gte("created_at", from).lt("created_at", to).limit(5000),
    db.from("findings").select("first_seen, category").eq("org_id", current.orgId).gte("first_seen", from).lt("first_seen", to).limit(5000),
    db.from("scans").select("finished_at, status").eq("org_id", current.orgId).gte("finished_at", from).lt("finished_at", to).limit(5000),
    db.from("brands").select("name").eq("org_id", current.orgId).order("name"),
  ]);
  const r = buildMonthlyReport({ month, cases: cases ?? [], events: events ?? [], findings: findings ?? [], scans: scans ?? [] });
  const isCurrent = month === currentMonth();
  const stats = [
    ["Scans uitgevoerd", r.scansCompleted],
    ["Nieuwe vondsten gedeeld", r.findingsShared],
    ["Zaken geopend", r.casesOpened],
    ["Akkoord gegeven", r.approvals],
    ["Klachten ingediend", r.submissions],
    ["Verwijderd en gecontroleerd", r.removedVerified.length],
    ["Niet verwijderd", r.notRemoved],
    ["Openstaande zaken (nu)", r.openNow],
  ] as const;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>Maandrapport {monthName(month)}</h1>
          <p className="mt-1 text-sm text-stone-600">
            {current.orgName}
            {brands?.length ? ` · ${brands.map((b) => b.name).join(", ")}` : ""}
            {isCurrent && " · lopende maand, nog niet compleet"}
          </p>
        </div>
        <nav className="flex gap-3 text-sm print:hidden">
          <Link className="link" href={`/portal/report?month=${shift(month, -1)}`}>← Vorige maand</Link>
          {!isCurrent && <Link className="link" href={`/portal/report?month=${shift(month, 1)}`}>Volgende maand →</Link>}
        </nav>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map(([label, n]) => (
          <Card key={label}>
            <p className="text-sm text-stone-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{n}</p>
          </Card>
        ))}
      </div>
      <Card title="Verwijderd deze maand">
        <ul className="text-sm">
          {r.removedVerified.map((x) => (
            <li key={`${x.caseId}-${x.at}`} className="flex justify-between gap-4 border-b border-stone-100 py-2">
              <Link className="link" href={`/portal/cases/${x.caseId}`}>{x.title}</Link>
              <span className="text-stone-500">{fmtDateNl(x.at)}</span>
            </li>
          ))}
          {!r.removedVerified.length && <li className="text-stone-500">Geen verwijderingen deze maand.</li>}
        </ul>
      </Card>
      {r.findingsShared > 0 && (
        <Card title="Gedeelde vondsten per soort">
          <ul className="text-sm">
            {Object.entries(r.findingsByCategory)
              .sort((a, b) => b[1] - a[1])
              .map(([cat, n]) => (
                <li key={cat} className="flex justify-between border-b border-stone-100 py-1.5">
                  <span>{CATEGORY_NL[cat] ?? cat}</span>
                  <span className="tabular-nums">{n}</span>
                </li>
              ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-stone-500">
        Alle cijfers komen rechtstreeks uit je dossier. &quot;Verwijderd&quot; telt alleen zaken waarvan we zelf hebben gecontroleerd dat de inhoud weg is.
        Afdrukken of opslaan als PDF kan via de printfunctie van je browser.
      </p>
    </>
  );
}
