import Link from "next/link";
import { IconApproval } from "@/components/app/icons";
import { Btn, BtnLink, Callout, DefangedUrl, EmptyState, KeyValues, Level, PageHeader, Panel, Tag } from "@/components/app/ui";
import { canDecide } from "@/lib/auth";
import { type CustomerCategory, caseRef } from "@/lib/threats";
import { authorizationValid } from "@/ops/caseFlow";
import { ApprovalForm } from "@/portal/ApprovalForm";
import { portal } from "@/portal/context";
import { isRisk, riskLevel } from "@/portal/view";
import { decideCase } from "../actions";

export const metadata = { title: "Goedkeuringen" };

export default async function Approvals({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
  const sp = await searchParams;
  const { db, current, t, day, dayTime } = await portal();
  const [{ data: pending }, { data: history }, { data: auths }] = await Promise.all([
    db.from("portal_cases").select("*").eq("org_id", current.orgId).eq("status", "awaiting_approval").order("published_at", { ascending: true }).limit(100),
    db.from("case_decisions").select("id, case_id, decision, user_email, user_role, comment, created_at, target_url, recorded_by_staff").eq("org_id", current.orgId).order("created_at", { ascending: false }).limit(25),
    db.from("authorizations").select("brand_id, valid_from, valid_until, revoked_at").eq("org_id", current.orgId),
  ]);
  const versions = new Map<string, string>();
  await Promise.all((pending ?? []).map(async (c) => {
    if (!c.id) return;
    const { data } = await db.rpc("case_evidence_version", { p_case: c.id });
    if (data) versions.set(c.id, data);
  }));
  const may = canDecide(current.role);
  const authorized = (brandId: string | null) => (auths ?? []).some((a) => a.brand_id === brandId && authorizationValid(a));
  const err = sp.error ? t.approvals.errors[sp.error] ?? t.approvals.errors.generic : undefined;
  const bulk = may && (pending ?? []).length > 1;

  return (
    <>
      <PageHeader title={t.approvals.title} description={t.approvals.description} />
      <div className="space-y-6">
        {err && <Callout tone="error">{err}</Callout>}
        {sp.done && <Callout tone="ok">{t.approvals.done[sp.done] ?? ""}</Callout>}
        {!may && (pending ?? []).length > 0 && <Callout>{t.approvals.viewerNote}</Callout>}

        {bulk && (
          <form id="bulk" action={decideCase} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-3">
            <input type="hidden" name="decision" value="approved" />
            <input type="hidden" name="back" value="/portal/approvals" />
            <label className="flex items-start gap-2.5 font-normal">
              <input type="checkbox" name="confirm" required className="mt-0.5" />
              <span className="text-[13px]">{t.approvals.bulkNote}</span>
            </label>
            <Btn variant="primary">{t.approvals.bulk}</Btn>
          </form>
        )}

        {(pending ?? []).length ? (
          (pending ?? []).map((c) => {
            const id = c.id ?? "";
            const version = versions.get(id);
            return (
              <Panel
                key={id}
                id={id}
                title={<Link href={`/portal/threats/${id}`} className="hover:underline">{c.title}</Link>}
                description={<span className="flex flex-wrap items-center gap-2"><span className="num">{caseRef(id)}</span>{c.category && <Tag>{t.category[c.category as CustomerCategory]}</Tag>}<span>{c.brand_name}</span></span>}
                actions={bulk && version ? (
                  <label className="flex items-center gap-2 font-normal text-muted">
                    <input type="checkbox" name="pick" value={`${id}:${version}`} form="bulk" aria-label={`${t.approvals.select}: ${c.title}`} />
                    {t.approvals.select}
                  </label>
                ) : undefined}
              >
                <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
                  <KeyValues rows={[
                    [t.approvals.target, <DefangedUrl key="t" url={c.target_url ?? ""} />],
                    [t.approvals.action, c.proposed_action || t.approvals.defaultAction(t.approvals.channel[c.channel ?? "other"] ?? t.approvals.channel.other ?? "")],
                    [t.approvals.reason, c.summary],
                    [t.detail.risk, isRisk(c.risk_level) ? <Level key="r" level={riskLevel(c.risk_level)} label={t.risk[c.risk_level]} /> : undefined],
                    [t.approvals.evidence, <Link key="e" className="link" href={`/portal/threats/${id}`}>{t.threats.evidenceCount(c.evidence_count ?? 0)}</Link>],
                    [t.approvals.scope, t.approvals.scopeText],
                  ]} />
                  <div className="space-y-3">
                    {!authorized(c.brand_id) && <Callout tone="attention">{t.approvals.noAuth}</Callout>}
                    {version ? <ApprovalForm action={decideCase} id={id} version={version} brand={c.brand_name ?? ""} back="/portal/approvals" t={t} canDecide={may} /> : null}
                  </div>
                </div>
              </Panel>
            );
          })
        ) : (
          <Panel>
            <EmptyState icon={<IconApproval />} title={t.approvals.empty} action={<BtnLink href="/portal/threats">{t.nav.threats}</BtnLink>}>{t.approvals.emptyBody}</EmptyState>
          </Panel>
        )}

        <Panel title={t.approvals.history} flush>
          {history?.length ? (
            <table className="tbl-flush">
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="font-[540]">{t.approvals.decision[h.decision] ?? h.decision}</td>
                    <td><Link className="link" href={`/portal/threats/${h.case_id}`}>{caseRef(h.case_id)}</Link> <DefangedUrl className="ml-1 hidden md:inline" url={h.target_url} /></td>
                    <td className="hidden text-muted sm:table-cell">{h.recorded_by_staff ? t.common.unfakeTeam : `${h.user_email ?? ""} (${t.role[h.user_role] ?? h.user_role})`}{h.comment ? <div className="text-[12px] text-ink/80">“{h.comment}”</div> : null}</td>
                    <td className="num whitespace-nowrap text-right text-muted" title={day(h.created_at)}>{dayTime(h.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-4 py-5 text-[13px] text-muted">{t.approvals.historyEmpty}</p>
          )}
        </Panel>
        <p className="text-[12px] text-subtle">{t.approvals.authNote}</p>
      </div>
    </>
  );
}
