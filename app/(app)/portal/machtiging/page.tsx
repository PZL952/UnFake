import { Btn, Callout, PageHeader, Panel, StatusDot } from "@/components/app/ui";
import { canDecide, requireMember } from "@/lib/auth";
import { fmtDateNl } from "@/lib/portal";
import { COMPANY } from "@/lib/site";
import { authorizationText } from "@/ops/authorizationText";
import { authorizationValid } from "@/ops/caseFlow";
import { openAuthorization, signAuthorization } from "../actions";

export const metadata = { title: "Machtiging" };

export default async function AuthorizationPage({ searchParams }: { searchParams: Promise<{ error?: string; signed?: string }> }) {
  const { error, signed } = await searchParams;
  const { db, user, current } = await requireMember();
  const [{ data: brands }, { data: auths }] = await Promise.all([
    db.from("portal_brands").select("id, name").eq("org_id", current.orgId).order("name"),
    db.from("authorizations").select("id, brand_id, signatory_name, signatory_role, valid_from, valid_until, revoked_at, document_path, created_at").eq("org_id", current.orgId).order("created_at", { ascending: false }),
  ]);
  const agent = COMPANY.legalName ?? COMPANY.name;
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/portal/settings", label: "Instellingen" }]}
        title="Machtiging"
        description="Om namens jou meldingen te mogen doen bij registrars, hosters en platforms hebben we per merk een machtiging nodig. We dienen daarna nog steeds niets in zonder jouw akkoord per zaak."
      />
      <div className="space-y-6">
      {error && <Callout tone="error">{error}</Callout>}
      {signed && <Callout tone="ok">Bedankt, de machtiging is getekend en opgeslagen.</Callout>}
      {(brands ?? []).map((b) => {
        if (!b.id || !b.name) return null;
        const mine = (auths ?? []).filter((a) => a.brand_id === b.id);
        const valid = mine.find((a) => authorizationValid(a));
        return (
          <Panel key={b.id} title={b.name}>
            {valid ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <StatusDot tone="ok">Getekend</StatusDot>
                <span>door {valid.signatory_name}{valid.signatory_role ? ` (${valid.signatory_role})` : ""}, geldig vanaf {fmtDateNl(valid.valid_from)}{valid.valid_until ? ` tot ${fmtDateNl(valid.valid_until)}` : ""}</span>
                {valid.document_path && (
                  <form action={openAuthorization}>
                    <input type="hidden" name="id" value={valid.id} />
                    <input type="hidden" name="org" value={current.orgId} />
                    <button type="submit" className="underline underline-offset-2">Bekijk document</button>
                  </form>
                )}
              </div>
            ) : !canDecide(current.role) ? (
              <Callout tone="attention">Nog geen machtiging. Een Beheerder of Beslisser in jouw organisatie kan die hier tekenen.</Callout>
            ) : (
              <form action={signAuthorization} className="space-y-3">
                <input type="hidden" name="brand_id" value={b.id} />
                <input type="hidden" name="org" value={current.orgId} />
                <details className="rounded-lg border border-line bg-canvas p-3 text-[13px]">
                  <summary className="cursor-pointer font-medium">Lees de volledige tekst</summary>
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-ink/80">
                    {authorizationText({ orgName: current.orgName, brandName: b.name, signatoryName: "[jouw naam]", signatoryRole: "[jouw functie]", ipRights: "[merkregistratie(s)]", agentName: agent, signerEmail: user.email ?? "", signedAt: new Date().toISOString() })}
                  </pre>
                </details>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>Volledige naam<input name="signatory_name" required autoComplete="name" /></label>
                  <label>Functie<input name="signatory_role" required placeholder="bijv. eigenaar, directeur" /></label>
                </div>
                <label>Merk en registratie(s)<input name="ip_rights" required placeholder="bijv. Benelux-merk 1234567, EUIPO 018000000" /></label>
                <label className="flex items-start gap-2 font-normal"><input type="checkbox" name="authorized" className="mt-1 w-auto" /> Ik ben bevoegd om namens {current.orgName} te tekenen.</label>
                <label className="flex items-start gap-2 font-normal"><input type="checkbox" name="agree" className="mt-1 w-auto" /> Ik ga akkoord met deze machtiging voor {b.name}.</label>
                <Btn variant="primary">Machtiging tekenen</Btn>
              </form>
            )}
          </Panel>
        );
      })}
      {!brands?.length && <p className="text-muted">Er zijn nog geen merken voor jouw organisatie.</p>}
      </div>
    </>
  );
}
