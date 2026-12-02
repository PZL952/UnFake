import Link from "next/link";
import { Logo } from "@/components/Logo";
import { COMPANY } from "@/lib/site";
import { MobileNav } from "./MobileNav";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3.5 md:gap-6">
          <Link href="/" aria-label="Unfake, naar de homepage">
            <Logo className="text-2xl" />
          </Link>
          <nav className="ml-auto hidden items-center gap-7 text-sm text-white/65 md:flex">
            <Link href="/#hoe-het-werkt" className="hover:text-white">Hoe het werkt</Link>
            <Link href="/#dekking" className="hover:text-white">Wat we aanpakken</Link>
            <Link href="/#portaal" className="hover:text-white">Portaal</Link>
            <Link href="/#prijzen" className="hover:text-white">Prijzen</Link>
            <Link href="/login" className="hover:text-white">Inloggen</Link>
          </nav>
          <Link href="/gratis-scan" className="ml-auto rounded-full bg-mint px-4 py-1.5 text-sm font-semibold text-ink hover:bg-white md:ml-0">
            Gratis merkscan
          </Link>
          <MobileNav />
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="border-t border-white/10">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-[1fr_auto]">
          <div>
            <Logo className="text-2xl" />
            <p className="mt-2 text-sm text-white/55">Protect what&apos;s real. Merkbescherming voor Nederland en België.</p>
          </div>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-2 text-sm text-white/55">
            <span>
              {COMPANY.legalName ?? COMPANY.name}
              {COMPANY.kvk && ` · KvK ${COMPANY.kvk}`}
            </span>
            {COMPANY.email && <a className="hover:text-white" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>}
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/login" className="hover:text-white">Inloggen</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
