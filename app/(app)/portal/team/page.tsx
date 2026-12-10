import Link from "next/link";
import { Btn, Callout, KeyValues, PageHeader, Panel } from "@/components/app/ui";
import { caseRef } from "@/lib/threats";
import { portal } from "@/portal/context";
import { sendMessage } from "../actions";

export const metadata = { title: "Jouw beschermingsteam" };

export default async function Team({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const sp = await searchParams;
  const { db, current, t, dayTime } = await portal();
  const [{ data: org }, { data: messages }] = await Promise.all([
    db.from("portal_organizations").select("*").eq("id", current.orgId).maybeSingle(),
    db.from("case_messages").select("id, case_id, author_kind, kind, body, created_at").eq("org_id", current.orgId).order("created_at", { ascending: false }).limit(60),
  ]);
  const initials = (org?.contact_name ?? "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <>
      <PageHeader title={t.team.title} description={t.team.description} />
      <div className="space-y-6">
        {sp.sent && <Callout tone="ok">{t.team.sent}</Callout>}
        {sp.error && <Callout tone="error">{t.settings.errors.generic}</Callout>}
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
          <div className="space-y-6">
            <Panel title={t.team.contact}>
              {org?.contact_name ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 items-center justify-center rounded-full bg-ink text-[14px] font-[600] text-white">{initials}</span>
                    <div>
                      <p className="text-[14px] font-[600]">{org.contact_name}</p>
                      {org.contact_title && <p className="text-[12.5px] text-muted">{org.contact_title}</p>}
                    </div>
                  </div>
                  <KeyValues rows={[
                    [t.team.email, org.contact_email ? <a key="e" className="link" href={`mailto:${org.contact_email}`}>{org.contact_email}</a> : undefined],
                    [t.team.phone, org.contact_phone ? <a key="p" className="link" href={`tel:${org.contact_phone.replace(/\s/g, "")}`}>{org.contact_phone}</a> : undefined],
                  ]} />
                </div>
              ) : (
                <p className="text-[13px] text-muted">{t.team.noContact}</p>
              )}
            </Panel>
            <Panel title={t.team.request}>
              <form action={sendMessage} className="space-y-3">
                <input type="hidden" name="back" value="/portal/team" />
                <fieldset className="flex flex-wrap gap-4 text-[13px]">
                  {(["message", "investigation_request"] as const).map((k, i) => (
                    <label key={k} className="flex items-center gap-2 font-normal">
                      <input type="radio" name="kind" value={k} defaultChecked={i === 0} />
                      {t.team.requestKind[k]}
                    </label>
                  ))}
                </fieldset>
                <label className="sr-only" htmlFor="req">{t.team.request}</label>
                <textarea id="req" name="body" rows={5} required maxLength={4000} placeholder={t.team.requestPlaceholder} />
                <Btn variant="primary">{t.common.send}</Btn>
              </form>
            </Panel>
          </div>
          <Panel title={t.team.conversation} flush>
            {messages?.length ? (
              <ul className="divide-y divide-line">
                {messages.map((m) => (
                  <li key={m.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-[12.5px] font-[560]">
                        {m.author_kind === "customer" ? current.orgName : org?.contact_name ?? t.common.unfakeTeam}
                        {m.kind !== "message" && m.kind !== "update" ? <span className="ml-2 font-normal text-muted">{t.team.requestKind[m.kind] ?? (m.kind === "asset_change" ? t.assets.propose : m.kind === "info_request" ? t.approvals.moreInfo : "")}</span> : null}
                      </p>
                      <time className="num text-[12px] text-subtle">{dayTime(m.created_at)}</time>
                    </div>
                    <p className="mt-1 text-[13px] whitespace-pre-line">{m.body}</p>
                    {m.case_id && <Link className="mt-1 inline-block text-[12px] text-muted hover:text-ink" href={`/portal/threats/${m.case_id}`}>{t.team.caseLink} {caseRef(m.case_id)}</Link>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-6 text-[13px] text-muted">{t.team.conversationEmpty}</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
