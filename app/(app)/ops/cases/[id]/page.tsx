import Link from "next/link";
import { notFound } from "next/navigation";
import { Btn, Callout, DefangedUrl, KeyValues, Level, PageHeader, Panel, StatusDot, Tag, Timeline } from "@/components/app/ui";
import { PendingButton } from "@/components/PendingButton";
import { requireStaff } from "@/lib/auth";
import { CUSTOMER_CATEGORIES, caseRef, PRIORITIES, REMOVAL_BASES, RISK_LEVELS } from "@/lib/threats";
import { authorizationValid, type CaseStatus, TRANSITIONS } from "@/ops/caseFlow";
import { type AbuseContacts, abuseContactOptions, COMPLAINT_TEMPLATES, defaultTemplate, templateRecipient } from "@/ops/complaint";
import { DICTS } from "@/portal/i18n";
import { statusTone } from "@/portal/view";
import {
  addCaseNote, captureHtml, captureScreenshot, changeCaseStatus, createComplaintDraft, evidenceLink, linkFindingToCase, lookupAbuseContacts, publishCase, recordApproval, recordSubmission, replyToCustomer,
  saveComplaint, setEvidenceVisibility, unlinkFinding, updateCaseMeta, updateTakedown, uploadEvidence, verifyTarget,
} from "../../actions";

export const metadata = { title: "Case" };
// The urlscan screenshot action waits for the scan (up to ~2 minutes).
export const maxDuration = 180;

