import { Card } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { CATEGORY_NL, findingSummaryNl, fmtDateNl } from "@/lib/portal";

export const metadata = { title: "Vondsten" };

/** Human conclusion by an Unfake operator; the category below it is the automatic first assessment. */
const REVIEW_NL: Record<string, string> = { confirmed_threat: "Bevestigd risico", watch: "In de gaten gehouden", dismissed: "Geen actie nodig" };

/** Only findings an operator chose to share (RLS: visible_to_customer). */
export default async function PortalFindings() {
  const { db, current } = await requireMember();
  const { data: rows } = await db
    .from("findings")
    .select("id, url, registrable_domain, category, review_status, first_seen, last_seen, facts, brands(name)")
    .eq("org_id", current.orgId)
    .order("last_seen", { ascending: false })
    .limit(500);
  return (
    <>
      <h1>Vondsten</h1>
      <p className="text-sm text-stone-600">
        Websites, listings, advertenties en social-mediaberichten die we hebben onderzocht en met je delen. Een vondst is nog geen zaak: we openen pas een zaak als het bewijs sterk genoeg is.
      </p>
      <Card>
        <table>
          <thead>
            <tr><th>Domein</th><th>Merk</th><th>Beoordeling</th><th>Eerst gezien</th><th>Laatst gezien</th></tr>
          </thead>
          <tbody>
            {(rows ?? []).map((f) => {
              const what = findingSummaryNl(f);
              return (
              <tr key={f.id}>
                <td>
                  <span className="mono">{f.registrable_domain.replace(/\./g, "[.]")}</span>
                  {what && (
                    <div className="mt-1 max-w-md text-xs">
                      <div className="font-medium">{what.kind}</div>
                      {what.detail && <div className="text-stone-600">{what.detail}</div>}
                      {what.link && <a className="link" href={what.link.href} rel="noreferrer noopener" target="_blank">{what.link.label}</a>}
                    </div>
                  )}
                </td>
                <td>{(f.brands as unknown as { name: string } | null)?.name}</td>
                <td>
                  {REVIEW_NL[f.review_status] && <div className="font-medium">{REVIEW_NL[f.review_status]}</div>}
                  <div className="text-xs text-stone-500">{f.category ? CATEGORY_NL[f.category] ?? f.category : "–"}</div>
                </td>
                <td className="whitespace-nowrap">{fmtDateNl(f.first_seen)}</td>
                <td className="whitespace-nowrap">{fmtDateNl(f.last_seen)}</td>
              </tr>
              );
            })}
            {!rows?.length && <tr><td colSpan={5} className="text-stone-500">We hebben nog geen vondsten met je gedeeld.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
