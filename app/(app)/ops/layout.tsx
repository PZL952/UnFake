import { IconAds, IconAudit, IconCase, IconCost, IconCustomers, IconInbox, IconMessage, IconOverview, IconProspect, IconQueue, IconScan, IconSettings, IconTakedown } from "@/components/app/icons";
import { type NavGroup, Shell } from "@/components/app/Shell";
import { requireStaff } from "@/lib/auth";
import { queueGroupKey } from "@/lib/threats";
import { signOut } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function OpsLayout({ children }: { children: React.ReactNode }) {
  const { db, user } = await requireStaff();
  const head = { count: "exact" as const, head: true };
  const today = new Date().toISOString().slice(0, 10);
  const [{ count: requests }, { data: review }, { count: messages }, { data: toSubmit }, { count: followUps }, { count: activeScans }] = await Promise.all([
    db.from("scan_requests").select("id", head).eq("status", "new"),
    // Counted per group (domain, or seller/listing on platforms), like the queue.
    db.from("findings").select("brand_id, registrable_domain, url, facts->seller").eq("review_status", "new").gte("score", 30).limit(5000),
    db.from("case_messages").select("id", head).eq("author_kind", "customer").is("handled_at", null),
    db.from("cases").select("id").eq("status", "approved").limit(500),
    db.from("complaints").select("id", head).eq("status", "submitted").lte("follow_up_at", today).in("outcome", ["pending", "acknowledged", "more_info"]),
    db.from("scans").select("id", head).in("status", ["queued", "running"]),
  ]);
  const queue = new Set((review ?? []).map((f) => queueGroupKey({ ...f, facts: { seller: f.seller as string | undefined } }))).size;
  const groups: NavGroup[] = [
    {
      label: "Workspace",
      items: [
        { href: "/ops", label: "Overview", icon: <IconOverview />, exact: true },
        { href: "/ops/findings", label: "Review queue", icon: <IconQueue />, count: queue },
        { href: "/ops/cases", label: "Cases", icon: <IconCase /> },
        { href: "/ops/takedowns", label: "Takedowns", icon: <IconTakedown />, count: (toSubmit?.length ?? 0) + (followUps ?? 0) },
        { href: "/ops/messages", label: "Customer messages", icon: <IconMessage />, count: messages ?? 0 },
      ],
    },
    {
      label: "Customers",
      items: [
        { href: "/ops/orgs?stage=customer", label: "Customers", icon: <IconCustomers />, match: [] },
        { href: "/ops/orgs?stage=prospect", label: "Prospects", icon: <IconProspect /> },
        { href: "/ops/requests", label: "Scan requests", icon: <IconInbox />, count: requests ?? 0 },
      ],
    },
    {
      label: "Intelligence",
      items: [
        { href: "/ops/scans", label: "Scans", icon: <IconScan />, count: activeScans ?? 0 },
        { href: "/ops/meta", label: "Meta ads", icon: <IconAds /> },
        { href: "/ops/google-ads", label: "Google ads", icon: <IconAds /> },
        { href: "/ops/ct", label: "CT monitor", icon: <IconScan /> },
      ],
    },
    {
      label: "System",
      items: [
        { href: "/ops/costs", label: "API usage & costs", icon: <IconCost /> },
        { href: "/ops/audit", label: "Audit log", icon: <IconAudit /> },
        { href: "/ops/settings", label: "Settings", icon: <IconSettings /> },
      ],
    },
  ];
  const footer = (
    <form action={signOut} className="flex items-center justify-between gap-2 px-2.5 text-[12.5px] text-muted">
      <span className="truncate" title={user.email ?? ""}>{user.email}</span>
      <button type="submit" className="shrink-0 hover:text-ink">Sign out</button>
    </form>
  );
  return (
    <Shell groups={groups} home="/ops" suffix="ops" footer={footer} density="dense">
      {children}
    </Shell>
  );
}