const nl = DICTS.nl;
const fmt = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("nl-NL", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" }) : "–");
const BASIS_LABEL: Record<string, string> = {
  recipient_confirmed: "Removed: confirmed by the recipient (needs a logged response)",
  independently_verified: "Removed: independently verified (needs a re-check after submission)",
  inaccessible: "Closed: site inaccessible, not attributed to us",
  already_inactive: "Closed: was already inactive",
  not_attributable: "Closed: gone, not because of our request",
};

export default async function CasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { db } = await requireStaff();
  const { data: c } = await db.from("cases").select("*, organizations(id, name), brands(id, name)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const [{ data: events }, { data: evidence }, { data: complaints }, { data: auths }, { data: findings }, { data: decisions }, { data: messages }, { data: staff }, { data: lead }] = await Promise.all([
    db.from("case_events").select("*").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("evidence").select("*").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("complaints").select("*").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", c.brand_id),
    db.from("findings").select("id, url, registrable_domain, score, review_status, last_seen").eq("case_id", id).order("score", { ascending: false }),
    db.from("case_decisions").select("*").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("case_messages").select("*").eq("case_id", id).order("created_at"),
    db.from("staff").select("user_id, display_name"),
    c.finding_id ? db.from("findings").select("id, facts").eq("id", c.finding_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const authorized = (auths ?? []).some((a) => authorizationValid(a));
  const next = TRANSITIONS[c.status as CaseStatus] ?? [];
  const contacts = (lead?.facts as { domain?: AbuseContacts } | null)?.domain;
  const contactOptions = abuseContactOptions(contacts);
  const templates = Object.entries(COMPLAINT_TEMPLATES) as [keyof typeof COMPLAINT_TEMPLATES, (typeof COMPLAINT_TEMPLATES)[keyof typeof COMPLAINT_TEMPLATES]][];
  const suggested = defaultTemplate(c.target_url);
  const lastCheck = (events ?? []).find((e) => e.kind === "verification");
  const check = lastCheck?.data as { outcome?: string; reasons?: string[]; automatic?: boolean } | null | undefined;
  const staffName = (uid: string | null) => (staff ?? []).find((x) => x.user_id === uid)?.display_name ?? (uid ? `staff ${uid.slice(0, 6)}` : "unassigned");
  const visibleEvidence = (evidence ?? []).filter((e) => e.customer_visible).length;
  const canSubmit = ["approved", "not_removed", "removed"].includes(c.status);

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/ops/cases", label: "Cases" }, { href: `/ops/orgs/${c.organizations?.id}`, label: c.organizations?.name ?? "" }, { href: `/ops/brands/${c.brands?.id}`, label: c.brands?.name ?? "" }]}
        title={c.title}
        meta={
          <>
            <StatusDot tone={statusTone(c.status)}>{c.status.replaceAll("_", " ")}</StatusDot>
            <span className="num">{caseRef(id)}</span>
            <span>Priority {c.priority}</span>
            <span>Owner: {staffName(c.assigned_to)}</span>
            <StatusDot tone={c.published_at ? "ok" : "muted"}>{c.published_at ? `Published ${fmt(c.published_at)}` : "Internal only"}</StatusDot>
            <StatusDot tone={authorized ? "ok" : "alert"}>{authorized ? "Authorization valid" : "No valid authorization"}</StatusDot>
            {c.follow_up_at && <span>Follow up {c.follow_up_at}</span>}
          </>
        }
      />
      <div className="space-y-6">
        <DefangedUrl url={c.target_url} className="block" />
        {error && <Callout tone="error">{error}</Callout>}
        {c.status === "info_requested" && <Callout tone="attention" title="The customer asked for more information">Answer in the customer conversation below, then move the case back to awaiting approval.</Callout>}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <Panel title="Customer view" description="Only these fields, customer-visible evidence, status and timeline reach the customer, and only once published. Facts only: no legal conclusions.">
              <form action={publishCase} className="space-y-3">
                <input type="hidden" name="id" value={id} />
                <div className="grid gap-3 md:grid-cols-[1fr_14rem_9rem]">
                  <label>Customer title<input name="customer_title" defaultValue={c.customer_title ?? c.title} maxLength={200} /></label>
                  <label>Threat category<select name="customer_category" defaultValue={c.customer_category ?? ""}><option value="">–</option>{CUSTOMER_CATEGORIES.map((k) => <option key={k} value={k}>{DICTS.en.category[k]}</option>)}</select></label>
                  <label>Risk<select name="risk_level" defaultValue={c.risk_level ?? ""}><option value="">–</option>{RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
                </div>
                <label>Why it is relevant (customer summary, Dutch for NL customers)<textarea name="customer_summary" rows={4} defaultValue={c.customer_summary ?? ""} maxLength={4000} placeholder="What we observed and why it matters. Say 'vermoedelijk' where it is not established." /></label>
                <div className="grid gap-3 md:grid-cols-2">
                  <label>Recommended next step<textarea name="recommended_action" rows={2} defaultValue={c.recommended_action ?? ""} maxLength={1000} /></label>
                  <label>Proposed action (shown on the approval)<textarea name="proposed_action" rows={2} defaultValue={c.proposed_action ?? ""} maxLength={1000} placeholder="e.g. Takedown request to registrar NameCheap for trademark misuse and fraud" /></label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn>Save</Btn>
                  {c.published_at ? <Btn name="publish" value="0" variant="danger">Unpublish</Btn> : <Btn name="publish" value="1" variant="primary">Save and publish to customer</Btn>}
                  <span className="self-center text-[12px] text-muted">{visibleEvidence} of {evidence?.length ?? 0} evidence items customer-visible. High risk sends the customer an e-mail on publication.</span>
                </div>
              </form>
            </Panel>

            <Panel title="Related findings" description="A case can hold several URLs or listings of the same threat. Each finding belongs to at most one case." flush>
              <table className="tbl-flush tbl-dense">
                <tbody>
                  {(findings ?? []).map((f) => (
                    <tr key={f.id}>
                      <td className="num w-12 font-[600]">{f.score}</td>
                      <td><Link className="link" href={`/ops/findings/${f.id}`}>{f.registrable_domain}</Link><div><DefangedUrl url={f.url} /></div></td>
                      <td className="text-[12px] text-muted">{f.review_status.replace("_", " ")}</td>
                      <td className="text-right">
                        {f.id !== c.finding_id && (
                          <form action={unlinkFinding}><input type="hidden" name="case_id" value={id} /><input type="hidden" name="finding_id" value={f.id} /><Btn size="sm" variant="ghost">Remove</Btn></form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <form action={linkFindingToCase} className="flex flex-wrap items-end gap-2 border-t border-line px-4 py-3">
                <input type="hidden" name="case_id" value={id} />
                <input type="hidden" name="from_case" value="1" />
                <label className="min-w-[16rem] flex-1">Add finding by id<input name="finding_id" placeholder="finding id (same brand)" pattern="[0-9a-f-]{36}" required /></label>
                <Btn size="sm">Add</Btn>
              </form>
            </Panel>

            <Panel
              title="Evidence"
              description="Internal by default. Mark what the customer may see; page HTML from suspect sites stays internal."
              flush
              actions={
                <>
                  <form action={captureScreenshot}><input type="hidden" name="case_id" value={id} /><PendingButton variant="secondary" pendingText="Working… (up to 2 min)">Screenshot (urlscan)</PendingButton></form>
                  <form action={captureHtml}><input type="hidden" name="case_id" value={id} /><Btn size="sm">Capture HTML</Btn></form>
                </>
              }
            >
              <table className="tbl-flush tbl-dense">
                <tbody>
                  {(evidence ?? []).map((e) => (
                    <tr key={e.id}>
                      <td className="w-24"><Tag>{e.kind.replace("_", " ")}</Tag></td>
                      <td>
                        <form action={evidenceLink}><input type="hidden" name="path" value={e.storage_path} /><button type="submit" className="text-left font-[540] hover:underline">{e.file_name}</button></form>
                        {e.description && <div className="text-[12px] text-muted">{e.description}</div>}
                        <div className="mono text-subtle">sha256 {e.sha256.slice(0, 16)}… · {fmt(e.captured_at ?? e.created_at)}</div>
                      </td>
                      <td className="w-[1%] text-right whitespace-nowrap">
                        <form action={setEvidenceVisibility} className="flex items-center justify-end gap-2">
                          <input type="hidden" name="id" value={e.id} />
                          <StatusDot tone={e.customer_visible ? "ok" : "muted"}>{e.customer_visible ? "Customer sees" : "Internal"}</StatusDot>
                          {e.kind !== "html" && <Btn size="sm" name="visible" value={e.customer_visible ? "0" : "1"} variant="ghost">{e.customer_visible ? "Hide" : "Share"}</Btn>}
                        </form>
                      </td>
                    </tr>
                  ))}
                  {!evidence?.length && <tr><td className="text-muted">No evidence yet.</td></tr>}
                </tbody>
              </table>
              <form action={uploadEvidence} className="grid gap-2 border-t border-line px-4 py-3 md:grid-cols-4">
                <input type="hidden" name="case_id" value={id} />
                <label className="md:col-span-2">File (png, jpeg, webp, pdf, txt, html, eml; ≤ 10 MB)<input type="file" name="file" required className="mt-1 block text-[12.5px]" /></label>
                <label>Kind<select name="kind" defaultValue="screenshot"><option>screenshot</option><option>document</option><option>test_purchase</option><option>html</option><option>other</option></select></label>
                <label>Captured at<input type="datetime-local" name="captured_at" /></label>
                <label className="md:col-span-3">Description<input name="description" /></label>
                <div className="flex items-end gap-3">
                  <label className="flex items-center gap-1.5 font-normal"><input type="checkbox" name="customer_visible" defaultChecked /> Customer sees</label>
                  <Btn size="sm">Upload</Btn>
                </div>
              </form>
            </Panel>

            <Panel title="Takedown requests" description="Drafted from templates, sent by hand, never automatically. Track responses on the Takedowns page.">
              <div className="space-y-4">
                {(complaints ?? []).map((cp) => (
                  <div key={cp.id} className="rounded-lg border border-line p-3">
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-[13px]">
                      <StatusDot tone={cp.status === "submitted" ? "warn" : "muted"}>{cp.status}</StatusDot>
                      <span className="font-[540]">{cp.channel}</span> → <span className="mono">{cp.recipient}</span>
                      {cp.submitted_at && <span className="text-muted">· submitted {fmt(cp.submitted_at)}{cp.external_reference && ` · ref ${cp.external_reference}`} · outcome {cp.outcome}</span>}
                    </div>
                    {cp.status === "draft" ? (
                      <>
                        <form action={saveComplaint} className="space-y-2">
                          <input type="hidden" name="id" value={cp.id} />
                          <label>Recipient<input name="recipient" defaultValue={cp.recipient} /></label>
                          <label>Subject<input name="subject" defaultValue={cp.subject} /></label>
                          <label>Body<textarea name="body" rows={12} defaultValue={cp.body} className="font-mono !text-[12px]" /></label>
                          <Btn size="sm">Save draft</Btn>
                        </form>
                        <form action={recordSubmission} className="mt-3 flex flex-wrap items-end gap-2">
                          <input type="hidden" name="id" value={cp.id} />
                          <label className="min-w-[12rem] flex-1">Reference / ticket number<input name="external_reference" /></label>
                          <Btn size="sm" variant="primary" disabled={!canSubmit}>I sent this: record submission</Btn>
                        </form>
                        {!canSubmit && <p className="mt-1 text-[12px] text-warn">Recording a submission needs the customer&apos;s approval first.</p>}
                      </>
                    ) : (
                      <>
                        <pre className="max-h-64 overflow-auto rounded-md bg-canvas p-2 font-mono text-[11.5px] whitespace-pre-wrap">{cp.subject}{"\n\n"}{cp.body}</pre>
                        <form action={updateTakedown} className="mt-3 grid gap-2 md:grid-cols-4">
                          <input type="hidden" name="id" value={cp.id} />
                          <input type="hidden" name="back" value={`/ops/cases/${id}`} />
                          <label>Outcome<select name="outcome" defaultValue={cp.outcome}>{["pending", "acknowledged", "more_info", "removed", "rejected", "no_response"].map((o) => <option key={o}>{o}</option>)}</select></label>
                          <label>Follow up on<input type="date" name="follow_up_at" defaultValue={cp.follow_up_at ?? ""} /></label>
                          <label className="md:col-span-2">Response received (internal)<input name="response" placeholder="what the recipient said" /></label>
                          <label className="md:col-span-3">Customer-facing note (optional)<input name="customer_note" placeholder="shown in the customer's timeline" /></label>
                          <div className="flex items-end"><Btn size="sm">Save</Btn></div>
                        </form>
                      </>
                    )}
                  </div>
                ))}
                <form action={createComplaintDraft} className="grid gap-2 md:grid-cols-3">
                  <input type="hidden" name="case_id" value={id} />
                  <label>Template<select name="template" defaultValue={suggested}>{templates.map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
                  <label className="md:col-span-2">Recipient <span className="font-normal text-muted">(empty = template&apos;s form, else the abuse contact)</span>
                    <input name="recipient" list="abuse-contacts" placeholder={contactOptions[0]?.value ?? "abuse email or form URL"} />
                    <datalist id="abuse-contacts">{contactOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</datalist>
                  </label>
                  <label>Seller / account <span className="font-normal text-muted">(optional)</span><input name="seller" /></label>
                  <div className="flex items-end"><Btn size="sm" disabled={!authorized}>Draft request</Btn></div>
                </form>
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                  <span className="font-[540]">Abuse contacts:</span>
                  {contactOptions.length ? contactOptions.map((o) => <Tag key={o.value}>{o.label}: {o.value}</Tag>) : <span>none known yet{contacts?.registrar ? ` (registrar ${contacts.registrar})` : ""}</span>}
                  <form action={lookupAbuseContacts}><input type="hidden" name="case_id" value={id} /><Btn size="sm" variant="ghost">Look up (RDAP)</Btn></form>
                </div>
                <details className="text-[12px] text-muted">
                  <summary className="cursor-pointer font-[540] text-ink">Where to report and what each platform asks for</summary>
                  <ul className="mt-2 space-y-1.5">
                    {templates.map(([k, t]) => {
                      const to = templateRecipient(k, contacts);
                      return (
                        <li key={k}><span className="font-[540] text-ink">{t.label}</span>{k === suggested && " (suggested)"}: {t.where}{to && <> Recipient: <span className="mono">{to}</span>.</>}{t.needs.length > 0 && <> Needs: {t.needs.join("; ")}.</>}</li>
                      );
                    })}
                  </ul>
                </details>
              </div>
            </Panel>

            <Panel title="Conversation with the customer" description={c.published_at ? "Visible in the customer's portal." : "Publish the case to message the customer about it."}>
              <ul className="mb-3 space-y-2">
                {(messages ?? []).map((m) => (
                  <li key={m.id} className={m.author_kind === "customer" ? "mr-10 rounded-lg border border-line px-3 py-2" : "ml-10 rounded-lg bg-canvas px-3 py-2"}>
                    <p className="text-[12px] text-muted">{m.author_kind === "customer" ? c.organizations?.name : "Unfake"} · {m.kind.replace("_", " ")} · {fmt(m.created_at)}{m.author_kind === "customer" && !m.handled_at && <span className="ml-2 font-[560] text-alert-ink">unanswered</span>}</p>
                    <p className="mt-0.5 text-[13px] whitespace-pre-line">{m.body}</p>
                  </li>
                ))}
                {!messages?.length && <li className="text-[13px] text-muted">No messages.</li>}
              </ul>
              {c.published_at && (
                <form action={replyToCustomer} className="space-y-2">
                  <input type="hidden" name="org_id" value={c.org_id} />
                  <input type="hidden" name="case_id" value={id} />
                  <textarea name="body" rows={2} required maxLength={4000} placeholder="Reply to the customer" />
                  <Btn size="sm" variant="primary">Send to customer</Btn>
                </form>
              )}
            </Panel>
          </div>

          <div className="min-w-0 space-y-6">
            <Panel title="Workflow">
              <div className="space-y-4">
                {["awaiting_approval", "info_requested"].includes(c.status) && (
                  <form action={recordApproval} className="space-y-2 rounded-lg bg-canvas p-3">
                    <input type="hidden" name="id" value={id} />
                    <p className="text-[12.5px] text-muted">Customer decided outside the portal? Record it (audit-logged as recorded by Unfake).</p>
                    <label>Decision<select name="decision" defaultValue="approved"><option value="approved">approved</option><option value="rejected">rejected</option><option value="info_requested">asked for more information</option></select></label>
                    <label>How and when<input name="note" placeholder="email from J. Jansen, 1 Dec 2026" required minLength={10} /></label>
                    <Btn size="sm">Record customer decision</Btn>
                  </form>
                )}
                {c.approved_at && <p className="text-[12.5px] text-muted">Approved {fmt(c.approved_at)}</p>}
                {lastCheck && ["submitted", "acknowledged", "not_removed"].includes(c.status) && (
                  <Callout tone={check?.outcome === "looks_removed" ? "attention" : "neutral"} title={check?.outcome === "looks_removed" ? "Looks removed: confirm as independently verified" : check?.outcome === "online" ? "Still online" : "Last re-check"}>
                    {check?.automatic ? "Automatic daily re-check" : "Manual re-check"} · {fmt(lastCheck.created_at)}{check?.reasons?.length ? ` · ${check.reasons.join("; ")}` : ""}
                  </Callout>
                )}
                {["submitted", "acknowledged", "not_removed", "removed"].includes(c.status) && (
                  <form action={verifyTarget}><input type="hidden" name="case_id" value={id} /><Btn size="sm">Re-check target now</Btn></form>
                )}
                <form action={changeCaseStatus} className="space-y-2.5">
                  <input type="hidden" name="id" value={id} />
                  <label>Move to<select name="to">{next.map((x) => <option key={x} value={x}>{x.replaceAll("_", " ")}</option>)}</select></label>
                  <label>Removal / closing basis <span className="font-normal text-muted">(for removed or closed)</span>
                    <select name="removal_basis" defaultValue=""><option value="">–</option>{REMOVAL_BASES.map((b) => <option key={b} value={b}>{BASIS_LABEL[b]}</option>)}</select>
                  </label>
                  <label>Internal note<input name="note" /></label>
                  <label>Update for the customer <span className="font-normal text-muted">(optional, shown in the portal)</span><input name="customer_note" /></label>
                  <Btn size="sm" variant="primary">Change status</Btn>
                </form>
                <p className="text-[12px] text-muted">Removal needs the recipient&apos;s confirmation or our own re-check after submission. A site that went offline on its own is closed as inaccessible, never as removed.</p>
              </div>
            </Panel>

            <Panel title="Case details">
              <form action={updateCaseMeta} className="space-y-2.5">
                <input type="hidden" name="id" value={id} />
                <label>Internal title<input name="title" defaultValue={c.title} /></label>
                <div className="grid grid-cols-2 gap-2">
                  <label>Priority<select name="priority" defaultValue={c.priority}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></label>
                  <label>Follow up<input type="date" name="follow_up_at" defaultValue={c.follow_up_at ?? ""} /></label>
                </div>
                <label>Assigned to<select name="assigned_to" defaultValue={c.assigned_to ?? ""}><option value="">unassigned</option>{(staff ?? []).map((x) => <option key={x.user_id} value={x.user_id}>{staffName(x.user_id)}</option>)}</select></label>
                <Btn size="sm">Save</Btn>
              </form>
              <div className="mt-4 border-t border-line pt-3">
                <KeyValues rows={[
                  ["Customer risk", c.risk_level ? <Level key="r" level={c.risk_level === "high" ? 3 : c.risk_level === "medium" ? 2 : 1} label={c.risk_level} /> : "not set"],
                  ["Customer category", c.customer_category ? nl.category[c.customer_category as keyof typeof nl.category] : "not set"],
                  ["Engine category", c.threat_type ?? "–"],
                  ["Channel", c.channel ?? "–"],
                ]} />
              </div>
            </Panel>

            <Panel title="Customer decisions" description="Append-only record: who decided what, on which evidence version.">
              {decisions?.length ? (
                <ul className="space-y-2.5 text-[12.5px]">
                  {decisions.map((d) => (
                    <li key={d.id}>
                      <span className="font-[560]">{d.decision.replace("_", " ")}</span> by {d.recorded_by_staff ? "Unfake (recorded)" : `${d.user_email} (${d.user_role})`} · {fmt(d.created_at)}
                      <div className="text-muted">Action: {d.action}</div>
                      <div className="mono text-subtle">evidence {d.evidence_version.slice(0, 16)}…</div>
                      {d.comment && <div className="text-ink/80">“{d.comment}”</div>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted">No decisions yet.</p>
              )}
            </Panel>

            <Panel title="Timeline (internal)">
              <form action={addCaseNote} className="mb-4 space-y-2">
                <input type="hidden" name="id" value={id} />
                <textarea name="note" rows={2} placeholder="Internal note" />
                <Btn size="sm" name="kind" value="note">Add internal note</Btn>
              </form>
              <Timeline
                fmt={fmt}
                empty="No events."
                items={(events ?? []).map((e) => ({
                  key: String(e.id),
                  at: e.created_at,
                  tone: e.kind === "status_change" ? statusTone(e.to_status) : "muted",
                  title: e.kind === "status_change" ? `${e.from_status ?? "–"} → ${e.to_status}` : e.kind.replaceAll("_", " "),
                  who: e.actor ? ((staff ?? []).some((x) => x.user_id === e.actor) ? staffName(e.actor) : "customer user") : "system",
                  body: <>{e.note}{(e.data as { customer_note?: string } | null)?.customer_note && <span className="block text-[12px] text-muted">Customer sees: {(e.data as { customer_note?: string }).customer_note}</span>}</>,
                }))}
              />
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}
