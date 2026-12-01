import Link from "next/link";
import { Logo } from "@/components/Logo";
import { requireStaff } from "@/lib/auth";
import { signOut } from "../login/actions";

export const dynamic = "force-dynamic";

const NAV = [
  ["/ops", "Overview"],
  ["/ops/requests", "Scan requests"],
  ["/ops/orgs?stage=prospect", "Prospects"],
  ["/ops/orgs?stage=customer", "Customers"],
  ["/ops/findings", "Review queue"],
  ["/ops/cases", "Cases"],
  ["/ops/scans", "Scans"],
] as const;

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireStaff();
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/ops" className="flex items-baseline gap-1.5"><Logo tone="dark" className="text-xl" /><span className="text-xs font-semibold tracking-wider text-stone-400 uppercase">ops</span></Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="text-stone-600 hover:text-stone-900">{label}</Link>
            ))}
          </nav>
          <form action={signOut} className="ml-auto flex items-center gap-3 text-sm text-stone-500">
            <span>{user.email}</span>
            <button type="submit" className="hover:text-stone-900">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">{children}</main>
    </div>
  );
}
