import Link from "next/link";
import { Card } from "@/components/ui";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Overview" };

export default async function Overview() {
  const { db } = await requireStaff();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact" as const, head: true };
  const [requests, prospects, customers, queue, openCases, awaiting, running] = await Promise.all([
    count(db.from("scan_requests").select("id", head).eq("status", "new")),
    count(db.from("organizations").select("id", head).eq("stage", "prospect")),
    count(db.from("organizations").select("id", head).eq("stage", "customer")),
    count(db.from("findings").select("id", head).eq("review_status", "new").gte("score", 30)),
    count(db.from("cases").select("id", head).not("status", "in", "(closed,removed)")),
    count(db.from("cases").select("id", head).eq("status", "awaiting_approval")),
    count(db.from("scans").select("id", head).in("status", ["queued", "running"])),
  ]);
  const tiles = [
    ["New free scan requests", requests, "/ops/requests"],
    ["Prospects", prospects, "/ops/orgs?stage=prospect"],
    ["Customers", customers, "/ops/orgs?stage=customer"],
    ["To review (score ≥ 30)", queue, "/ops/findings"],
    ["Open cases", openCases, "/ops/cases"],
    ["Awaiting customer approval", awaiting, "/ops/cases?status=awaiting_approval"],
    ["Scans queued / running", running, "/ops/scans"],
  ] as const;
  return (
    <>
      <h1>Overview</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {tiles.map(([label, n, href]) => (
          <Link key={label} href={href}>
            <Card className="hover:border-brand">
              <p className="text-sm text-stone-500">{label}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{n}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
