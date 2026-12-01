"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** Ops navigation with the current section highlighted and a count where work is waiting. */
export function OpsNav({ items }: { items: { href: string; label: string; count?: number }[] }) {
  const path = usePathname();
  const stage = useSearchParams().get("stage");
  const active = (href: string) => {
    const [p = "", q] = href.split("?");
    if (p === "/ops") return path === "/ops";
    // Prospects and customers share /ops/orgs; the stage in the URL decides.
    if (q) return path === p && new URLSearchParams(q).get("stage") === stage;
    return path.startsWith(p);
  };
  return (
    <nav className="flex flex-wrap gap-1 text-sm">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active(i.href) ? "page" : undefined}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 ${active(i.href) ? "bg-stone-100 font-medium text-stone-900" : "text-stone-600 hover:text-stone-900"}`}
        >
          {i.label}
          {i.count ? <span className="rounded-full bg-amber-100 px-1.5 text-xs tabular-nums text-amber-800">{i.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
