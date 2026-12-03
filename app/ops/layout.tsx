import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { OpsNav } from "@/components/OpsNav";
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
  ["/ops/meta", "Meta ads"],
  ["/ops/google-ads", "Google ads"],
] as const;

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const { db, user } = await requireStaff();
  const head = { count: "exact" as const, head: true };
  const [{ count: requests }, { data: review }] = await Promise.all([
    db.from("scan_requests").select("id", head).eq("status", "new"),
    // Counted per domain (and brand), like the queue and the overview.
    db.from("findings").select("brand_id, registrable_domain").eq("review_status", "new").gte("score", 30).limit(5000),
  ]);
  const counts: Record<string, number> = { "/ops/requests": requests ?? 0, "/ops/findings": new Set((review ?? []).map((f) => `${f.brand_id}|${f.registrable_domain}`)).size };
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/ops" className="flex items-baseline gap-1.5"><Logo tone="dark" className="text-xl" /><span className="text-xs font-semibold tracking-wider text-stone-400 uppercase">ops</span></Link>
          <Suspense>
            <OpsNav items={NAV.map(([href, label]) => ({ href, label, count: counts[href] }))} />
          </Suspense>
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
