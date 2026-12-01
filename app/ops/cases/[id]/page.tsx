import Link from "next/link";
import { notFound } from "next/navigation";
import { PendingButton } from "@/components/PendingButton";
import { Badge, Button, Card, Defanged, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { authorizationValid, type CaseStatus, TRANSITIONS } from "@/ops/caseFlow";
import { type AbuseContacts, abuseContactOptions, COMPLAINT_TEMPLATES, defaultTemplate, templateRecipient } from "@/ops/complaint";
import {
  addCaseNote, captureHtml, captureScreenshot, changeCaseStatus, createComplaintDraft, evidenceLink, lookupAbuseContacts, recordApproval, recordSubmission, saveComplaint, uploadEvidence, verifyTarget,
} from "../../actions";

// The urlscan screenshot action waits for the scan (up to ~2 minutes).
export const maxDuration = 180;

export default async function CasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { db } = await requireStaff();
  const { data: c } = await db.from("cases").select("*, organizations(id, name), brands(id, name), findings(id, registrable_domain, facts)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: events }, { data: evidence }, { data: complaints }, { data: auths }] = await Promise.all([
    db.from("case_events").select("*").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("evidence").select("*").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("complaints").select("*").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", c.brand_id),
  ]);
  const authorized = (auths ?? []).some((a) => authorizationValid(a));
  const next = TRANSITIONS[c.status as CaseStatus];
  const contacts = (c.findings?.facts as { domain?: AbuseContacts } | null)?.domain;
  const contactOptions = abuseContactOptions(contacts);
  const templates = Object.entries(COMPLAINT_TEMPLATES) as [keyof typeof COMPLAINT_TEMPLATES, (typeof COMPLAINT_TEMPLATES)[keyof typeof COMPLAINT_TEMPLATES]][];
  const suggested = defaultTemplate(c.target_url);
  const lastCheck = (events ?? []).find((e) => e.kind === "verification");
  const check = lastCheck?.data as { outcome?: string; reasons?: string[]; automatic?: boolean } | null | undefined;
  return (
    <>
      <p className="text-sm">
        <Link className="link" href={`/ops/orgs/${c.organizations?.id}`}>{c.organizations?.name}</Link> · <Link className="link" href={`/ops/brands/${c.brands?.id}`}>{c.brands?.name}</Link>
        {c.findings && <> · <Link className="link" href={`/ops/findings/${c.findings.id}`}>finding</Link></>}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <h1>{c.title}</h1>
        <StatusBadge status={c.status} />
        {authorized ? <Badge tone="green">authorized</Badge> : <Badge tone="red">no valid authorization</Badge>}
      </div>
      <Defanged url={c.target_url} />
      {error && <Notice tone="red">{error}</Notice>}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-6 md:col-span-2">
          <Card title="Evidence" actions={
            <div className="flex flex-wrap gap-2">
              <form action={captureScreenshot}><input type="hidden" name="case_id" value={id} /><PendingButton variant="secondary" pendingText="Working… (up to 2 minutes)">Screenshot (urlscan, ~30 s)</PendingButton></form>
              <form action={captureHtml}><input type="hidden" name="case_id" value={id} /><Button variant="secondary" type="submit">Capture page HTML now</Button></form>
            </div>
          }>
            <table>
              <tbody>
                {(evidence ?? []).map((e) => (
                  <tr key={e.id}>
                    <td><Badge>{e.kind}</Badge></td>
                    <td>
                      <form action={evidenceLink}><input type="hidden" name="path" value={e.storage_path} /><button type="submit" className="link text-left">{e.file_name}</button></form>
                      <div className="text-xs text-stone-500">{e.description}</div>
                    </td>
                    <td className="mono text-stone-500">sha256 {e.sha256.slice(0, 16)}…</td>
                    <td className="text-xs">{fmtDate(e.captured_at ?? e.created_at)}</td>
                  </tr>
                ))}
                {!evidence?.length && <tr><td className="text-stone-500">No evidence yet.</td></tr>}
              </tbody>
            </table>
            <form action={uploadEvidence} className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
              <input type="hidden" name="case_id" value={id} />
              <label className="col-span-2">File (png, jpeg, pdf, html, eml; ≤ 10 MB)<input type="file" name="file" required /></label>
              <label>Kind<select name="kind" defaultValue="screenshot"><option>screenshot</option><option>document</option><option>test_purchase</option><option>html</option><option>other</option></select></label>
              <label>Captured at<input type="datetime-local" name="captured_at" /></label>
              <label className="col-span-2 md:col-span-3">Description<input name="description" /></label>
              <div className="self-end"><Button type="submit" variant="secondary">Upload</Button></div>
            </form>
          </Card>
          <Card title="Complaints (sent by hand, never automatically)">
            {(complaints ?? []).map((cp) => (
              <div key={cp.id} className="mb-4 rounded border border-stone-200 p-3">
                <div className="mb-2 flex items-center gap-2 text-sm"><Badge tone={cp.status === "submitted" ? "blue" : "gray"}>{cp.status}</Badge> {cp.channel} → {cp.recipient}{cp.submitted_at && <span className="text-stone-500">· submitted {fmtDate(cp.submitted_at)} {cp.external_reference && `ref ${cp.external_reference}`}</span>}</div>
                {cp.status === "draft" ? (
                  <>
                    <form action={saveComplaint} className="space-y-2">
                      <input type="hidden" name="id" value={cp.id} />
                      <label>Recipient<input name="recipient" defaultValue={cp.recipient} /></label>
                      <label>Subject<input name="subject" defaultValue={cp.subject} /></label>
                      <label>Body<textarea name="body" rows={14} defaultValue={cp.body} className="font-mono text-xs" /></label>
                      <Button type="submit" variant="secondary">Save draft</Button>
                    </form>
                    <form action={recordSubmission} className="mt-3 flex items-end gap-2">
                      <input type="hidden" name="id" value={cp.id} />
                      <label className="flex-1">Reference / ticket number (optional)<input name="external_reference" /></label>
                      <Button type="submit" disabled={!["approved", "not_removed", "removed"].includes(c.status)}>I sent this — record submission</Button>
                    </form>
                    {!["approved", "not_removed", "removed"].includes(c.status) && <p className="mt-1 text-xs text-amber-700">Recording a submission needs customer approval first.</p>}
                  </>
                ) : (
                  <pre className="whitespace-pre-wrap text-xs text-stone-700">{cp.subject}{"\n\n"}{cp.body}</pre>
                )}
              </div>
            ))}
            <form action={createComplaintDraft} className="grid grid-cols-2 gap-2 md:grid-cols-3">
              <input type="hidden" name="case_id" value={id} />
              <label>Template<select name="template" defaultValue={suggested}>{templates.map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
              <label className="md:col-span-2">
                Recipient <span className="font-normal text-stone-500">(empty = the template&apos;s form, else the abuse contact)</span>
                <input name="recipient" list="abuse-contacts" placeholder={contactOptions[0]?.value ?? "abuse email or form URL"} />
                <datalist id="abuse-contacts">{contactOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</datalist>
              </label>
              <label>Seller / account <span className="font-normal text-stone-500">(optional)</span><input name="seller" placeholder="as shown on the platform" /></label>
              <div className="flex items-end"><Button type="submit" variant="secondary" disabled={!authorized}>Draft complaint</Button></div>
            </form>
            <details className="mt-3 text-xs text-stone-600">
              <summary className="cursor-pointer font-medium text-brand">Where to report and what each platform asks for</summary>
              <ul className="mt-2 space-y-2">
                {templates.map(([k, t]) => {
                  const to = templateRecipient(k, contacts);
                  return (
                    <li key={k} className={k === suggested ? "rounded bg-amber-50 p-1.5" : "p-1.5"}>
                      <span className="font-medium text-stone-800">{t.label}</span>{k === suggested && " (suggested)"}: {t.where}
                      {to && <> Recipient: <span className="font-mono">{to}</span>.</>}
                      {t.needs.length > 0 && <> Needs: {t.needs.join("; ")}.</>}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2">Nothing is sent from here: copy the draft into the platform&apos;s form or your mailbox, then record the submission.</p>
            </details>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-600">
              <span className="font-medium">Abuse contacts:</span>
              {contactOptions.length ? contactOptions.map((o) => <span key={o.value} className="rounded bg-stone-100 px-1.5 py-0.5">{o.label}: {o.value}</span>) : <span className="text-stone-400">none known yet{contacts?.registrar ? ` (registrar ${contacts.registrar})` : ""}</span>}
              <form action={lookupAbuseContacts}>
                <input type="hidden" name="case_id" value={id} />
                <Button type="submit" variant="secondary">Look up (RDAP)</Button>
              </form>
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Status">
            {c.status === "awaiting_approval" && (
              <form action={recordApproval} className="mb-4 space-y-2">
                <input type="hidden" name="id" value={id} />
                <label>Customer approved via<input name="note" placeholder="email from J. Jansen, 1 Dec 2026" required /></label>
                <Button type="submit">Record customer approval</Button>
              </form>
            )}
            {c.approved_at && <p className="mb-3 text-sm text-stone-600">Approved {fmtDate(c.approved_at)}</p>}
            {lastCheck && (["submitted", "acknowledged", "not_removed"] as string[]).includes(c.status) && (
              <div className={`mb-3 rounded-md border p-2 text-sm ${check?.outcome === "looks_removed" ? "border-amber-300 bg-amber-50" : "border-stone-200"}`}>
                <div className="font-medium">
                  {check?.outcome === "looks_removed" ? "Looks removed: confirm by moving to removed" : check?.outcome === "online" ? "Still online" : check?.outcome === "inconclusive" ? "Re-check inconclusive" : "Last re-check"}
                </div>
                <div className="text-xs text-stone-600">{check?.automatic ? "Automatic daily re-check" : "Manual re-check"} · {fmtDate(lastCheck.created_at)}{check?.reasons?.length ? ` · ${check.reasons.join("; ")}` : ""}</div>
              </div>
            )}
            {(["submitted", "acknowledged", "not_removed", "removed"] as string[]).includes(c.status) && (
              <form action={verifyTarget} className="mb-4">
                <input type="hidden" name="case_id" value={id} />
                <Button type="submit" variant="secondary">Re-check target now</Button>
              </form>
            )}
            <form action={changeCaseStatus} className="space-y-2">
              <input type="hidden" name="id" value={id} />
              <label>Move to<select name="to">{next.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}</select></label>
              <label>Note <span className="font-normal text-stone-500">(customer sees it)</span><input name="note" /></label>
              <Button type="submit" variant="secondary">Change status</Button>
            </form>
            <p className="mt-3 text-xs text-stone-500">&quot;Removed&quot; needs a re-check after submission; submitted cases are re-checked daily and never marked removed automatically. Approval comes from the customer.</p>
          </Card>
          <Card title="Timeline">
            <form action={addCaseNote} className="mb-3 space-y-2">
              <input type="hidden" name="id" value={id} />
              <textarea name="note" rows={2} placeholder="Note or response received" />
              <div className="flex gap-2">
                <button name="kind" value="note" className="rounded border border-stone-300 px-2 py-1 text-xs" type="submit">Add internal note</button>
                <button name="kind" value="response_received" className="rounded border border-stone-300 px-2 py-1 text-xs" type="submit">Log response (customer sees it)</button>
              </div>
            </form>
            <ol className="space-y-2 text-sm">
              {(events ?? []).map((e) => (
                <li key={e.id} className="border-l-2 border-stone-200 pl-2">
                  <div className="text-xs text-stone-500">{fmtDate(e.created_at)} · {e.kind.replaceAll("_", " ")}</div>
                  {e.kind === "status_change" && <div>{e.from_status} → <b>{e.to_status}</b></div>}
                  {e.note && <div className="break-words">{e.note}</div>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
