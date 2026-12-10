import Link from "next/link";
import type { ReactNode } from "react";
import { IconMenu } from "./icons";
import { NavItemLink } from "./NavItemLink";
import { cx } from "./ui";

export interface NavItem {
  href: string;
  label: string;
  icon?: ReactNode;
  count?: number;
  /** Other path prefixes that mark this item active (e.g. detail pages). */
  match?: string[];
  exact?: boolean;
}
export interface NavGroup {
  label?: string;
  items: NavItem[];
}

function Wordmark({ suffix }: { suffix?: string }) {
  return (
    <span className="flex items-baseline gap-2">
      <span className="text-[19px] font-[680] tracking-[-0.04em]">
        unfake<span className="text-brand">.</span>
      </span>
      {suffix && <span className="text-[11px] font-[560] tracking-wide text-subtle">{suffix}</span>}
    </span>
  );
}

function NavList({ groups }: { groups: NavGroup[] }) {
  return (
    <div className="space-y-5">
      {groups.map((g, gi) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed order
        <div key={gi}>
          {g.label && <p className="mb-1 px-2.5 text-[11px] font-[560] text-subtle">{g.label}</p>}
          <ul className="space-y-px">
            {g.items.map((i) => (
              <li key={i.href}>
                <NavItemLink href={i.href} match={i.match} exact={i.exact}>
                  <span className="text-subtle group-aria-[current=page]:text-ink">{i.icon}</span>
                  <span className="flex-1 truncate">{i.label}</span>
                  {i.count ? <span className="num rounded-full bg-white px-1.5 text-[11px] font-[560] text-ink ring-1 ring-line">{i.count}</span> : null}
                </NavItemLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * Two-column application shell: fixed sidebar on desktop, a top bar with a disclosure menu on phones (no JS).
 * `density` sets the content width: the ops workspace uses the full width.
 */
export function Shell({ groups, home, suffix, top, footer, children, density = "comfortable", banner }: { groups: NavGroup[]; home: string; suffix?: string; top?: ReactNode; footer?: ReactNode; children: ReactNode; density?: "comfortable" | "dense"; banner?: ReactNode }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[236px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-canvas lg:flex print:hidden">
        <div className="flex h-14 items-center px-5">
          <Link href={home} aria-label="Unfake home"><Wordmark suffix={suffix} /></Link>
        </div>
        {top && <div className="px-3 pb-3">{top}</div>}
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
          <NavList groups={groups} />
        </nav>
        {footer && <div className="border-t border-line px-3 py-3">{footer}</div>}
      </aside>
      <div className="min-w-0">
        <details className="group/menu sticky top-0 z-30 border-b border-line bg-white lg:hidden print:hidden">
          <summary className="flex h-13 list-none items-center justify-between px-4 [&::-webkit-details-marker]:hidden">
            <Wordmark suffix={suffix} />
            <span className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] text-muted ring-1 ring-line">
              <IconMenu /> Menu
            </span>
          </summary>
          <div className="max-h-[80vh] overflow-y-auto border-t border-line bg-canvas px-3 py-4">
            {top && <div className="mb-4">{top}</div>}
            <NavList groups={groups} />
            {footer && <div className="mt-4 border-t border-line pt-3">{footer}</div>}
          </div>
        </details>
        {banner}
        <main className={cx("mx-auto px-4 py-6 sm:px-6 lg:px-8 lg:py-8", density === "dense" ? "max-w-[1560px]" : "max-w-[1180px]")}>{children}</main>
      </div>
    </div>
  );
}

