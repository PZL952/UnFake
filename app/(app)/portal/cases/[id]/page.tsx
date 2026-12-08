import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Defanged, Notice } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { isPlatformUrl } from "@/lib/platformLink";
import { CASE_STATUS_NL, EVENT_NL, fmtDateNl } from "@/lib/portal";
import { approveCase } from "../../actions";

export const metadata = { title: "Zaak" };

const CHANNEL_NL: Record<string, string> = {
  registrar: "de registrar van het domein",
  host: "de hostingprovider",
  marketplace: "de marketplace",
  platform: "het platform",
  other: "de betrokken partij",
};

export default async function PortalCase({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; approved?: string }> }) {
  const { id } = await params;
  const { error, approved } = await searchParams;
  const { db, memberships } = await requireMember();
  const { data: c } = await db.from("cases").select("*, brands(name)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: events }, { data: evidence }, { data: complaints }] = await Promise.all([
    db.from("case_events").select("id, kind, to_status, note, created_at").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("evidence").select("id, kind, storage_path, file_name, sha256, captured_at, created_at, description").eq("case_id", id).order("created_at"),
    db.from("complaints").select("id, channel, recipient, subject, body, status, submitted_at, external_reference").eq("case_id", id).order("created_at"),
  ]);
  // Short-lived download links; storage RLS only signs files of the user's own organization.
  const links = new Map<string, string>();
  await Promise.all(
    (evidence ?? []).map(async (e) => {
      const { data } = await db.storage.from("evidence").createSignedUrl(e.storage_path, 600, { download: e.file_name });
      if (data) links.set(e.id, data.signedUrl);
    }),
  );
  const brand = (c.brands as unknown as { name: string } | null)?.name ?? "";
  const role = memberships.find((m) => m.orgId === c.org_id)?.role;
  const canApprove = c.status === "awaiting_approval" && role === "approver";
  return (
    <>
      <div>
        <Link href="/portal/cases" className="text-sm text-stone-500 hover:text-stone-900">← Zaken</Link>
        <h1 className="mt-1">{c.title}</h1>
        <p className="mt-1 text-sm text-stone-600">
          {brand} · <span className="font-medium">{CASE_STATUS_NL[c.status] ?? c.status}</span> · geopend {fmtDateNl(c.created_at)}
        </p>
      </div>
      {error && <Notice tone="red">{error}</Notice>}
      {approved && <Notice tone="green">Bedankt. We dienen de klacht in en houden je hier op de hoogte.</Notice>}

      <Card title="Waar het om gaat">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-stone-500">Adres</dt>
          <dd><Defanged url={c.target_url} /> {!isPlatformUrl(c.target_url) && <span className="text-xs text-stone-400">(bewust niet klikbaar)</span>}</dd>
          {c.threat_type && (
            <>
              <dt className="text-stone-500">Soort</dt>
              <dd>{c.threat_type}</dd>
            </>
          )}
          {c.approved_at && (
            <>
              <dt className="text-stone-500">Akkoord gegeven</dt>
              <dd>{fmtDateNl(c.approved_at)}</dd>
            </>
          )}
        </dl>
      </Card>

      {c.status === "awaiting_approval" && (
        <Card title="Jouw akkoord">
          <p className="text-sm text-stone-700">
            We hebben deze zaak onderzocht en willen namens {brand} een klacht indienen bij {CHANNEL_NL[c.channel ?? "other"] ?? CHANNEL_NL.other}. Hieronder staan
            het bewijs en de tekst die we willen versturen. We dienen pas iets in als je akkoord geeft.
          </p>
          {canApprove ? (
            <form action={approveCase} className="mt-4 space-y-3">
              <input type="hidden" name="id" value={c.id} />
              <label>
                Opmerking voor ons <span className="font-normal text-stone-500">(optioneel)</span>
                <textarea name="note" rows={2} maxLength={1000} />
              </label>
              <label className="flex items-start gap-2 font-normal">
                <input type="checkbox" name="confirm" required className="mt-1" />
                <span>Ik ga akkoord dat Unfake namens {brand} deze klacht indient.</span>
              </label>
              <button type="submit" className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">Akkoord geven</button>
            </form>
          ) : (
            <p className="mt-3 text-sm text-stone-500">Je account heeft de rol Meekijker. Iemand met de rol Beslisser kan akkoord geven.</p>
          )}
        </Card>
      )}

      {(complaints ?? []).map((cp) => (
        <Card key={cp.id} title={cp.status === "submitted" ? "Ingediende klacht" : "Klacht die we willen indienen"}>
          <p className="text-sm text-stone-500">
            Aan: {cp.recipient}
            {cp.submitted_at && ` · ingediend ${fmtDateNl(cp.submitted_at)}`}
            {cp.external_reference && ` · referentie ${cp.external_reference}`}
          </p>
          <p className="mt-3 text-sm font-medium">{cp.subject}</p>
          <pre className="mt-2 max-h-96 overflow-auto rounded-md bg-stone-50 p-3 text-xs whitespace-pre-wrap">{cp.body}</pre>
        </Card>
      ))}

      <Card title="Bewijs">
        <table>
          <thead>
            <tr><th>Bestand</th><th>Soort</th><th>Vastgelegd</th><th>SHA-256</th><th /></tr>
          </thead>
          <tbody>
            {(evidence ?? []).map((e) => (
              <tr key={e.id}>
                <td>{e.file_name}{e.description && <div className="text-xs text-stone-500">{e.description}</div>}</td>
                <td>{e.kind}</td>
                <td className="whitespace-nowrap">{fmtDateNl(e.captured_at ?? e.created_at)}</td>
                <td className="mono" title={e.sha256}>{e.sha256.slice(0, 16)}…</td>
                <td>{links.has(e.id) ? <a className="link text-sm" href={links.get(e.id)}>Downloaden</a> : <span className="text-xs text-stone-400">niet beschikbaar</span>}</td>
              </tr>
            ))}
            {!evidence?.length && <tr><td colSpan={5} className="text-stone-500">Nog geen bewijs vastgelegd.</td></tr>}
          </tbody>
        </table>
      </Card>

      <Card title="Verloop">
        <ol className="space-y-3 text-sm">
          {(events ?? []).map((e) => (
            <li key={e.id} className="border-l-2 border-stone-200 pl-3">
              <div className="text-stone-500">{fmtDateNl(e.created_at)} · {e.kind === "status_change" && e.to_status ? CASE_STATUS_NL[e.to_status] ?? e.to_status : EVENT_NL[e.kind] ?? e.kind}</div>
              {e.note && <div className="break-words">{e.note}</div>}
            </li>
          ))}
          {!events?.length && <li className="text-stone-500">Nog geen updates.</li>}
        </ol>
      </Card>
    </>
  );
}
