import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Small server-rendered charts (plain SVG/HTML, no chart library). Colors come from a validated categorical order
 * (slot 1 blue, slot 2 orange); slot 2 is below 3:1 on white, so every chart also has a legend and a table view.
 */
export const SERIES = ["#257de0", "#f47230"] as const; // legacy two-series charts (validated pair); new charts use DayColumns

export interface Column {
  label: string; // x-axis label, e.g. "1 dec"
  values: number[]; // one per series, stacked bottom-up
}

const nice = (max: number) => {
  if (max <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s * 4 >= max) ?? pow * 10;
  return step * 4;
};

/** Rect with 4px rounded top corners (the data end); square at the baseline. */
function topRounded(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function ColumnChart({ columns, series, format = (n) => String(n), caption }: { columns: Column[]; series: string[]; format?: (n: number) => string; caption: string }) {
  const W = 720;
  const H = 180;
  const left = 36;
  const bottom = 22;
  const top = 8;
  const plotH = H - bottom - top;
  const totals = columns.map((c) => c.values.reduce((a, b) => a + b, 0));
  const max = nice(Math.max(0, ...totals));
  const slot = (W - left) / Math.max(columns.length, 1);
  const barW = Math.min(24, Math.max(4, slot * 0.68));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const ticks = [0, max / 4, max / 2, (3 * max) / 4, max];
  const every = Math.ceil(columns.length / 8);
  return (
    <figure>
      {series.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-4 text-xs text-stone-600">
          {series.map((s, i) => (
            <span key={s} className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-sm" style={{ background: SERIES[i] }} />{s}</span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={caption}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth={1} />
            <text x={left - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#78716c">{format(t)}</text>
          </g>
        ))}
        {columns.map((c, i) => {
          const x = left + i * slot + (slot - barW) / 2;
          let acc = 0;
          const last = c.values.reduce((k, v, j) => (v > 0 ? j : k), -1);
          const tip = `${c.label}: ${series.map((s, j) => `${s} ${format(c.values[j] ?? 0)}`).join(", ")}`;
          return (
            <g key={c.label}>
              {/* Hit target: the whole slot, taller than the mark. */}
              <rect x={left + i * slot} y={top} width={slot} height={plotH} fill="transparent"><title>{tip}</title></rect>
              {c.values.map((v, j) => {
                if (v <= 0) return null;
                const y0 = y(acc);
                acc += v;
                const y1 = y(acc);
                // 2px surface gap between stacked segments.
                const h = Math.max(1, y0 - y1 - (j > 0 ? 2 : 0));
                const yy = y1;
                return j === last ? (
                  <path key={series[j]} d={topRounded(x, yy, barW, h)} fill={SERIES[j]} pointerEvents="none" />
                ) : (
                  <rect key={series[j]} x={x} y={yy} width={barW} height={h} fill={SERIES[j]} pointerEvents="none" />
                );
              })}
              {i % every === 0 && <text x={x + barW / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="#78716c">{c.label}</text>}
            </g>
          );
        })}
        <line x1={left} x2={W} y1={y(0)} y2={y(0)} stroke="#a8a29e" strokeWidth={1} />
      </svg>
      <details className="mt-1 text-xs text-stone-500">
        <summary className="cursor-pointer">Table</summary>
        <table className="mt-1">
          <thead><tr><th>Day</th>{series.map((s) => <th key={s}>{s}</th>)}</tr></thead>
          <tbody>{columns.map((c) => <tr key={c.label}><td>{c.label}</td>{c.values.map((v, j) => <td key={series[j]} className="tabular-nums">{format(v)}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

/** Horizontal bars with the value written next to each bar (few items, so every bar is labelled). */
export function BarList({ items, format = (n) => String(n), empty = "Nothing yet." }: { items: { label: ReactNode; value: number; href?: string; key: string }[]; format?: (n: number) => string; empty?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="text-sm text-stone-500">{empty}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {items.map((it) => {
        const label = it.href ? <Link className="link" href={it.href}>{it.label}</Link> : it.label;
        return (
          <li key={it.key} className="grid grid-cols-[minmax(8rem,12rem)_1fr_auto] items-center gap-3">
            <span className="truncate text-stone-700">{label}</span>
            <span className="h-3 rounded-r" style={{ width: `${Math.max(2, (it.value / max) * 100)}%`, background: SERIES[0] }} title={`${format(it.value)}`} />
            <span className="tabular-nums text-stone-700">{format(it.value)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** A headline number with a short label; links to where the work is. */
export function Stat({ label, value, href, hint, tone }: { label: string; value: ReactNode; href?: string; hint?: string; tone?: "attention" }) {
  const body = (
    <div className={`h-full rounded-xl border border-line bg-white px-4 py-3.5 ${href ? "transition-colors hover:bg-canvas" : ""}`}>
      <p className="flex items-center gap-1.5 text-[12.5px] font-[520] text-muted">{tone === "attention" && <span className="size-1.5 rounded-full bg-alert" aria-hidden="true" />}{label}</p>
      <p className="mt-1.5 text-[26px] leading-none font-[600] tracking-[-0.03em] tabular-nums">{value}</p>
      {hint && <p className="mt-1.5 text-[12px] text-muted">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/** Tabs as links (server-rendered; the active tab lives in the URL). */
export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="flex gap-5 overflow-x-auto border-b border-line text-[13px]" aria-label="Sections">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={`-mb-px flex items-center gap-1.5 border-b-2 py-2.5 whitespace-nowrap ${t.key === active ? "border-ink font-[560] text-ink" : "border-transparent text-muted hover:text-ink"}`}
        >
          {t.label}
          {t.count ? <span className="rounded-full bg-panel px-1.5 text-[11px] tabular-nums text-muted">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
