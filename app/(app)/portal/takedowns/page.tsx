import Link from "next/link";
import { IconTakedown } from "@/components/app/icons";
import { DefangedUrl, EmptyState, hostOf, PageHeader, Panel, Segmented, StatusDot } from "@/components/app/ui";
import { caseRef, platformOf, type RemovalBasis, SUCCESS_BASES } from "@/lib/threats";
import { portal } from "@/portal/context";
import { statusTone } from "@/portal/view";

export const metadata = { title: "Takedowns" };

const ENFORCED = ["approved", "submitted", "acknowledged", "removed", "not_removed", "closed", "withdrawn"];

export default async function Takedowns({ searchParams }: { searchParams: Promise<{ removal?: string }> }) {
  const sp = await searchParams;
  const { db, current, t, day } = await portal();
  let q = db
    .from("portal_cases")
    .select("id, title, target_url, channel, status, removal_basis, submitted_at, approved_at, updated_at, specialist")
    .eq("org_id", current.orgId)
    .in("status", ENFORCED)
    .not("approved_at", "is", null)
    .order("updated_at", { ascending: false })
    .limit(200);
  if (sp.removal) q = q.eq("status", "removed");
  const { data: rows } = await q;
  const ids = (rows ?? []).map((r) => r.id ?? "");
  const { data: events } = ids.length
    ? await db.from("portal_case_events").select("case_id, kind, to_status, created_at").in("case_id", ids).order("created_at", { ascending: false }).limit(1000)
    : { data: [] };
  const latest = new Map<string, { kind: string; to_status: string | null; created_at: string }>();
  for (const e of events ?? []) if (e.case_id && !latest.has(e.case_id)) latest.set(e.case_id, { kind: e.kind ?? "", to_status: e.to_status, created_at: e.created_at ?? "" });

  return (
    <>
      <PageHeader
        title={t.takedowns.title}
        description={t.takedowns.description}
        actions={<Segmented label={t.takedowns.title} active={sp.removal ? "removed" : "all"} items={[{ key: "all", label: t.common.all, href: "/portal/takedowns" }, { key: "removed", label: t.stage.removed, href: "/portal/takedowns?removal=1" }]} />}
      />
      <Panel flush>
        {rows?.length ? (
          <table className="tbl-hover tbl-flush">
            <thead>
              <tr>
                <th>{t.takedowns.cols.target}</th>
                <th className="hidden md:table-cell">{t.takedowns.cols.channel}</th>
                <th className="hidden lg:table-cell">{t.takedowns.cols.submitted}</th>
                <th>{t.takedowns.cols.status}</th>
                <th className="hidden lg:table-cell">{t.takedowns.cols.update}</th>
                <th className="hidden md:table-cell">{t.takedowns.cols.removal}</th>
                <th className="hidden xl:table-cell">{t.takedowns.cols.specialist}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const id = c.id ?? "";
                const p = platformOf(c.target_url ?? "");
                const l = latest.get(id);
                return (
                  <tr key={id}>
                    <td className="max-w-[24rem]">
                      <Link href={`/portal/threats/${id}`} className="block font-[540] hover:underline">{c.title}</Link>
                      <span className="text-[12px] text-muted">{p.kind === "website" ? <DefangedUrl url={hostOf(c.target_url ?? "")} /> : p.name} · <span className="num">{caseRef(id)}</span></span>
                    </td>
                    <td className="hidden text-muted md:table-cell">{t.approvals.channel[c.channel ?? "other"] ?? c.channel}</td>
                    <td className="num hidden whitespace-nowrap lg:table-cell">{c.submitted_at ? day(c.submitted_at) : <span className="text-muted">{t.takedowns.notYet}</span>}</td>
                    <td><StatusDot tone={statusTone(c.status)}>{t.status[c.status ?? ""] ?? c.status}</StatusDot></td>
                    <td className="hidden text-muted lg:table-cell">{l ? <>{l.kind === "status_change" ? t.status[l.to_status ?? ""] : t.detail.event[l.kind] ?? l.kind} · <span className="num">{day(l.created_at)}</span></> : "–"}</td>
                    <td className="hidden md:table-cell">
                      {c.removal_basis ? (
                        <StatusDot tone={SUCCESS_BASES.includes(c.removal_basis) ? "ok" : "neutral"}>{t.removal[c.removal_basis as RemovalBasis]}</StatusDot>
                      ) : (
                        <span className="text-muted">{t.takedowns.removalPending}</span>
                      )}
                    </td>
                    <td className="hidden text-muted xl:table-cell">{c.specialist ?? t.common.unfakeTeam}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <EmptyState icon={<IconTakedown />} title={t.takedowns.empty}>{t.takedowns.emptyBody}</EmptyState>
        )}
      </Panel>
      <p className="mt-4 text-[12px] text-subtle">{t.takedowns.flow}</p>
    </>
  );
}
