import Link from "next/link";
import { Suspense } from "react";
import { IconQueue } from "@/components/app/icons";
import { QueueKeys } from "@/components/app/QueueKeys";
import { Btn, BtnLink, Callout, cx, EmptyState, OpsUrl, PageHeader, Pagination, Panel, SkeletonRows, Tag } from "@/components/app/ui";
import { SelectAll } from "@/components/SelectAll";
import { CATEGORY_LABEL } from "@/components/ui";
import { MARKETPLACE_DOMAINS, SOCIAL_DOMAINS } from "@/discovery/score";
import { requireStaff } from "@/lib/auth";
import type { Json } from "@/lib/database.types";
import { platformOf, queueGroupKey } from "@/lib/threats";
import { HIGH, REVIEW, WATCHLIST } from "@/ops/queue";
import { SITE_STATUS_LABEL, SITE_STATUSES } from "@/ops/siteAvailability";
import { recheckWebsites, reviewFinding } from "../actions";
import { FindingWorkspace } from "./FindingWorkspace";
import { SiteStatusTag } from "./SiteAvailability";

export const metadata = { title: "Review queue" };
export const maxDuration = 180;

const STATUSES = ["new", "watch", "confirmed_threat", "dismissed", "all"] as const;
const SOURCE_LABEL: Record<string, string> = {
  permutation_dns: "Look-alike DNS",
  nrd_feed: "New domains",
  crtsh: "Certificates",
  dataforseo_google_organic: "Google search",
  dataforseo_google_shopping: "Google Shopping",
  dataforseo_amazon: "Amazon",
  dataforseo_search_by_image: "Image search",
  gcv_web_detection: "Cloud Vision",
  serpapi_lens: "Google Lens",
  reverse_ip: "Reverse IP",
  serpapi_google: "SerpApi",
  meta_ad_library: "Meta Ad Library",
  dataforseo_google_ads: "Google Ads",
  urlscan_search: "urlscan.io",
  ct_log: "CT monitor",
  market_sweep: "Marketplace sweep",
  manual: "Manual",
};
const PAGE = 40;
const BULK = "bulk-review";

type QueueRow = {
  id: string; org_id: string; brand_id: string; url: string; registrable_domain: string; category: string | null; human_category: string | null; score: number;
  review_status: string; first_seen: string; last_seen: string; retrieval: string; sources: string[] | null; visible_to_customer: boolean; case_id: string | null;
  title: string | null; seller: string | null; availability: string | null; photo_matched: Json | null; cluster: Json | null; lane: string | null;
  site_status?: string | null; site_check?: Json | null; brands: { name: string } | null; organizations: { name: string } | null;
};

type SP = { site?: string; org?: string; brand?: string; status?: string; prio?: string; category?: string; source?: string; platform?: string; avail?: string; evidence?: string; lane?: string; from?: string; to?: string; q?: string; page?: string; sel?: string; error?: string; note?: string; min?: string };

const SELECT =
  "id, org_id, brand_id, url, registrable_domain, category, human_category, score, review_status, first_seen, last_seen, retrieval, sources, visible_to_customer, case_id, title:facts->>title, seller:facts->>seller, availability:facts->>availability, photo_matched:facts->photoCheck->matched, cluster:facts->clusterHints, lane:assessment->>lane, site_status, site_check, brands(name), organizations(name)";
// Before migration 20261211160000_site_availability the site_* columns do not exist: the queue then works without them.
const SELECT_NO_SITE = SELECT.replace(", site_status, site_check", "");

