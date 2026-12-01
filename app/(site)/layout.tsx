import Link from "next/link";
import { COMPANY } from "@/lib/site";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-stone-200">
        <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-4">
          <Link href="/" className="text-lg font-semibold text-brand">Unfake</Link>
          <nav className="ml-auto hidden items-center gap-6 text-sm text-stone-600 sm:flex">
            <Link href="/#hoe-het-werkt" className="hover:text-stone-900">Hoe het werkt</Link>
            <Link href="/#prijzen" className="hover:text-stone-900">Prijzen</Link>
            <Link href="/login" className="hover:text-stone-900">Inloggen</Link>
          </nav>
          <Link href="/gratis-scan" className="ml-auto rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark sm:ml-0">
            Gratis merkscan
          </Link>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="border-t border-stone-200 bg-stone-50">
        <div className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-4 py-8 text-sm text-stone-500">
          <span>
            {COMPANY.legalName ?? COMPANY.name}
            {COMPANY.kvk && ` · KvK ${COMPANY.kvk}`}
          </span>
          {COMPANY.email && <a className="hover:text-stone-900" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>}
          <Link href="/privacy" className="hover:text-stone-900">Privacy</Link>
          <Link href="/login" className="hover:text-stone-900 sm:hidden">Inloggen</Link>
        </div>
      </footer>
    </div>
  );
}
