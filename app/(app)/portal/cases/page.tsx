import Link from "next/link";
import { Card } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { CASE_STATUS_NL, fmtDateNl } from "@/lib/portal";

export const metadata = { title: "Zaken" };

export default async function PortalCases({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const { db, current } = await requireMember();
  let q = db.from("cases").select("id, title, status, created_at, updated_at, brands(name)").eq("org_id", current.orgId).order("updated_at", { ascending: false }).limit(500);
  if (status && status in CASE_STATUS_NL) q = q.eq("status", status);
  const { data: cases } = await q;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Zaken</h1>
        <nav className="flex flex-wrap gap-3 text-sm">
          <Link href="/portal/cases" className={!status ? "font-semibold" : "text-stone-500 hover:text-stone-900"}>Alle</Link>
          {["awaiting_approval", "submitted", "removed"].map((s) => (
            <Link key={s} href={`/portal/cases?status=${s}`} className={status === s ? "font-semibold" : "text-stone-500 hover:text-stone-900"}>{CASE_STATUS_NL[s]}</Link>
          ))}
        </nav>
      </div>
      <Card>
        <table>
          <thead>
            <tr><th>Zaak</th><th>Merk</th><th>Status</th><th>Geopend</th><th>Bijgewerkt</th></tr>
          </thead>
          <tbody>
            {(cases ?? []).map((c) => (
              <tr key={c.id}>
                <td><Link className="link font-medium" href={`/portal/cases/${c.id}`}>{c.title}</Link></td>
                <td>{(c.brands as unknown as { name: string } | null)?.name}</td>
                <td className={c.status === "awaiting_approval" ? "font-medium text-amber-700" : ""}>{CASE_STATUS_NL[c.status] ?? c.status}</td>
                <td className="whitespace-nowrap">{fmtDateNl(c.created_at)}</td>
                <td className="whitespace-nowrap">{fmtDateNl(c.updated_at)}</td>
              </tr>
            ))}
            {!cases?.length && <tr><td colSpan={5} className="text-stone-500">Geen zaken gevonden.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
