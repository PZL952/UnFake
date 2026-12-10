import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { IconExternal } from "./icons";

/**
 * Shared application components for the customer portal and the ops workspace (docs/APP_DESIGN.md).
 * Server-safe (no hooks). Surfaces are hairline panels; status is a dot plus text; one accent (green) for
 * "resolved/verified", alert red only for what needs attention.
 */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ------------------------------------------------------------------ buttons
const BTN = {
  primary: "bg-ink text-white hover:bg-[#2a2c2b] disabled:bg-stone-400",
  secondary: "bg-white text-ink ring-1 ring-inset ring-line-strong hover:bg-canvas disabled:text-subtle",
  ghost: "text-muted hover:bg-panel hover:text-ink",
  danger: "bg-white text-alert-ink ring-1 ring-inset ring-line-strong hover:bg-alert-soft",
  accent: "bg-brand text-white hover:bg-brand-dark",
} as const;
export type BtnVariant = keyof typeof BTN;

export const btnClass = (variant: BtnVariant = "secondary", size: "sm" | "md" = "md") =>
  cx(
    "inline-flex select-none items-center justify-center gap-1.5 rounded-lg font-[540] whitespace-nowrap transition-colors disabled:cursor-not-allowed",
    size === "sm" ? "h-7 px-2.5 text-xs" : "h-9 px-3.5 text-[13px]",
    BTN[variant],
  );

export function Btn({ variant = "secondary", size = "md", className, ...p }: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <button type="submit" {...p} className={cx(btnClass(variant, size), className)} />;
}

export function BtnLink({ variant = "secondary", size = "md", className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <Link {...p} className={cx(btnClass(variant, size), className)} />;
}

// ------------------------------------------------------------------ layout
export function PageHeader({ title, description, actions, crumbs, meta }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; crumbs?: { href: string; label: string }[]; meta?: ReactNode }) {
  return (
    <header className="mb-6 space-y-1.5">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
          {crumbs.map((c, i) => (
            <span key={c.href} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden="true" className="text-line-strong">/</span>}
              <Link href={c.href} className="hover:text-ink">{c.label}</Link>
            </span>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <h1 className="break-words">{title}</h1>
          {description && <p className="max-w-3xl text-[13.5px] text-muted">{description}</p>}
          {meta && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[13px] text-muted">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** A hairline-bordered surface. `flush` removes the body padding (tables run edge to edge). */
export function Panel({ title, description, actions, children, flush, className, id }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string; id?: string }) {
  return (
    <section id={id} className={cx("rounded-xl border border-line bg-white", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && <h2>{title}</h2>}
            {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 text-[13px]">{actions}</div>}
        </div>
      )}
      <div className={flush ? "overflow-x-auto" : "p-4"}>{children}</div>
    </section>
  );
}

export function Section({ title, description, actions, children }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2>{title}</h2>
          {description && <p className="mt-0.5 text-[12.5px] text-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

// ------------------------------------------------------------------ status
export type Tone = "alert" | "warn" | "ok" | "info" | "neutral" | "muted";
const DOT: Record<Tone, string> = { alert: "bg-alert", warn: "bg-warn-dot", ok: "bg-brand", info: "bg-ink", neutral: "bg-subtle", muted: "bg-line-strong" };

export function StatusDot({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]", className)}>
      <span className={cx("size-1.5 shrink-0 rounded-full", DOT[tone])} aria-hidden="true" />
      {children}
    </span>
  );
}

/** Neutral label for metadata (category, channel). Never colored: status uses StatusDot. */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center rounded-md bg-panel px-1.5 py-0.5 text-[11.5px] font-[520] whitespace-nowrap text-muted", className)}>{children}</span>;
}

/** Risk or priority as a three-step meter plus its word (shape, not only color). */
export function Level({ level, label }: { level: 0 | 1 | 2 | 3; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px]" title={label}>
      <span className="flex items-end gap-[2px]" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx("w-[3px] rounded-[1px]", i === 1 ? "h-[6px]" : i === 2 ? "h-[9px]" : "h-[12px]", i <= level ? (level >= 3 ? "bg-alert" : "bg-ink") : "bg-line-strong")} />
        ))}
      </span>
      {label}
    </span>
  );
}

