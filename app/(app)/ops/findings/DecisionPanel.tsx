import Link from "next/link";
import { Btn, BtnLink, KeyValues, OpsUrl, Panel, StatusDot, Tag } from "@/components/app/ui";
import { CATEGORY_LABEL } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { caseRef, platformOf, queueGroupKey } from "@/lib/threats";
import { authorizationValid } from "@/ops/caseFlow";
import { priorityBand } from "@/ops/queue";
import { externalSourcesOf } from "@/ops/salesReport";
import { statusTone } from "@/portal/view";
import { createCase, decideFinding, linkFindingToCase, saveReportFields } from "../actions";

type FindingRow = {
  id: string;
  org_id: string;
  brand_id: string;
  url: string;
  registrable_domain: string;
  score: number;
  category: string | null;
  human_category: string | null;
  review_status: string;
  review_note: string | null;
  report_note?: string | null;
  report_sources?: unknown;
  report_conclusion?: string | null;
  visible_to_customer: boolean;
  case_id: string | null;
  merged_into: string | null;
  first_seen: string;
  last_seen: string;
  facts: unknown;
  brands: { id: string; name: string; official_domains: string[]; authorized_domains: string[] } | null;
  organizations: { id: string; name: string } | null;
};

const REVIEW_LABEL: Record<string, string> = { new: "New", watch: "Watching", confirmed_threat: "Confirmed threat", dismissed: "Dismissed" };

