import { IconApproval, IconBrand, IconOverview, IconReport, IconSettings, IconTakedown, IconTeam, IconThreat } from "@/components/app/icons";
import { type NavGroup, Shell } from "@/components/app/Shell";
import { portal } from "@/portal/context";
import { signOut } from "../login/actions";
import { setLanguage, switchOrg } from "./actions";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { db, user, current, memberships, t, locale } = await portal();
  const { count: waiting } = await db.from("portal_cases").select("id", { count: "exact", head: true }).eq("org_id", current.orgId).eq("status", "awaiting_approval");
  const groups: NavGroup[] = [
    {
      items: [
        { href: "/portal", label: t.nav.overview, icon: <IconOverview />, exact: true },
        { href: "/portal/threats", label: t.nav.threats, icon: <IconThreat />, match: ["/portal/cases", "/portal/findings"] },
        { href: "/portal/approvals", label: t.nav.approvals, icon: <IconApproval />, count: waiting ?? 0 },
        { href: "/portal/takedowns", label: t.nav.takedowns, icon: <IconTakedown /> },
      ],
    },
    {
      items: [
        { href: "/portal/assets", label: t.nav.assets, icon: <IconBrand /> },
        { href: "/portal/report", label: t.nav.reports, icon: <IconReport /> },
        { href: "/portal/team", label: t.nav.team, icon: <IconTeam /> },
        { href: "/portal/settings", label: t.nav.settings, icon: <IconSettings />, match: ["/portal/machtiging", "/account"] },
      ],
    },
  ];
  const top =
    memberships.length > 1 ? (
      <form action={switchOrg} className="flex gap-1.5">
        <label className="sr-only" htmlFor="org-switch">{t.nav.organization}</label>
        <select id="org-switch" name="org" defaultValue={current.orgId} className="!mt-0 !py-1.5 text-[13px]">
          {memberships.map((m) => <option key={m.orgId} value={m.orgId}>{m.orgName}</option>)}
        </select>
        <button type="submit" className="rounded-lg px-2 text-[12px] text-muted ring-1 ring-line hover:text-ink">OK</button>
      </form>
    ) : (
      <div className="rounded-lg bg-white px-2.5 py-2 ring-1 ring-line">
        <p className="truncate text-[13px] font-[560]">{current.orgName}</p>
        <p className="text-[11.5px] text-muted">{t.role[current.role]}</p>
      </div>
    );
  const footer = (
    <div className="space-y-1 text-[12.5px] text-muted">
      <p className="truncate px-2.5" title={user.email ?? ""}>{user.email}</p>
      <div className="flex items-center gap-1">
        <form action={setLanguage}>
          <input type="hidden" name="lang" value={locale === "nl" ? "en" : "nl"} />
          <button type="submit" className="rounded-md px-2.5 py-1 hover:bg-white hover:text-ink">{t.nav.language}</button>
        </form>
        <form action={signOut}>
          <button type="submit" className="rounded-md px-2.5 py-1 hover:bg-white hover:text-ink">{t.nav.signOut}</button>
        </form>
      </div>
    </div>
  );
  return (
    <Shell groups={groups} home="/portal" top={top} footer={footer}>
      {children}
    </Shell>
  );
}
