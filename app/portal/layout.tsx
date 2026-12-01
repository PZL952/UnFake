import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { signOut } from "../login/actions";

export const dynamic = "force-dynamic";

const NAV = [
  ["/portal", "Overzicht"],
  ["/portal/cases", "Zaken"],
  ["/portal/findings", "Vondsten"],
  ["/portal/report", "Rapport"],
] as const;

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { user, current, memberships } = await requireMember();
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/portal" className="font-semibold text-brand">Unfake</Link>
          <span className="text-sm text-stone-500">{memberships.length === 1 ? current.orgName : `${memberships.length} organisaties`}</span>
          <nav className="flex flex-wrap gap-4 text-sm">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="text-stone-600 hover:text-stone-900">{label}</Link>
            ))}
          </nav>
          <form action={signOut} className="ml-auto flex items-center gap-3 text-sm text-stone-500">
            <span className="hidden sm:inline">{user.email}</span>
            <Link href="/account/password" className="hover:text-stone-900">Wachtwoord</Link>
            <button type="submit" className="hover:text-stone-900">Uitloggen</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">{children}</main>
    </div>
  );
}
