import { Btn, BtnLink, Callout, KeyValues, PageHeader, Panel, StatusDot } from "@/components/app/ui";
import { authorizationValid } from "@/ops/caseFlow";
import { portal } from "@/portal/context";
import { changeMemberRole, inviteColleague, saveNotify } from "../actions";

export const metadata = { title: "Instellingen" };

const ROLES = ["admin", "approver", "viewer"] as const;

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; invited?: string; error?: string }> }) {
  const sp = await searchParams;
  const { db, user, current, t, day } = await portal();
  const [{ data: members }, { data: org }, { data: brands }, { data: auths }] = await Promise.all([
    db.from("portal_members").select("user_id, role, email, notify, created_at").eq("org_id", current.orgId).order("created_at"),
    db.from("portal_organizations").select("name, website, plan").eq("id", current.orgId).maybeSingle(),
    db.from("portal_brands").select("id, name").eq("org_id", current.orgId).order("name"),
    db.from("authorizations").select("brand_id, valid_from, valid_until, revoked_at, signatory_name").eq("org_id", current.orgId),
  ]);
  const me = (members ?? []).find((m) => m.user_id === user.id);
  const notify = (me?.notify ?? {}) as Record<string, boolean>;
  const isAdmin = current.role === "admin";
  return (
    <>
      <PageHeader title={t.settings.title} />
      <div className="space-y-6">
        {sp.error && <Callout tone="error">{t.settings.errors[sp.error] ?? t.settings.errors.generic}</Callout>}
        {(sp.saved || sp.invited) && <Callout tone="ok">{sp.invited ? t.settings.invited : t.settings.saved}</Callout>}
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t.settings.profile}>
            <KeyValues rows={[
              [t.settings.email, user.email],
              [t.settings.role, <span key="r">{t.role[current.role]}<span className="block text-[12px] text-muted">{t.roleHelp[current.role]}</span></span>],
              ["", <BtnLink key="p" size="sm" href="/account/password">{t.settings.password}</BtnLink>],
            ]} />
          </Panel>
          <Panel title={t.settings.org}>
            <KeyValues rows={[[t.settings.org, org?.name], [t.settings.website, org?.website], [t.settings.plan, org?.plan ? org.plan[0]?.toUpperCase() + org.plan.slice(1) : undefined]]} />
          </Panel>
        </div>

        <Panel title={t.settings.notifications}>
          <form action={saveNotify} className="space-y-3">
            {(["threats", "approvals", "takedowns"] as const).map((k) => (
              <label key={k} className="flex items-start gap-3 font-normal">
                <input type="checkbox" name={k} defaultChecked={notify[k] !== false} className="mt-0.5" />
                <span>
                  <span className="block text-[13px] font-[540]">{t.settings.notify[k]?.[0]}</span>
                  <span className="block text-[12.5px] text-muted">{t.settings.notify[k]?.[1]}</span>
                </span>
              </label>
            ))}
            <Btn>{t.common.save}</Btn>
          </form>
        </Panel>

        <Panel id="team" title={t.settings.team} description={t.settings.teamNote} flush>
          <table className="tbl-flush">
            <tbody>
              {(members ?? []).map((m) => (
                <tr key={m.user_id}>
                  <td>{m.email}{m.user_id === user.id && <span className="ml-1.5 text-muted">({t.common.you})</span>}</td>
                  <td className="w-[1%] whitespace-nowrap">
                    {isAdmin && m.user_id !== user.id ? (
                      <form action={changeMemberRole} className="flex items-center gap-1.5">
                        <input type="hidden" name="user_id" value={m.user_id ?? ""} />
                        <label className="sr-only" htmlFor={`role-${m.user_id}`}>{t.settings.inviteRole}</label>
                        <select id={`role-${m.user_id}`} name="role" defaultValue={m.role ?? "viewer"} className="!mt-0 !w-36 !py-1 text-[13px]">
                          {ROLES.map((r) => <option key={r} value={r}>{t.role[r]}</option>)}
                          <option value="remove">{t.settings.remove}</option>
                        </select>
                        <Btn size="sm">{t.settings.change}</Btn>
                      </form>
                    ) : (
                      <span className="text-muted">{t.role[m.role ?? ""]}</span>
                    )}
                  </td>
                  <td className="num hidden w-[1%] whitespace-nowrap text-muted sm:table-cell">{day(m.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {isAdmin && (
            <form action={inviteColleague} className="flex flex-wrap items-end gap-2 border-t border-line px-4 py-3">
              <label className="min-w-[14rem] flex-1">{t.settings.inviteEmail}<input type="email" name="email" required autoComplete="off" /></label>
              <label className="w-40">{t.settings.inviteRole}<select name="role" defaultValue="viewer">{ROLES.map((r) => <option key={r} value={r}>{t.role[r]}</option>)}</select></label>
              <Btn variant="primary">{t.settings.invite}</Btn>
            </form>
          )}
        </Panel>

        <Panel title={t.settings.authorization} description={t.settings.authorizationBody} actions={<BtnLink size="sm" href="/portal/machtiging">{t.settings.openAuthorization}</BtnLink>}>
          <ul className="space-y-2">
            {(brands ?? []).map((b) => {
              const a = (auths ?? []).find((x) => x.brand_id === b.id && authorizationValid(x));
              return (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span className="font-[540]">{b.name}</span>
                  {a ? <StatusDot tone="ok">{t.overview.authOk} · {a.signatory_name} · {day(a.valid_from)}</StatusDot> : <StatusDot tone="warn">{t.overview.authMissing(b.name ?? "")}</StatusDot>}
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title={t.settings.integrations}>
          <p className="text-[13px] text-muted">{t.settings.integrationsBody}</p>
        </Panel>
      </div>
    </>
  );
}