export default async function ReviewQueue({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { db } = await requireStaff();
  const status = (STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as string) : "new";
  const prio = sp.prio === "high" || sp.prio === "review" || sp.prio === "watchlist" || sp.prio === "all" ? sp.prio : "queue";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  // Domain / URL search: letters, digits, dots and hyphens only (no PostgREST pattern characters from the URL).
  const search = (sp.q ?? "").toLowerCase().replace(/[^a-z0-9.-]/g, "").slice(0, 100);
  const build = (cols: string) => {
  let q = db.from("findings").select(cols).order("score", { ascending: false }).order("last_seen", { ascending: false }).limit(1000);
  if (status !== "all") q = q.eq("review_status", status);
  if (prio === "high") q = q.gte("score", HIGH);
  else if (prio === "review") q = q.gte("score", REVIEW).lt("score", HIGH);
  else if (prio === "watchlist") q = q.gte("score", WATCHLIST).lt("score", REVIEW);
  else if (prio === "queue") q = q.gte("score", Number.isFinite(Number(sp.min)) && sp.min ? Number(sp.min) : REVIEW);
  if (sp.org && /^[0-9a-f-]{36}$/.test(sp.org)) q = q.eq("org_id", sp.org);
  if (sp.brand && /^[0-9a-f-]{36}$/.test(sp.brand)) q = q.eq("brand_id", sp.brand);
  if (sp.category && /^[a-z_]+$/.test(sp.category)) q = q.eq("category", sp.category);
  if (sp.source && SOURCE_LABEL[sp.source]) q = q.contains("sources", [sp.source]);
  if (sp.avail && ["retrieved", "unavailable", "discovered", "not_inspected"].includes(sp.avail)) q = q.eq("retrieval", sp.avail);
  if (sp.lane && ["active", "unverified", "historical", "dismissed"].includes(sp.lane)) q = q.eq("assessment->>lane", sp.lane);
  const platformDomains = [...MARKETPLACE_DOMAINS, ...SOCIAL_DOMAINS];
  if (sp.platform === "website") q = q.not("registrable_domain", "in", `(${platformDomains.join(",")})`);
  else if (sp.platform === "marketplace") q = q.in("registrable_domain", MARKETPLACE_DOMAINS);
  else if (sp.platform === "social") q = q.in("registrable_domain", [...SOCIAL_DOMAINS, "facebook.com"]);
  if (sp.evidence === "photo") q = q.eq("facts->photoCheck->>matched", "true");
  else if (sp.evidence === "shopkit") q = q.not("facts->clusterHints", "is", null);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte("last_seen", sp.from);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte("first_seen", `${sp.to}T23:59:59Z`);
  if (search) q = q.or(`registrable_domain.ilike.%${search}%,url.ilike.%${search}%`);
  if (cols === SELECT && sp.site && (SITE_STATUSES as readonly string[]).includes(sp.site)) q = q.eq("site_status", sp.site);
  else if (cols === SELECT && sp.site === "unchecked") q = q.is("site_status", null);
  return q;
  };

  const [first, { data: orgs }] = await Promise.all([build(SELECT), db.from("organizations").select("id, name, stage").in("stage", ["customer", "prospect"]).order("name")]);
  const siteColumns = !first.error;
  const { data: rawRows, error } = siteColumns ? first : await build(SELECT_NO_SITE);
  const rows = rawRows as unknown as QueueRow[] | null;
  type Row = QueueRow;

  // Groups: standalone sites per domain; marketplace and social items per seller (or per listing without a seller).
  // Confirming is per URL; group actions are limited to watch and dismiss.
  const groups = new Map<string, Row[]>();
  for (const r of rows ?? []) {
    const k = queueGroupKey({ ...r, facts: { seller: r.seller ?? undefined } });
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const all = [...groups.values()];
  const shown = all.slice((page - 1) * PAGE, page * PAGE);
  const leads = shown.map((g) => g[0] as Row);
  const sel = sp.sel && /^[0-9a-f-]{36}$/.test(sp.sel) ? sp.sel : undefined;
  const params = (extra: Partial<SP>) => new URLSearchParams(Object.entries({ ...sp, error: undefined, note: undefined, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  const here = `/ops/findings?${params({})}`;
  const hrefFor = Object.fromEntries(leads.map((f) => [f.id, `/ops/findings?${params({ sel: f.id })}`]));
  const idx = sel ? leads.findIndex((f) => f.id === sel) : -1;
  const nextAfterSel = idx >= 0 ? (leads[idx + 1] ?? leads[idx - 1])?.id : undefined;
  const paneBack = `/ops/findings?${params({ sel: nextAfterSel })}`;
  const filtered = Boolean(sp.org || sp.brand || sp.category || sp.source || sp.platform || sp.avail || sp.evidence || sp.lane || sp.site || sp.from || sp.to || search || prio !== "queue" || status !== "new");

  const select = (name: keyof SP, label: string, options: [string, string][], value?: string) => (
    <label className="w-[9.5rem] shrink-0">
      <span className="text-[11.5px] font-[520] text-muted">{label}</span>
      <select name={name} defaultValue={value ?? sp[name] ?? ""} className="!mt-0.5 !py-1.5 text-[12.5px]">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <PageHeader
        title="Review queue"
        description="Raw candidates from scans. Priority orders the work; it is not a probability of fraud. Keys: j/k move, Enter opens, w watch, d dismiss, / search, Esc closes."
        actions={<BtnLink size="sm" variant="ghost" href={`/ops/findings?${params({ prio: "watchlist", category: "insufficient_evidence", page: undefined, sel: undefined })}`}>Watchlist (unreadable look-alikes)</BtnLink>}
      />
      {sp.error && <div className="mb-4"><Callout tone="error">{sp.error}</Callout></div>}
      {sp.note && !sel && <div className="mb-4"><Callout tone="ok">{sp.note}</Callout></div>}
      {error && <div className="mb-4"><Callout tone="error">Query failed: {error.message}</Callout></div>}

      <form className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-canvas p-3">
        <label className="min-w-[12rem] flex-1">
          <span className="text-[11.5px] font-[520] text-muted">Domain or URL</span>
          <input id="queue-search" name="q" defaultValue={search} placeholder="e.g. littledutch-sale" className="!mt-0.5 !py-1.5 text-[12.5px]" />
        </label>
        {select("org", "Customer", [["", "All customers"], ...(orgs ?? []).map((o) => [o.id, `${o.name}${o.stage === "prospect" ? " (prospect)" : ""}`] as [string, string])])}
        {select("status", "Review status", STATUSES.map((x) => [x, x.replace("_", " ")]), status)}
        {select("prio", "Priority", [["queue", "Queue (30+)"], ["high", "High (60+)"], ["review", "Review (30–59)"], ["watchlist", "Watchlist (20–29)"], ["all", "Any"]], prio)}
        {select("category", "Assessment", [["", "Any"], ...Object.entries(CATEGORY_LABEL)])}
        {select("source", "Discovery source", [["", "Any"], ...Object.entries(SOURCE_LABEL)])}
        {select("platform", "Platform", [["", "Any"], ["website", "Standalone sites"], ["marketplace", "Marketplaces"], ["social", "Social"]])}
        {select("evidence", "Evidence", [["", "Any"], ["photo", "Verified photo copy"], ["shopkit", "Shop-kit / cluster"]])}
        {select("avail", "Availability", [["", "Any"], ["retrieved", "Readable"], ["unavailable", "Unavailable"], ["not_inspected", "Not inspected"]])}
        {select("site", "Website", [["", "Any"], ...SITE_STATUSES.map((x) => [x, SITE_STATUS_LABEL[x]] as [string, string]), ["unchecked", "Not checked"]])}
        {select("lane", "Lane", [["", "Any"], ["active", "Active"], ["unverified", "Unverified"], ["historical", "Historical"]])}
        <label className="w-[8.5rem] shrink-0"><span className="text-[11.5px] font-[520] text-muted">Seen from</span><input type="date" name="from" defaultValue={sp.from} className="!mt-0.5 !py-1 text-[12.5px]" /></label>
        <label className="w-[8.5rem] shrink-0"><span className="text-[11.5px] font-[520] text-muted">Seen until</span><input type="date" name="to" defaultValue={sp.to} className="!mt-0.5 !py-1 text-[12.5px]" /></label>
        {sp.brand && <input type="hidden" name="brand" value={sp.brand} />}
        <Btn size="sm" variant="primary">Apply</Btn>
        {filtered && <BtnLink size="sm" variant="ghost" href="/ops/findings">Reset</BtnLink>}
      </form>

      <QueueKeys ids={leads.map((f) => f.id)} selected={sel} hrefFor={hrefFor} closeHref={`/ops/findings?${params({ sel: undefined })}`} />

      <div className={cx("grid items-start gap-4", sel && "2xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]")}>
        <Panel flush>
          <form id={BULK} action={reviewFinding} className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 text-[12.5px]">
            <input type="hidden" name="back" value={here} />
            <span className="text-muted">
              <span className="num font-[560] text-ink">{all.length}</span> group{all.length === 1 ? "" : "s"} · <span className="num">{rows?.length ?? 0}</span> URLs{(rows?.length ?? 0) >= 1000 ? " (top 1,000 by priority: narrow the filters)" : ""}
            </span>
            <span className="ml-auto flex flex-wrap items-center gap-1.5">
              <input name="reason" placeholder="Reason (required for 60+)" aria-label="Reason for bulk decision" className="!mt-0 !w-48 !py-1 text-[12px]" />
              <Btn size="sm" formAction={recheckWebsites} title="Check whether the selected websites are still online (max 30 per click)">Recheck selected websites</Btn>
              <Btn size="sm" name="review_status" value="watch">Watch selected</Btn>
              <Btn size="sm" name="review_status" value="dismissed" variant="danger">Dismiss selected</Btn>
              {status !== "new" && <Btn size="sm" name="review_status" value="new" variant="ghost">Back to new</Btn>}
            </span>
          </form>
          {leads.length ? (
            <table id="queue" className="tbl-hover tbl-dense">
              <thead>
                <tr>
                  <th className="w-8 !pr-0"><SelectAll form={BULK} scope="queue" label="Select all on this page" /></th>
                  <th>Priority</th>
                  <th>Candidate</th>
                  <th className={cx(sel && "hidden 2xl:table-cell")}>Assessment</th>
                  <th className={cx("hidden lg:table-cell", sel && "lg:hidden")}>Website</th>
                  <th className={cx("hidden lg:table-cell", sel && "lg:hidden")}>Evidence</th>
                  <th className={cx("hidden xl:table-cell", sel && "xl:hidden")}>Sources</th>
                  <th className={cx("hidden md:table-cell", sel && "md:hidden")}>Seen</th>
                  <th className={cx(sel && "hidden")}>Quick</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((g) => {
                  const f = g[0] as Row;
                  const p = platformOf(f.url);
                  const ids = g.map((m) => m.id).join(",");
                  const srcs = [...new Set(g.flatMap((m) => m.sources ?? []))];
                  const photo = g.some((m) => m.photo_matched === true);
                  const kit = g.some((m) => Array.isArray(m.cluster) && m.cluster.length > 0);
                  const unavailable = f.retrieval === "unavailable";
                  return (
                    <tr key={f.id} data-row={f.id} aria-selected={sel === f.id ? "true" : undefined} className="cursor-default">
                      <td className="!pr-0"><input type="checkbox" name="id" value={ids} form={BULK} aria-label={`Select ${f.registrable_domain}`} /></td>
                      <td className="w-[4.5rem]">
                        <span className={cx("num inline-flex min-w-9 justify-center rounded-md px-1.5 py-0.5 text-[12px] font-[600]", f.score >= HIGH ? "bg-ink text-white" : "bg-panel")} title="Internal priority score (rules), not a probability">{f.score}</span>
                      </td>
                      <td className="max-w-[28rem]">
                        <Link href={hrefFor[f.id] ?? "#"} scroll={false} className="font-[560] hover:underline">
                          {p.kind === "website" ? f.registrable_domain : `${p.name}${f.seller ? ` · ${f.seller}` : ""}`}
                        </Link>
                        <OpsUrl url={f.url} label="" className="ml-1.5" />
                        <span className="ml-2 text-[11.5px] text-muted">{f.organizations?.name} · {f.brands?.name}</span>
                        {f.title && <div className="truncate text-[12px] text-muted">{f.title}</div>}
                        <div className="flex flex-wrap gap-x-2 text-[11.5px] text-subtle">
                          {g.length > 1 && <span>{g.length} URLs</span>}
                          {f.review_status !== "new" && <span>{f.review_status.replace("_", " ")}</span>}
                          {f.case_id && <span>in case</span>}
                          {f.visible_to_customer && <span>shared</span>}
                        </div>
                      </td>
                      <td className={cx(sel && "hidden 2xl:table-cell")}><Tag>{CATEGORY_LABEL[f.human_category ?? f.category ?? ""] ?? f.category ?? "unassessed"}</Tag></td>
                      <td className={cx("hidden text-[12px] whitespace-nowrap lg:table-cell", sel && "lg:hidden")}>
                        {p.kind === "website" ? (siteColumns ? <SiteStatusTag status={f.site_status} check={f.site_check} /> : <span className="text-subtle">needs migration</span>) : <span className="text-subtle">n/a</span>}
                      </td>
                      <td className={cx("hidden lg:table-cell", sel && "lg:hidden")}>
                        <div className="flex flex-wrap gap-1">
                          {photo && <Tag className="!bg-alert-soft !text-alert-ink">photo copy</Tag>}
                          {kit && <Tag>shop kit</Tag>}
                          {unavailable && <Tag>unavailable</Tag>}
                          {!photo && !kit && !unavailable && <span className="text-[12px] text-subtle">signals only</span>}
                        </div>
                      </td>
                      <td className={cx("hidden max-w-[10rem] text-[12px] text-muted xl:table-cell", sel && "xl:hidden")}>{srcs.map((x) => SOURCE_LABEL[x] ?? x).join(", ")}</td>
                      <td className={cx("num hidden text-[12px] whitespace-nowrap text-muted md:table-cell", sel && "md:hidden")} title={`first ${f.first_seen}`}>
                        {new Date(f.last_seen).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}
                        <div className="text-subtle">since {new Date(f.first_seen).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}</div>
                      </td>
                      <td className={cx("whitespace-nowrap", sel && "hidden")}>
                        <form action={reviewFinding} className="flex gap-1">
                          <input type="hidden" name="id" value={ids} />
                          <input type="hidden" name="back" value={here} />
                          <Btn size="sm" name="review_status" value="watch">Watch</Btn>
                          {f.score < HIGH && <Btn size="sm" name="review_status" value="dismissed" variant="ghost">Dismiss</Btn>}
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <EmptyState icon={<IconQueue />} title={filtered ? "Nothing matches these filters" : "Queue is empty"} action={filtered ? <BtnLink href="/ops/findings">Reset filters</BtnLink> : undefined}>
              {filtered ? "Try a wider priority band or another status." : "New candidates arrive with the next scan."}
            </EmptyState>
          )}
          <Pagination page={page} pageSize={PAGE} total={all.length} href={(n) => `/ops/findings?${params({ page: String(n), sel: undefined })}`} labels={{ prev: "Previous", next: "Next", of: (a, b, t) => (t ? `${a}–${b} of ${t} groups` : "No groups") }} />
        </Panel>

        {sel && (
          <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl border border-line bg-white p-4 xl:p-5">
            <div className="mb-3 flex items-center justify-between gap-2 text-[12px] text-muted">
              <span>{idx >= 0 ? `${idx + 1} of ${leads.length} on this page` : "Selected"}</span>
              <span className="flex gap-1.5">
                {idx > 0 && <BtnLink size="sm" scroll={false} href={hrefFor[leads[idx - 1]?.id ?? ""] ?? "#"}>↑ Prev</BtnLink>}
                {idx >= 0 && idx < leads.length - 1 && <BtnLink size="sm" scroll={false} href={hrefFor[leads[idx + 1]?.id ?? ""] ?? "#"}>↓ Next</BtnLink>}
                <BtnLink size="sm" variant="ghost" scroll={false} href={`/ops/findings?${params({ sel: undefined })}`}>Close</BtnLink>
              </span>
            </div>
            {sp.note && <div className="mb-3"><Callout tone="ok">{sp.note}</Callout></div>}
            <Suspense key={sel} fallback={<SkeletonRows rows={10} />}>
              <FindingWorkspace id={sel} compact back={paneBack} self={`/ops/findings?${params({ sel })}`} />
            </Suspense>
          </div>
        )}
      </div>
    </>
  );
}
