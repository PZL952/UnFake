import Link from "next/link";
import { IconTakedown } from "@/components/app/icons";
import { Btn, DefangedUrl, EmptyState, hostOf, Metric, MetricStrip, PageHeader, Panel, Segmented, StatusDot, Tag } from "@/components/app/ui";
import { requireStaff } from "@/lib/auth";
import { caseRef } from "@/lib/threats";
import { updateTakedown } from "../actions";

export const metadata = { title: "Takedowns" };

const OUTCOMES = ["pending", "acknowledged", "more_info", "removed", "rejected", "no_response"] as const;
const OUTCOME_TONE: Record<string, "warn" | "ok" | "alert" | "neutral"> = { pending: "warn", acknowledged: "warn", more_info: "alert", removed: "ok", rejected: "alert", no_response: "neutral" };
const fmt = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "Europe/Amsterdam" }) : "–");

/** Manual enforcement: what to send today, what to chase, and every request with its response history. */
export default async function Takedowns({ searchParams }: { searchParams: Promise<{ outcome?: string; show?: string }> }) {
  const sp = await searchParams;
  const { db } = await requireStaff();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: approved }, { data: requests }] = await Promise.all([
    db.from("cases").select("id, title, target_url, approved_at, organizations(name), complaints(id, status)").eq("status", "approved").order("approved_at", { ascending: true }).limit(200),
    db.from("complaints").select("id, case_id, channel, recipient, status, submitted_at, external_reference, follow_up_at, outcome, last_response_at, complaint_type, submission_method, created_at, cases(title, target_url, status), organizations(name)").order("created_at", { ascending: false }).limit(500),
  ]);
  const toDraft = (approved ?? []).filter((c) => !(c.complaints ?? []).length);
  const toSend = (approved ?? []).filter((c) => (c.complaints ?? []).some((x) => x.status === "draft"));
  const submitted = (requests ?? []).filter((r) => r.status === "submitted");
  const overdue = submitted.filter((r) => ["pending", "acknowledged", "more_info"].includes(r.outcome) && r.follow_up_at && r.follow_up_at <= today);
  const noFollowUp = submitted.filter((r) => ["pending", "acknowledged", "more_info"].includes(r.outcome) && !r.follow_up_at);
  const list = (sp.show === "all" ? requests ?? [] : submitted).filter((r) => !sp.outcome || r.outcome === sp.outcome);

  return (
    <>
      <PageHeader title="Takedowns" description="Requests are prepared from templates and submitted by hand under the customer's authorization and approval. Nothing is sent automatically." />
      <div className="space-y-6">
        <MetricStrip cols={4}>
          <Metric label="Approved, no draft yet" value={toDraft.length} attention={toDraft.length > 0} />
          <Metric label="Drafts to submit" value={toSend.length} attention={toSend.length > 0} />
          <Metric label="Follow-ups due" value={overdue.length} attention={overdue.length > 0} sub={`${noFollowUp.length} open without a follow-up date`} />
          <Metric label="Awaiting response" value={submitted.filter((r) => ["pending", "acknowledged"].includes(r.outcome)).length} />
        </MetricStrip>

        <Panel title="Today" description="Oldest first. Draft, send by hand, record the submission, set a follow-up date." flush>
          {toDraft.length + toSend.length + overdue.length ? (
            <ul className="divide-y divide-line">
              {[...toDraft.map((c) => ({ key: `d${c.id}`, what: "Draft a request", c })), ...toSend.map((c) => ({ key: `s${c.id}`, what: "Submit the draft and record it", c }))].map(({ key, what, c }) => (
                <li key={key} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
                  <StatusDot tone="alert">{what}</StatusDot>
                  <Link className="font-[540] hover:underline" href={`/ops/cases/${c.id}`}>{c.title}</Link>
                  <span className="text-muted">{c.organizations?.name} · approved {fmt(c.approved_at)}</span>
                </li>
              ))}
              {overdue.map((r) => (
                <li key={`f${r.id}`} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[13px]">
                  <StatusDot tone="warn">Follow up</StatusDot>
                  <Link className="font-[540] hover:underline" href={`/ops/cases/${r.case_id}`}>{r.cases?.title}</Link>
                  <span className="text-muted">{r.recipient} · due {r.follow_up_at} · {r.outcome.replace("_", " ")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-5 text-[13px] text-muted">Nothing to send or chase today.</p>
          )}
        </Panel>

        <Panel
          title="Requests"
          flush
          actions={
            <Segmented
              label="Show"
              active={sp.show === "all" ? "all" : "submitted"}
              items={[{ key: "submitted", label: "Submitted", href: "/ops/takedowns" }, { key: "all", label: "Incl. drafts", href: "/ops/takedowns?show=all" }]}
            />
          }
        >
          {list.length ? (
            <table className="tbl-flush tbl-dense">
              <thead><tr><th>Target</th><th className="hidden md:table-cell">Recipient</th><th className="hidden lg:table-cell">Submitted</th><th>Outcome</th><th className="w-[1%]">Track</th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td className="max-w-[22rem]">
                      <Link className="font-[540] hover:underline" href={`/ops/cases/${r.case_id}`}>{r.cases?.title}</Link>
                      <div className="flex flex-wrap gap-x-2 text-[12px] text-muted"><span className="num">{caseRef(r.case_id)}</span><span>{r.organizations?.name}</span><DefangedUrl url={hostOf(r.cases?.target_url ?? "")} /></div>
                    </td>
                    <td className="hidden max-w-[14rem] md:table-cell"><Tag>{r.channel}</Tag><div className="mono mt-0.5 text-muted">{r.recipient}</div></td>
                    <td className="num hidden text-[12px] lg:table-cell">{r.submitted_at ? fmt(r.submitted_at) : <span className="text-muted">draft</span>}{r.external_reference && <div className="text-muted">ref {r.external_reference}</div>}</td>
                    <td><StatusDot tone={OUTCOME_TONE[r.outcome] ?? "neutral"}>{r.outcome.replace("_", " ")}</StatusDot>{r.last_response_at && <div className="text-[11.5px] text-muted">reply {fmt(r.last_response_at)}</div>}</td>
                    <td>
                      {r.status === "submitted" ? (
                        <form action={updateTakedown} className="flex flex-wrap items-center gap-1.5">
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="back" value={`/ops/takedowns${sp.show ? `?show=${sp.show}` : ""}`} />
                          <select name="outcome" defaultValue={r.outcome} aria-label="Outcome" className="!mt-0 !w-32 !py-1 text-[12px]">{OUTCOMES.map((o) => <option key={o} value={o}>{o.replace("_", " ")}</option>)}</select>
                          <input type="date" name="follow_up_at" defaultValue={r.follow_up_at ?? ""} aria-label="Follow-up date" className={`!mt-0 !w-36 !py-1 text-[12px] ${r.follow_up_at && r.follow_up_at <= today ? "!border-alert" : ""}`} />
                          <input name="response" placeholder="response (internal)" aria-label="Response" className="!mt-0 !w-40 !py-1 text-[12px]" />
                          <Btn size="sm">Save</Btn>
                        </form>
                      ) : (
                        <Link className="text-[12.5px] hover:underline" href={`/ops/cases/${r.case_id}`}>Open draft</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState icon={<IconTakedown />} title="No takedown requests yet">Requests appear here once drafted on a case.</EmptyState>
          )}
        </Panel>
        <p className="text-[12px] text-muted">Outcome &quot;removed&quot; records what the recipient said. The case only becomes removed when you move it there with a basis (recipient confirmed or independently verified).</p>
      </div>
    </>
  );
}
