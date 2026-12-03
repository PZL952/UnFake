import Link from "next/link";
import { Button, Card, fmtDate, Notice, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { convertScanRequest, deleteScanRequest, setScanRequestStatus } from "../actions";

export const metadata = { title: "Scan requests" };

const FILTERS = [
  ["open", "Open"],
  ["converted", "Converted"],
  ["closed", "Rejected / spam"],
] as const;

export default async function Requests({ searchParams }: { searchParams: Promise<{ show?: string; error?: string }> }) {
  const { show = "open", error } = await searchParams;
  const { db } = await requireStaff();
  const statuses = show === "converted" ? ["converted"] : show === "closed" ? ["rejected", "spam"] : ["new", "contacted"];
  const { data: rows } = await db.from("scan_requests").select("*").in("status", statuses).order("created_at", { ascending: false }).limit(200);
  return (
    <>
      <div className="flex items-center justify-between">
        <h1>Free scan requests</h1>
        <nav className="flex gap-4 text-sm">
          {FILTERS.map(([k, label]) => (
            <Link key={k} href={`/ops/requests?show=${k}`} className={k === show ? "font-semibold text-stone-900" : "text-stone-500 hover:text-stone-900"}>{label}</Link>
          ))}
        </nav>
      </div>
      <p className="text-sm text-stone-500">From the public form. A request never starts a scan: convert it to a prospect, add a brand, then run a scan yourself.</p>
      {error && <Notice tone="red">{error}</Notice>}
      <Card>
        <table>
          <thead>
            <tr><th>Received</th><th>Company</th><th>Website</th><th>Contact</th><th>Message</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs text-stone-500">{fmtDate(r.created_at)}</td>
                <td className="font-medium">{r.company}</td>
                <td className="mono">{r.website.replace("https://", "")}</td>
                <td className="text-xs">{r.contact_name && <div>{r.contact_name}</div>}<div>{r.email}</div></td>
                <td className="max-w-xs text-xs whitespace-pre-wrap text-stone-600">{r.message}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="whitespace-nowrap">
                  {r.org_id ? (
                    <Link className="link text-sm" href={`/ops/orgs/${r.org_id}`}>Open prospect</Link>
                  ) : (
                    <div className="flex flex-col items-start gap-1">
                      <form action={convertScanRequest}>
                        <input type="hidden" name="id" value={r.id} />
                        <Button type="submit">Convert to prospect</Button>
                      </form>
                      <form action={setScanRequestStatus} className="flex gap-1">
                        <input type="hidden" name="id" value={r.id} />
                        <select name="status" defaultValue={r.status} className="!mt-0 !w-auto !py-0.5 text-xs">
                          <option value="new">new</option>
                          <option value="contacted">contacted</option>
                          <option value="rejected">rejected</option>
                          <option value="spam">spam</option>
                        </select>
                        <Button type="submit" variant="secondary">Set</Button>
                      </form>
                      <form action={deleteScanRequest}>
                        <input type="hidden" name="id" value={r.id} />
                        <button type="submit" className="text-xs text-red-700 hover:underline">Delete request</button>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={7} className="text-stone-500">Nothing here.</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}
