import Link from "next/link";
import { Logo } from "@/components/Logo";
import { requireMember } from "@/lib/auth";
import { signOut } from "../login/actions";

export const dynamic = "force-dynamic";

const NAV = [
  ["/portal", "Overzicht"],
  ["/portal/cases", "Zaken"],
  ["/portal/findings", "Vondsten"],
  ["/portal/report", "Rapport"],
  ["/portal/machtiging", "Machtiging"],
] as const;

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { user, current, memberships } = await requireMember();
  return (
    <div className="min-h-screen">
      <header className="bg-ink text-white print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/portal" aria-label="Unfake portaal"><Logo className="text-xl" /></Link>
          <span className="text-sm text-white/55">{memberships.length === 1 ? current.orgName : `${memberships.length} organisaties`}</span>
          <nav className="flex flex-wrap gap-4 text-sm">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="text-white/70 hover:text-white">{label}</Link>
            ))}
          </nav>
          <form action={signOut} className="ml-auto flex items-center gap-3 text-sm text-white/55">
            <span className="hidden sm:inline">{user.email}</span>
            <Link href="/account/password" className="hover:text-white">Wachtwoord</Link>
            <button type="submit" className="hover:text-white">Uitloggen</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">{children}</main>
    </div>
  );
}
