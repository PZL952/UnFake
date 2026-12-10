"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

const CLS =
  "group flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] text-muted transition-colors hover:bg-white hover:text-ink aria-[current=page]:bg-white aria-[current=page]:font-[560] aria-[current=page]:text-ink aria-[current=page]:shadow-[0_0_0_1px_rgba(14,15,15,0.07)]";

/** Sidebar link that marks itself current. A query in the href (e.g. ?stage=prospect) must match too. */
export function NavItemLink({ href, match, exact, children }: { href: string; match?: string[]; exact?: boolean; children: ReactNode }) {
  const path = usePathname();
  const sp = useSearchParams();
  const [p = "", q] = href.split("?");
  let active = exact ? path === p : path === p || path.startsWith(`${p}/`) || (match ?? []).some((m) => path.startsWith(m));
  if (active && q) for (const [k, v] of new URLSearchParams(q)) if (sp.get(k) !== v) active = false;
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={CLS} onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}>
      {children}
    </Link>
  );
}