// ------------------------------------------------------------------ data display
export function Metric({ label, value, definition, href, sub, attention }: { label: string; value: ReactNode; definition?: string; href?: string; sub?: ReactNode; attention?: boolean }) {
  const body = (
    <div className={cx("group h-full px-4 py-3.5", href && "transition-colors hover:bg-canvas")}>
      <p className="flex items-center gap-1.5 text-[12.5px] font-[520] text-muted">
        {attention && <span className="size-1.5 rounded-full bg-alert" aria-hidden="true" />}
        {label}
      </p>
      <p className="num mt-1.5 text-[26px] leading-none font-[600] tracking-[-0.03em]">{value}</p>
      {sub && <p className="mt-1.5 text-[12px] text-muted">{sub}</p>}
      {definition && <p className="mt-2 text-[11.5px] leading-snug text-subtle">{definition}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

/** A row of metrics in one bordered strip divided by hairlines (not a grid of cards). */
export function MetricStrip({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 3 | 4 | 5 | 6 }) {
  const c = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4", 5: "sm:grid-cols-3 lg:grid-cols-5", 6: "sm:grid-cols-3 lg:grid-cols-6" }[cols];
  return <div className={cx("grid divide-y divide-line overflow-hidden rounded-xl border border-line bg-white sm:divide-y-0 [&>*]:border-line sm:[&>*:not(:first-child)]:border-l", c)}>{children}</div>;
}

export function KeyValues({ rows, wide }: { rows: [ReactNode, ReactNode][]; wide?: boolean }) {
  const shown = rows.filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false);
  return (
    <dl className={cx("grid gap-x-4 gap-y-2.5 text-[13px]", wide ? "sm:grid-cols-[12rem_1fr]" : "sm:grid-cols-[9.5rem_1fr]")}>
      {shown.map(([k, v], i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static label order
        <div key={i} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EmptyState({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-3 flex size-9 items-center justify-center rounded-full bg-panel text-muted">{icon}</div>}
      <p className="text-[14px] font-[560]">{title}</p>
      {children && <div className="mt-1 max-w-md text-[13px] text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Callout({ tone = "neutral", title, children, action }: { tone?: "neutral" | "attention" | "ok" | "error"; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const t = { neutral: "border-line bg-canvas", attention: "border-[#ecd9a6] bg-[#fdf9ee]", ok: "border-[#cfe5d8] bg-tint", error: "border-[#efcfc6] bg-alert-soft" }[tone];
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cx("flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3 text-[13px]", t)}>
      <div className="min-w-0 space-y-0.5">
        {title && <p className="font-[560]">{title}</p>}
        {children && <div className="text-ink/80">{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** Tabs as links; the active tab lives in the URL (server-rendered, shareable). */
export function TabNav({ tabs, active, label = "Sections" }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string; label?: string }) {
  return (
    <nav className="-mb-px flex gap-5 overflow-x-auto border-b border-line text-[13px]" aria-label={label}>
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={cx("flex items-center gap-1.5 border-b-2 py-2.5 whitespace-nowrap", t.key === active ? "border-ink font-[560] text-ink" : "border-transparent text-muted hover:text-ink")}
        >
          {t.label}
          {t.count ? <span className="num rounded-full bg-panel px-1.5 text-[11px] text-muted">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Segmented control as links (e.g. 7 / 30 / 90 days). */
export function Segmented({ items, active, label }: { items: { key: string; label: string; href: string }[]; active: string; label: string }) {
  return (
    <nav aria-label={label} className="inline-flex rounded-lg bg-panel p-0.5 text-[12px]">
      {items.map((i) => (
        <Link key={i.key} href={i.href} scroll={false} aria-current={i.key === active ? "true" : undefined} className={cx("rounded-md px-2.5 py-1 font-[520]", i.key === active ? "bg-white text-ink shadow-[0_0_0_1px_rgba(14,15,15,0.08)]" : "text-muted hover:text-ink")}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Pagination({ page, pageSize, total, href, labels }: { page: number; pageSize: number; total: number; href: (page: number) => string; labels: { prev: string; next: string; of: (from: number, to: number, total: number) => string } }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[12.5px] text-muted">
      <span className="num">{labels.of(from, to, total)}</span>
      <span className="flex gap-1.5">
        {page > 1 ? <BtnLink size="sm" href={href(page - 1)}>{labels.prev}</BtnLink> : <span className={cx(btnClass("secondary", "sm"), "opacity-40")}>{labels.prev}</span>}
        {page < pages ? <BtnLink size="sm" href={href(page + 1)}>{labels.next}</BtnLink> : <span className={cx(btnClass("secondary", "sm"), "opacity-40")}>{labels.next}</span>}
      </span>
    </div>
  );
}

export interface TimelineItem {
  key: string;
  at: string;
  title: ReactNode;
  body?: ReactNode;
  tone?: Tone;
  who?: ReactNode;
}

export function Timeline({ items, fmt, empty }: { items: TimelineItem[]; fmt: (iso: string) => string; empty: string }) {
  if (!items.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <ol className="relative space-y-4 before:absolute before:top-1.5 before:bottom-1.5 before:left-[3px] before:w-px before:bg-line">
      {items.map((i) => (
        <li key={i.key} className="relative pl-5">
          <span className={cx("absolute top-[7px] left-0 size-[7px] rounded-full ring-2 ring-white", DOT[i.tone ?? "muted"])} aria-hidden="true" />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-[13px] font-[540]">{i.title}</p>
            <time className="num text-[12px] text-subtle" dateTime={i.at}>{fmt(i.at)}</time>
          </div>
          {i.who && <p className="text-[12px] text-muted">{i.who}</p>}
          {i.body && <div className="mt-1 text-[13px] break-words text-ink/80">{i.body}</div>}
        </li>
      ))}
    </ol>
  );
}

/** Horizontal step indicator for a case's lifecycle. `current` is the index of the active step; -1 = none. */
export function Stepper({ steps, current, off }: { steps: string[]; current: number; off?: ReactNode }) {
  return (
    <div>
      <ol className="flex flex-wrap gap-y-2 text-[12px]">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center" aria-current={i === current ? "step" : undefined}>
            <span className={cx("flex items-center gap-1.5 rounded-full px-2 py-1 whitespace-nowrap", i === current ? "bg-ink font-[560] text-white" : i < current ? "text-ink" : "text-subtle")}>
              <span className={cx("num flex size-4 items-center justify-center rounded-full text-[10px]", i === current ? "bg-white text-ink" : i < current ? "bg-brand text-white" : "ring-1 ring-line-strong")}>
                {i < current ? "✓" : i + 1}
              </span>
              {s}
            </span>
            {i < steps.length - 1 && <span className={cx("mx-1 h-px w-3 sm:w-5", i < current ? "bg-brand" : "bg-line-strong")} aria-hidden="true" />}
          </li>
        ))}
      </ol>
      {off && <p className="mt-2 text-[12.5px] text-muted">{off}</p>}
    </div>
  );
}

/** Single-series horizontal bars with the value written beside each bar. */
export function Bars({ items, empty, color = "bg-ink" }: { items: { key: string; label: ReactNode; value: number; href?: string }[]; empty: string; color?: string }) {
  if (!items.length) return <p className="py-2 text-[13px] text-muted">{empty}</p>;
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5 text-[13px]">
      {items.map((it) => (
        <li key={it.key} className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-3">
          <span className="truncate">{it.href ? <Link className="hover:underline" href={it.href}>{it.label}</Link> : it.label}</span>
          <span className="h-2 rounded-full bg-panel">
            <span className={cx("block h-2 rounded-full", color)} style={{ width: `${Math.max(3, (it.value / max) * 100)}%` }} />
          </span>
          <span className="num text-right text-muted">{it.value}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Single-series column chart over days. Hover shows the exact count (title); a table is available below for
 * screen readers and exact values. No legend (one series); the caption names what is counted.
 */
export function DayColumns({ columns, caption, color = "#0e0f0f", tableLabels }: { columns: { label: string; value: number }[]; caption: string; color?: string; tableLabels: { day: string; count: string; table: string } }) {
  const W = 640;
  const H = 120;
  const bottom = 18;
  const top = 6;
  const plotH = H - bottom - top;
  const max = Math.max(4, ...columns.map((c) => c.value));
  const slot = W / Math.max(columns.length, 1);
  const barW = Math.max(2, Math.min(14, slot * 0.62));
  const every = Math.ceil(columns.length / 7);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={caption} preserveAspectRatio="none">
        <line x1={0} x2={W} y1={top} y2={top} stroke="#eeefee" />
        <line x1={0} x2={W} y1={top + plotH / 2} y2={top + plotH / 2} stroke="#eeefee" />
        {columns.map((c, i) => {
          const h = c.value ? Math.max(2, (c.value / max) * plotH) : 0;
          const x = i * slot + (slot - barW) / 2;
          const r = Math.min(3, barW / 2, h);
          const y = top + plotH - h;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed day order, labels may repeat across years
            <g key={`${c.label}-${i}`}>
              <rect x={i * slot} y={top} width={slot} height={plotH} fill="transparent"><title>{`${c.label}: ${c.value}`}</title></rect>
              {h > 0 && <path d={`M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + barW - r}Q${x + barW},${y} ${x + barW},${y + r}V${y + h}Z`} fill={color} pointerEvents="none" />}
              {i % every === 0 && <text x={x + barW / 2} y={H - 4} textAnchor="middle" fontSize={10.5} fill="#7d807f">{c.label}</text>}
            </g>
          );
        })}
        <line x1={0} x2={W} y1={top + plotH} y2={top + plotH} stroke="#d6d8d7" />
        <text x={W} y={top + 10} textAnchor="end" fontSize={10.5} fill="#7d807f">{max}</text>
      </svg>
      <details className="mt-1 text-[12px] text-muted">
        <summary className="cursor-pointer">{tableLabels.table}</summary>
        <table className="mt-1">
          <thead><tr><th>{tableLabels.day}</th><th>{tableLabels.count}</th></tr></thead>
          <tbody>{columns.filter((c) => c.value).map((c) => <tr key={c.label}><td>{c.label}</td><td className="num">{c.value}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

/**
 * Ops only: the real URL, clickable, opened in a new tab without referrer or opener (the suspect site learns nothing
 * about Unfake and cannot reach back into the app). Customers keep seeing DefangedUrl.
 */
export function OpsUrl({ url, label, className }: { url: string; label?: ReactNode; className?: string }) {
  const href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" className={cx("mono inline-flex items-baseline gap-1 text-ink/80 underline decoration-line-strong underline-offset-2 hover:decoration-ink", className)} title={`Open ${url} in a new tab`}>
      <span className="break-all">{label ?? url}</span>
      <IconExternal className="relative top-[2px] size-3 shrink-0" />
    </a>
  );
}

/** Shows a URL defanged (not clickable). Suspect sites stay one deliberate copy-paste away. */
export function DefangedUrl({ url, className }: { url: string; className?: string }) {
  return <span className={cx("mono text-ink/80", className)} title="Bewust niet klikbaar / intentionally not clickable">{url.replace(/^http/i, "hxxp").replace(/\./g, "[.]")}</span>;
}

/** Hostname of a URL (or the input when it is not a URL). */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 p-4" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
        <div key={i} className="flex gap-4"><div className="skel h-4 w-1/3" /><div className="skel h-4 w-1/5" /><div className="skel h-4 flex-1" /></div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6">
      <div className="space-y-2"><div className="skel h-6 w-56" /><div className="skel h-4 w-96 max-w-full" /></div>
      <div className="grid gap-px overflow-hidden rounded-xl border border-line sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="space-y-2 bg-white p-4"><div className="skel h-3 w-24" /><div className="skel h-6 w-12" /></div>)}
      </div>
      <div className="rounded-xl border border-line"><SkeletonRows /></div>
    </div>
  );
}
