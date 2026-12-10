import Link from "next/link";
import { IconThreat } from "@/components/app/icons";
import { Btn, BtnLink, DefangedUrl, EmptyState, hostOf, Level, PageHeader, Pagination, Panel, StatusDot, Tag } from "@/components/app/ui";
import { CUSTOMER_CATEGORIES, type CustomerCategory, caseRef, platformOf } from "@/lib/threats";
import { portal } from "@/portal/context";
import { isRisk, riskLevel, STATUS_GROUPS, statusTone } from "@/portal/view";

export const metadata = { title: "Dreigingen" };

const PAGE = 25;
const SORTS = { updated: "updated_at", found: "published_at", risk: "risk_level" } as const;

type SP = { q?: string; category?: string; status?: string; risk?: string; since?: string; sort?: string; page?: string };

export default async function Threats({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { db, current, t, day } = await portal();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const sort = (Object.keys(SORTS) as (keyof typeof SORTS)[]).includes(sp.sort as keyof typeof SORTS) ? (sp.sort as keyof typeof SORTS) : "updated";
  let q = db
    .from("portal_cases")
    .select("id, title, target_url, category, risk_level, status, published_at, first_seen, evidence_count, specialist, updated_at", { count: "exact" })
    .eq("org_id", current.orgId)
    .order(SORTS[sort], { ascending: false, nullsFirst: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  // Free text: only letters, digits and a few URL characters reach the PostgREST filter.
  const search = (sp.q ?? "").replace(/[^\p{L}\p{N} .\-/]/gu, "").trim().slice(0, 80);
  if (search) q = q.or(`title.ilike.%${search}%,target_url.ilike.%${search}%`);
  if ((CUSTOMER_CATEGORIES as readonly string[]).includes(sp.category ?? "")) q = q.eq("category", sp.category as string);
  if (sp.status && STATUS_GROUPS[sp.status]) q = q.in("status", STATUS_GROUPS[sp.status] as string[]);
  if (isRisk(sp.risk)) q = q.eq("risk_level", sp.risk);
  const sinceDays = Number(sp.since);
  if ([7, 30, 90].includes(sinceDays)) q = q.gte("published_at", new Date(Date.now() - sinceDays * 86_400_000).toISOString());
  const [{ data: rows, count }, { data: observations }] = await Promise.all([
    q,
    db.from("portal_findings").select("id, url, registrable_domain, category, title, last_seen, ad").eq("org_id", current.orgId).is("case_id", null).order("last_seen", { ascending: false }).limit(50),
  ]);
  const filtered = Boolean(search || sp.category || sp.status || sp.risk || sp.since);
  const href = (extra: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/portal/threats${p.size ? `?${p}` : ""}`;
  };
  const sortLink = (key: keyof typeof SORTS, label: string) => (
    <Link href={href({ sort: key, page: undefined })} className={sort === key ? "text-ink" : "hover:text-ink"} aria-current={sort === key ? "true" : undefined}>
      {label}{sort === key ? " ↓" : ""}
    </Link>
  );

  return (
    <>
      <PageHeader title={t.threats.title} description={t.threats.description} />
      <Panel flush>
        <form className="flex flex-wrap items-end gap-2 border-b border-line px-4 py-3">
          <label className="min-w-[14rem] flex-1">
            <span className="sr-only">{t.common.search}</span>
            <input name="q" defaultValue={search} placeholder={t.threats.searchPlaceholder} className="!mt-0" />
          </label>
          <label className="w-48">
            <span className="sr-only">{t.threats.cols.category}</span>
            <select name="category" defaultValue={sp.category ?? ""} className="!mt-0">
              <option value="">{t.threats.cols.category}: {t.common.all.toLowerCase()}</option>
              {CUSTOMER_CATEGORIES.map((c) => <option key={c} value={c}>{t.category[c]}</option>)}
            </select>
          </label>
          <label className="w-44">
            <span className="sr-only">{t.threats.cols.status}</span>
            <select name="status" defaultValue={sp.status ?? ""} className="!mt-0">
              <option value="">{t.threats.cols.status}: {t.common.all.toLowerCase()}</option>
              {Object.keys(STATUS_GROUPS).map((g) => <option key={g} value={g}>{t.threats.status[g]}</option>)}
            </select>
          </label>
          <label className="w-36">
            <span className="sr-only">{t.threats.cols.risk}</span>
            <select name="risk" defaultValue={sp.risk ?? ""} className="!mt-0">
              <option value="">{t.threats.cols.risk}: {t.common.all.toLowerCase()}</option>
              {(["high", "medium", "low"] as const).map((r) => <option key={r} value={r}>{t.risk[r]}</option>)}
            </select>
          </label>
          {sp.sort && <input type="hidden" name="sort" value={sp.sort} />}
          <Btn variant="secondary">{t.common.filter}</Btn>
          {filtered && <BtnLink variant="ghost" href="/portal/threats">{t.common.reset}</BtnLink>}
        </form>
        {rows?.length ? (
          <>
            <table className="tbl-hover tbl-flush">
              <thead>
                <tr>
                  <th>{t.threats.cols.threat}</th>
                  <th className="hidden md:table-cell">{t.threats.cols.category}</th>
                  <th className="hidden sm:table-cell">{sortLink("risk", t.threats.cols.risk)}</th>
                  <th className="hidden lg:table-cell">{sortLink("found", t.threats.cols.found)}</th>
                  <th className="hidden xl:table-cell">{t.threats.cols.evidence}</th>
                  <th className="hidden sm:table-cell">{sortLink("updated", t.threats.cols.status)}</th>
                  <th className="hidden lg:table-cell">{t.threats.cols.action}</th>
                  <th className="hidden xl:table-cell">{t.threats.cols.specialist}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const id = c.id ?? "";
                  const p = platformOf(c.target_url ?? "");
                  return (
                    <tr key={id}>
                      <td className="max-w-[26rem]">
                        <Link href={`/portal/threats/${id}`} className="block font-[540] hover:underline">{c.title}</Link>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
                          <span>{p.kind === "website" ? <DefangedUrl url={hostOf(c.target_url ?? "")} /> : p.name}</span>
                          <span className="num text-subtle">{caseRef(id)}</span>
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] sm:hidden">
                          <StatusDot tone={statusTone(c.status)}>{t.status[c.status ?? ""] ?? c.status}</StatusDot>
                          {isRisk(c.risk_level) && <Level level={riskLevel(c.risk_level)} label={t.risk[c.risk_level]} />}
                        </span>
                      </td>
                      <td className="hidden md:table-cell">{c.category ? <Tag>{t.category[c.category as CustomerCategory]}</Tag> : "–"}</td>
                      <td className="hidden sm:table-cell">{isRisk(c.risk_level) ? <Level level={riskLevel(c.risk_level)} label={t.risk[c.risk_level]} /> : <span className="text-muted">–</span>}</td>
                      <td className="num hidden whitespace-nowrap lg:table-cell">{day(c.first_seen ?? c.published_at)}</td>
                      <td className="hidden whitespace-nowrap text-muted xl:table-cell">{c.evidence_count ? t.threats.evidenceCount(c.evidence_count) : t.threats.noEvidence}</td>
                      <td className="hidden sm:table-cell"><StatusDot tone={statusTone(c.status)}>{t.status[c.status ?? ""] ?? c.status}</StatusDot></td>
                      <td className="hidden lg:table-cell">
                        {c.status === "awaiting_approval" ? (
                          <Link href={`/portal/approvals#${id}`} className="font-[540] text-alert-ink hover:underline">{t.requiredAction.awaiting_approval}</Link>
                        ) : (
                          <span className="text-muted">{c.status === "info_requested" ? t.requiredAction.info_requested : t.requiredAction.none}</span>
                        )}
                      </td>
                      <td className="hidden text-muted xl:table-cell">{c.specialist ?? t.common.unfakeTeam}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination page={page} pageSize={PAGE} total={count ?? 0} href={(n) => href({ page: String(n) })} labels={{ prev: t.common.prev, next: t.common.next, of: t.common.of }} />
          </>
        ) : (
          <EmptyState icon={<IconThreat />} title={filtered ? t.threats.emptyFiltered : t.threats.empty} action={filtered ? <BtnLink href="/portal/threats">{t.common.reset}</BtnLink> : undefined}>
            {filtered ? null : t.threats.emptyBody}
          </EmptyState>
        )}
      </Panel>

      {(observations ?? []).length > 0 && (
        <div className="mt-8">
          <Panel title={t.threats.observations} description={t.threats.observationsBody} flush>
            <table className="tbl-flush tbl-dense">
              <tbody>
                {(observations ?? []).map((f) => (
                  <tr key={f.id}>
                    <td><DefangedUrl url={f.registrable_domain ?? ""} />{f.title && <div className="text-[12px] text-muted">{f.title.slice(0, 120)}</div>}</td>
                    <td className="hidden text-muted sm:table-cell">{platformOf(f.url ?? "").name}</td>
                    <td className="num whitespace-nowrap text-right text-muted">{day(f.last_seen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      )}
    </>
  );
}
