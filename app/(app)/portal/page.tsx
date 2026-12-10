import Link from "next/link";
import { IconApproval, IconChevron, IconMessage } from "@/components/app/icons";
import { Bars, BtnLink, Callout, DayColumns, EmptyState, hostOf, Metric, MetricStrip, PageHeader, Panel, Segmented, StatusDot, Timeline } from "@/components/app/ui";
import { breakdown, type CustomerCategory, caseRef, customerMetrics, perDay, platformOf } from "@/lib/threats";
import { authorizationValid } from "@/ops/caseFlow";
import { portal } from "@/portal/context";
import { statusTone } from "@/portal/view";

export const metadata = { title: "Overzicht" };

const RANGES = ["7", "30", "90"] as const;

export default async function PortalHome({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const sp = await searchParams;
  const range = (RANGES as readonly string[]).includes(sp.range ?? "") ? Number(sp.range) : 30;
  const { db, current, t, day, locale } = await portal();
  const org = current.orgId;
  const [{ data: brands }, { data: auths }, { data: cases }, { data: updates }, { data: events }] = await Promise.all([
    db.from("portal_brands").select("id, name, monitoring_enabled, last_scan_at").eq("org_id", org).order("name"),
    db.from("authorizations").select("brand_id, valid_from, valid_until, revoked_at").eq("org_id", org),
    db.from("portal_cases").select("id, title, status, category, target_url, removal_basis, published_at, submitted_at, removed_at, updated_at").eq("org_id", org).order("updated_at", { ascending: false }).limit(2000),
    db.from("case_messages").select("id, case_id, body, created_at, kind").eq("org_id", org).eq("author_kind", "unfake").order("created_at", { ascending: false }).limit(4),
    db.from("portal_case_events").select("id, case_id, kind, to_status, created_at").eq("org_id", org).in("kind", ["status_change", "submission_recorded", "response_received"]).order("created_at", { ascending: false }).limit(8),
  ]);
  const now = new Date();
  const since = new Date(now.getTime() - range * 86_400_000);
  const rows = (cases ?? []).map((c) => ({ ...c, id: c.id ?? "", status: c.status ?? "", target_url: c.target_url ?? "" }));
  const m = customerMetrics(rows, since);
  const inRange = rows.filter((c) => c.published_at && Date.parse(c.published_at) >= since.getTime());
  const title = new Map(rows.map((c) => [c.id, c.title ?? ""]));
  const unsigned = (brands ?? []).filter((b) => !(auths ?? []).some((a) => a.brand_id === b.id && authorizationValid(a)));
  const monitored = (brands ?? []).filter((b) => b.monitoring_enabled);
  const lastScan = (brands ?? []).map((b) => b.last_scan_at).filter(Boolean).sort().at(-1);
  const waiting = rows.filter((c) => c.status === "awaiting_approval");
  const ranges = RANGES.map((r) => ({ key: r, label: t.common.days(Number(r)), href: `/portal?range=${r}` }));

  if (!brands?.length) {
    return (
      <>
        <PageHeader title={t.overview.title} />
        <Panel><EmptyState title={t.overview.setupTitle}>{t.overview.setupBody}</EmptyState></Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t.overview.title}
        meta={
          <>
            <StatusDot tone={monitored.length ? "ok" : "muted"}>{t.overview.monitoring}: {monitored.length ? t.overview.monitoringOn(monitored.length) : t.overview.monitoringOff}</StatusDot>
            <span>{t.overview.lastScan}: <span className="text-ink">{day(lastScan)}</span></span>
            <StatusDot tone={unsigned.length ? "warn" : "ok"}>{t.overview.authorization}: {unsigned.length ? t.overview.authMissing(unsigned.map((b) => b.name).join(", ")) : t.overview.authOk}</StatusDot>
          </>
        }
        actions={<Segmented items={ranges} active={String(range)} label={t.overview.range} />}
      />

      <div className="space-y-6">
        {unsigned.length > 0 && (
          <Callout tone="attention" title={t.overview.signAuth} action={<BtnLink href="/portal/machtiging" size="sm" variant="primary">{t.overview.signAuth}</BtnLink>}>
            {t.overview.signAuthBody}
          </Callout>
        )}

        <MetricStrip cols={4}>
          <Metric label={t.overview.metrics.active[0]} value={m.activeThreats} definition={t.overview.metrics.active[1]} href="/portal/threats?status=open" />
          <Metric label={t.overview.metrics.approvals[0]} value={m.pendingApprovals} definition={t.overview.metrics.approvals[1]} href="/portal/approvals" attention={m.pendingApprovals > 0} />
          <Metric label={t.overview.metrics.inProgress[0]} value={m.takedownsInProgress} definition={t.overview.metrics.inProgress[1]} href="/portal/takedowns" />
          <Metric label={t.overview.metrics.removed[0]} value={m.removed} sub={t.common.days(range)} definition={t.overview.metrics.removed[1]} href="/portal/takedowns?removal=1" />
        </MetricStrip>
        <MetricStrip cols={3}>
          <Metric label={t.overview.metrics.new[0]} value={m.newThreats} sub={t.common.days(range)} definition={t.overview.metrics.new[1]} href={`/portal/threats?since=${range}`} />
          <Metric label={t.overview.metrics.historical[0]} value={m.historical} definition={t.overview.metrics.historical[1]} href="/portal/threats?status=done" />
          <Metric
            label={t.overview.metrics.median[0]}
            value={m.medianRemovalDays !== undefined ? t.overview.daysValue(m.medianRemovalDays) : "–"}
            definition={m.medianRemovalDays !== undefined ? t.overview.metrics.median[1] : t.overview.medianLow(m.removalSample)}
          />
        </MetricStrip>

        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <Panel title={t.overview.attention} flush>
            {waiting.length ? (
              <ul className="divide-y divide-line">
                {waiting.slice(0, 6).map((c) => (
                  <li key={c.id}>
                    <Link href={`/portal/approvals#${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-canvas">
                      <span className="flex size-7 items-center justify-center rounded-full bg-alert-soft text-alert-ink"><IconApproval /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-[540]">{c.title}</span>
                        <span className="block text-[12px] text-muted">{t.requiredAction.awaiting_approval} · {caseRef(c.id)} · {hostOf(c.target_url)}</span>
                      </span>
                      <IconChevron className="size-4 text-subtle" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-6 text-[13px] text-muted">{t.overview.attentionEmpty}</p>
            )}
          </Panel>
          <Panel title={t.overview.updates} flush actions={<Link href="/portal/team" className="text-muted hover:text-ink">{t.nav.team}</Link>}>
            {updates?.length ? (
              <ul className="divide-y divide-line">
                {updates.map((u) => (
                  <li key={u.id} className="flex gap-3 px-4 py-3">
                    <span className="mt-0.5 text-subtle"><IconMessage /></span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px]">{u.body}</p>
                      <p className="mt-0.5 text-[12px] text-muted">{day(u.created_at)}{u.case_id && title.has(u.case_id) ? <> · <Link className="link" href={`/portal/threats/${u.case_id}`}>{title.get(u.case_id)}</Link></> : null}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-6 text-[13px] text-muted">{t.overview.updatesEmpty}</p>
            )}
          </Panel>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={t.overview.activity} description={t.overview.metrics.new[1]}>
            {inRange.length ? (
              <DayColumns columns={perDay(inRange.map((c) => c.published_at), range, now, locale)} caption={t.overview.activity} tableLabels={{ day: t.common.day, count: t.common.count, table: t.common.table }} />
            ) : (
              <p className="py-8 text-center text-[13px] text-muted">{t.overview.noData}</p>
            )}
          </Panel>
          <Panel title={t.overview.removals} description={t.overview.metrics.removed[1]}>
            {m.removed ? (
              <DayColumns color="#0f7a4d" columns={perDay(rows.filter((c) => c.status === "removed").map((c) => c.removed_at), range, now, locale)} caption={t.overview.removals} tableLabels={{ day: t.common.day, count: t.common.count, table: t.common.table }} />
            ) : (
              <p className="py-8 text-center text-[13px] text-muted">{t.overview.noData}</p>
            )}
          </Panel>
          <Panel title={t.overview.byCategory} description={t.common.days(range)}>
            <Bars
              empty={t.overview.noData}
              items={breakdown(inRange, (c) => c.category).map((b) => ({ key: b.key, value: b.value, label: t.category[b.key as CustomerCategory] ?? t.common.unknown, href: `/portal/threats?category=${b.key}` }))}
            />
          </Panel>
          <Panel title={t.overview.byPlatform} description={t.common.days(range)}>
            <Bars empty={t.overview.noData} items={breakdown(inRange, (c) => platformOf(c.target_url).name).slice(0, 8).map((b) => ({ key: b.key, value: b.value, label: b.key }))} />
          </Panel>
        </div>

        <Panel title={t.overview.recent} actions={<Link href="/portal/takedowns" className="text-muted hover:text-ink">{t.nav.takedowns}</Link>}>
          <Timeline
            fmt={day}
            empty={t.overview.recentEmpty}
            items={(events ?? []).map((e) => ({
              key: String(e.id),
              at: e.created_at ?? "",
              tone: statusTone(e.to_status ?? (e.kind === "submission_recorded" ? "submitted" : "acknowledged")),
              title: e.kind === "status_change" ? t.status[e.to_status ?? ""] ?? e.to_status : t.detail.event[e.kind ?? ""] ?? e.kind,
              body: e.case_id ? <Link className="link" href={`/portal/threats/${e.case_id}`}>{title.get(e.case_id) ?? caseRef(e.case_id)}</Link> : null,
            }))}
          />
        </Panel>
        <p className="text-[12px] text-subtle">{t.overview.coverageNote}</p>
      </div>
    </>
  );
}
