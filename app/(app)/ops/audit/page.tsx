import Link from "next/link";
import { EmptyState, PageHeader, Panel, Segmented, StatusDot, Tag } from "@/components/app/ui";
import { requireStaff } from "@/lib/auth";
import { caseRef } from "@/lib/threats";

export const metadata = { title: "Audit log" };

const UUID = /^[0-9a-f-]{36}$/;
const when = (s: string) => new Date(s).toLocaleString("nl-NL", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });
const TONE: Record<string, "ok" | "alert" | "warn" | "neutral"> = { approved: "ok", rejected: "alert", info_requested: "warn", legitimate_seller: "neutral" };

/**
 * Append-only records: customer decisions on cases (approvals) and analyst decisions on findings.
 * Neither table can be updated or deleted (database trigger), so this is the record of who decided what.
 */
export default async function Audit({ searchParams }: { searchParams: Promise<{ log?: string; org?: string }> }) {
  const sp = await searchParams;
  const log = sp.log === "findings" ? "findings" : "approvals";
  const { db } = await requireStaff();
  const org = sp.org && UUID.test(sp.org) ? sp.org : null;
  const { data: orgs } = await db.from("organizations").select("id, name").order("name");
  const orgName = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  let approvals: { id: number; created_at: string; org_id: string; case_id: string; user_email: string | null; user_role: string; decision: string; action: string; target_url: string; evidence_version: string; comment: string | null; recorded_by_staff: boolean }[] = [];
  let findings: { id: number; created_at: string; org_id: string; finding_id: string; actor: string | null; decision: string; from_status: string | null; to_status: string | null; from_category: string | null; to_category: string | null; reason: string | null }[] = [];
  if (log === "approvals") {
    let q = db.from("case_decisions").select("*").order("created_at", { ascending: false }).limit(300);
    if (org) q = q.eq("org_id", org);
    approvals = (await q).data ?? [];
  } else {
    let q = db.from("finding_decisions").select("*").order("created_at", { ascending: false }).limit(300);
    if (org) q = q.eq("org_id", org);
    findings = (await q).data ?? [];
  }
  const { data: staff } = await db.from("staff").select("user_id, display_name");
  const staffName = new Map((staff ?? []).map((s) => [s.user_id, s.display_name ?? "staff"]));
  const href = (l: string) => `/ops/audit?log=${l}${org ? `&org=${org}` : ""}`;

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Append-only. Approvals record the customer's decision on a specific evidence version; an approval is a business decision, not a legal authorization (that is the signed mandate)."
        actions={<Segmented label="Log" active={log} items={[{ key: "approvals", label: "Customer decisions", href: href("approvals") }, { key: "findings", label: "Finding decisions", href: href("findings") }]} />}
      />
      <form className="mb-4 flex items-end gap-3 text-[12.5px]">
        <input type="hidden" name="log" value={log} />
        <label className="w-60"><span className="text-[11.5px] text-muted">Organization</span><select name="org" defaultValue={org ?? ""}><option value="">All</option>{(orgs ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        <button type="submit" className="rounded-lg border border-line-strong px-3 py-1.5 font-[540]">Apply</button>
      </form>
      <Panel flush>
        {log === "approvals" ? (
          approvals.length ? (
            <div className="overflow-x-auto">
              <table className="tbl-flush tbl-dense">
                <thead><tr><th>When</th><th>Organization</th><th>Case</th><th>User</th><th>Role</th><th>Decision</th><th>Action</th><th>Evidence version</th><th>Comment</th></tr></thead>
                <tbody>
                  {approvals.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap">{when(a.created_at)}</td>
                      <td>{orgName.get(a.org_id)}</td>
                      <td><Link className="num hover:underline" href={`/ops/cases/${a.case_id}`}>{caseRef(a.case_id)}</Link></td>
                      <td>{a.user_email}{a.recorded_by_staff && <Tag className="ml-1">recorded by Unfake</Tag>}</td>
                      <td className="text-muted">{a.user_role}</td>
                      <td><StatusDot tone={TONE[a.decision] ?? "neutral"}>{a.decision.replaceAll("_", " ")}</StatusDot></td>
                      <td className="text-muted">{a.action}</td>
                      <td className="mono text-[11.5px]" title={a.evidence_version}>{a.evidence_version.slice(0, 12)}</td>
                      <td className="max-w-80 text-muted">{a.comment}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No customer decisions yet" />
          )
        ) : findings.length ? (
          <div className="overflow-x-auto">
            <table className="tbl-flush tbl-dense">
              <thead><tr><th>When</th><th>Organization</th><th>Finding</th><th>By</th><th>Decision</th><th>Status</th><th>Category</th><th>Reason</th></tr></thead>
              <tbody>
                {findings.map((f) => (
                  <tr key={f.id}>
                    <td className="whitespace-nowrap">{when(f.created_at)}</td>
                    <td>{orgName.get(f.org_id)}</td>
                    <td><Link className="hover:underline" href={`/ops/findings/${f.finding_id}`}>open</Link></td>
                    <td className="text-muted">{f.actor ? staffName.get(f.actor) ?? "staff" : "system"}</td>
                    <td>{f.decision.replaceAll("_", " ")}</td>
                    <td className="text-muted">{f.from_status !== f.to_status ? `${f.from_status ?? "–"} → ${f.to_status ?? "–"}` : f.to_status}</td>
                    <td className="text-muted">{f.from_category !== f.to_category ? `${f.from_category ?? "–"} → ${f.to_category ?? "–"}` : ""}</td>
                    <td className="max-w-80 text-muted">{f.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No finding decisions yet" />
        )}
      </Panel>
    </>
  );
}