export function FindingHeader({ f, compact }: { f: FindingRow; compact?: boolean }) {
  const band = priorityBand(f.score);
  const p = platformOf(f.url);
  return (
    <header className="space-y-2">
      {!compact && (
        <nav className="flex flex-wrap gap-1.5 text-[13px] text-muted">
          <Link href="/ops/findings" className="hover:text-ink">Review queue</Link>
          <span className="text-line-strong">/</span>
          <Link href={`/ops/orgs/${f.organizations?.id}`} className="hover:text-ink">{f.organizations?.name}</Link>
          <span className="text-line-strong">/</span>
          <Link href={`/ops/brands/${f.brands?.id}`} className="hover:text-ink">{f.brands?.name}</Link>
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h1 className={compact ? "!text-[17px]" : undefined}>{p.kind === "website" ? f.registrable_domain : `${p.name} · ${(f.facts as { seller?: string })?.seller ?? "listing"}`}</h1>
        <Tag>{CATEGORY_LABEL[f.human_category ?? f.category ?? ""] ?? f.human_category ?? f.category ?? "unassessed"}</Tag>
        {f.human_category && <span className="text-[12px] text-muted">(reclassified; engine said {CATEGORY_LABEL[f.category ?? ""] ?? f.category})</span>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
        <span title="Internal priority score from deterministic rules. Not a probability of fraud or infringement.">
          Priority <span className="num font-[600] text-ink">{f.score}</span>/100 · {band.label}
        </span>
        <StatusDot tone={f.review_status === "confirmed_threat" ? "alert" : f.review_status === "dismissed" ? "muted" : f.review_status === "watch" ? "warn" : "info"}>{REVIEW_LABEL[f.review_status] ?? f.review_status}</StatusDot>
        {f.visible_to_customer && <StatusDot tone="ok">Shared with customer</StatusDot>}
        {compact && <span>{f.organizations?.name} · {f.brands?.name}</span>}
      </div>
      <OpsUrl url={f.url} className="block" />
    </header>
  );
}

/** Analyst decisions with mandatory reasons for significant overrides, history, and the case link. */
export async function DecisionPanel({ f, back }: { f: FindingRow; back: string }) {
  const { db } = await requireStaff();
  const [{ data: history }, { data: linked }, { data: openCases }, { data: auths }, { data: siblings }] = await Promise.all([
    db.from("finding_decisions").select("id, decision, from_status, to_status, to_category, reason, actor, created_at").eq("finding_id", f.id).order("created_at", { ascending: false }).limit(20),
    f.case_id ? db.from("cases").select("id, title, status, published_at").eq("id", f.case_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("cases").select("id, title, status, target_url").eq("brand_id", f.brand_id).not("status", "in", "(closed,withdrawn,removed)").order("updated_at", { ascending: false }).limit(50),
    db.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", f.brand_id),
    db.from("findings").select("id, url, score, review_status, registrable_domain, facts->seller").eq("brand_id", f.brand_id).eq("registrable_domain", f.registrable_domain).neq("id", f.id).limit(30),
  ]);
  const authorized = (auths ?? []).some((a) => authorizationValid(a));
  const key = queueGroupKey(f);
  const sameGroup = (siblings ?? []).filter((x) => queueGroupKey({ ...x, brand_id: f.brand_id, facts: { seller: x.seller as string | undefined } }) === key);
  // Suggest the existing open case for the same underlying threat instead of opening a duplicate.
  const duplicateCase = (openCases ?? []).find((c) => queueGroupKey({ brand_id: f.brand_id, registrable_domain: hostOfSafe(c.target_url), url: c.target_url }) === key || c.target_url === f.url);
  const strong = f.score >= 60;
  const hidden = (
    <>
      <input type="hidden" name="id" value={f.id} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  return (
    <Panel title="Decision" description="Reasons are stored in the audit log. Dismissing a high-priority finding, confirming a low one, reclassifying and marking legitimate need a reason.">
      <div className="grid gap-5 lg:grid-cols-[1fr_17rem]">
        <div className="space-y-3">
          <form action={decideFinding} className="space-y-2.5">
            {hidden}
            <label htmlFor={`reason-${f.id}`}>Reason / note {strong ? <span className="font-normal text-muted">(required to dismiss: priority {f.score})</span> : <span className="font-normal text-muted">(optional for routine decisions)</span>}</label>
            <textarea id={`reason-${f.id}`} name="reason" rows={2} maxLength={1000} placeholder="What did you check? e.g. 'authorized retailer per brand list', 'same kit as …'" />
            <div className="flex flex-wrap gap-1.5">
              <Btn size="sm" name="decision" value="confirm" variant="primary" id="qa-confirm">Confirm threat</Btn>
              <Btn size="sm" name="decision" value="watch" id="qa-watch">Watch</Btn>
              <Btn size="sm" name="decision" value="request_evidence">Request more evidence</Btn>
              <Btn size="sm" name="decision" value="legitimate">Mark legitimate</Btn>
              <Btn size="sm" name="decision" value="dismiss" variant="danger" id="qa-dismiss">Dismiss</Btn>
              {f.review_status !== "new" && <Btn size="sm" name="decision" value="reopen" variant="ghost">Back to new</Btn>}
            </div>
            {sameGroup.length > 0 && (
              <label className="flex items-center gap-2 text-[12.5px] font-normal text-muted">
                <input type="checkbox" name="group" value={sameGroup.map((x) => x.id).join(",")} />
                Also apply Dismiss/Watch to {sameGroup.length} other URL{sameGroup.length > 1 ? "s" : ""} in this {platformOf(f.url).kind === "website" ? "domain" : "seller/listing"} group (never to Confirm)
              </label>
            )}
          </form>
          <details className="rounded-lg border border-line">
            <summary className="cursor-pointer px-3 py-2 text-[13px] font-[540] text-muted hover:text-ink">Reclassify · merge duplicate · customer visibility</summary>
            <div className="space-y-3 border-t border-line p-3">
              <form action={decideFinding} className="flex flex-wrap items-end gap-2">
                {hidden}
                <input type="hidden" name="decision" value="reclassify" />
                <label className="w-56">Category
                  <select name="category" defaultValue={f.human_category ?? f.category ?? ""}>
                    {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label className="min-w-[12rem] flex-1">Reason<input name="reason" required minLength={5} /></label>
                <Btn size="sm">Reclassify</Btn>
              </form>
              <form action={decideFinding} className="flex flex-wrap items-end gap-2">
                {hidden}
                <input type="hidden" name="decision" value="merge" />
                <label className="min-w-[16rem] flex-1">Duplicate of (finding id or URL in the queue)<input name="target" required placeholder="finding id" /></label>
                <Btn size="sm">Merge</Btn>
              </form>
              <form action={decideFinding} className="flex flex-wrap items-center gap-2">
                {hidden}
                <input type="hidden" name="decision" value={f.visible_to_customer ? "unpublish" : "publish"} />
                <span className="text-[12.5px] text-muted">{f.visible_to_customer ? "Shown in the customer portal under 'being watched'." : "Not visible to the customer. Publishing shows it under 'being watched' (no case, no enforcement)."}</span>
                <Btn size="sm">{f.visible_to_customer ? "Hide from customer" : "Share with customer"}</Btn>
              </form>
            </div>
          </details>
          <details className="rounded-lg border border-line">
            <summary className="cursor-pointer px-3 py-2 text-[13px] font-[540] text-muted hover:text-ink">Report (PDF) · conclusion, note for the brand, external sources</summary>
            <form action={saveReportFields} className="space-y-2.5 border-t border-line p-3">
              {hidden}
              <label className="block">Conclusion in the report
                <select name="report_conclusion" defaultValue={f.report_conclusion ?? ""}>
                  <option value="">Automatic (from the evidence)</option>
                  <option value="observation">Confirmed observation</option>
                  <option value="infringement">Confirmed infringement</option>
                  <option value="suspected_fraud">Suspected fraud</option>
                </select>
              </label>
              <p className="text-[12px] text-muted">An image-search match with nothing else is always shown as an observation. Takedowns are only recommended for infringement or fraud with a valid authorisation.</p>
              <label className="block">Note for the brand <span className="font-normal text-muted">(shown as the analyst&apos;s assessment; empty = the confirm reason)</span>
                <textarea name="report_note" rows={3} maxLength={1500} defaultValue={f.report_note ?? ""} />
              </label>
              <label className="block">External sources <span className="font-normal text-muted">(max 5, one per line: label | https://…)</span>
                <textarea name="report_sources" rows={3} defaultValue={externalSourcesOf(f.report_sources as never).map((x) => (x.url ? `${x.label} | ${x.url}` : x.label)).join("\n")} />
              </label>
              <Btn size="sm">Save report fields</Btn>
            </form>
          </details>
          {f.review_note && <p className="text-[12.5px] text-muted">Note: {f.review_note}</p>}
        </div>

        <div className="space-y-4">
          <div className="rounded-lg bg-canvas p-3">
            <p className="mb-2 text-[12px] font-[560] text-muted">Case</p>
            {linked ? (
              <div className="space-y-1 text-[13px]">
                <Link className="link font-[540]" href={`/ops/cases/${linked.id}`}>{linked.title}</Link>
                <p className="flex flex-wrap items-center gap-2 text-[12px] text-muted"><span className="num">{caseRef(linked.id)}</span><StatusDot tone={statusTone(linked.status)}>{linked.status.replaceAll("_", " ")}</StatusDot>{linked.published_at ? "published" : "internal"}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {duplicateCase && (
                  <form action={linkFindingToCase} className="space-y-1.5">
                    {hidden}
                    <input type="hidden" name="case_id" value={duplicateCase.id} />
                    <p className="text-[12px] text-muted">Open case for the same threat: <span className="text-ink">{duplicateCase.title}</span></p>
                    <Btn size="sm" variant="primary" className="w-full">Add to that case</Btn>
                  </form>
                )}
                <form action={createCase} className="space-y-1.5">
                  <input type="hidden" name="finding_id" value={f.id} />
                  <input name="title" aria-label="Case title" defaultValue={`${f.registrable_domain}: ${(CATEGORY_LABEL[f.human_category ?? f.category ?? ""] ?? "review").toLowerCase()}`} className="!mt-0 text-[12.5px]" />
                  <Btn size="sm" variant={duplicateCase ? "secondary" : "primary"} className="w-full">Create investigation case</Btn>
                </form>
                {(openCases ?? []).length > 0 && !duplicateCase && (
                  <form action={linkFindingToCase} className="flex gap-1.5">
                    {hidden}
                    <select name="case_id" aria-label="Add to open case" className="!mt-0 text-[12.5px]">
                      {(openCases ?? []).map((c) => <option key={c.id} value={c.id}>{c.title.slice(0, 50)}</option>)}
                    </select>
                    <Btn size="sm">Add</Btn>
                  </form>
                )}
              </div>
            )}
          </div>
          <KeyValues rows={[
            ["Authorization", <StatusDot key="a" tone={authorized ? "ok" : "warn"}>{authorized ? "valid" : "none: no enforcement"}</StatusDot>],
            ["Official", (f.brands?.official_domains ?? []).join(", ") || "–"],
            ["Authorized sellers", (f.brands?.authorized_domains ?? []).join(", ") || "none recorded"],
            ["Same group", sameGroup.length ? `${sameGroup.length} more URL(s)` : "only this URL"],
          ]} />
          {!!history?.length && (
            <div>
              <p className="mb-1.5 text-[12px] font-[560] text-muted">Previous decisions</p>
              <ul className="space-y-1.5 text-[12.5px]">
                {history.map((h) => (
                  <li key={h.id}>
                    <span className="font-[540]">{h.decision.replaceAll("_", " ")}</span>
                    {h.to_category ? ` → ${CATEGORY_LABEL[h.to_category] ?? h.to_category}` : ""}
                    <span className="text-subtle"> · {new Date(h.created_at).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}</span>
                    {h.reason && <span className="block text-muted">{h.reason}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <BtnLink size="sm" variant="ghost" href={`/ops/findings/${f.id}`}>Open full page</BtnLink>
        </div>
      </div>
    </Panel>
  );
}

function hostOfSafe(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
