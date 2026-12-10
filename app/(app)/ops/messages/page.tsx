import Link from "next/link";
import { IconMessage } from "@/components/app/icons";
import { Btn, EmptyState, PageHeader, Panel, Segmented, Tag } from "@/components/app/ui";
import { requireStaff } from "@/lib/auth";
import { caseRef } from "@/lib/threats";
import { markMessageHandled, replyToCustomer } from "../actions";

export const metadata = { title: "Customer messages" };

const KIND: Record<string, string> = { message: "Message", info_request: "More information requested", investigation_request: "Investigation request", asset_change: "Brand data change", update: "Update" };

/** Everything customers wrote from the portal. Answering closes the thread's open messages. */
export default async function Messages({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { all } = await searchParams;
  const { db } = await requireStaff();
  let q = db.from("case_messages").select("id, org_id, case_id, kind, body, created_at, handled_at, organizations(name)").eq("author_kind", "customer").order("created_at", { ascending: false }).limit(200);
  if (!all) q = q.is("handled_at", null);
  const { data: rows } = await q;
  return (
    <>
      <PageHeader
        title="Customer messages"
        description="Questions, investigation requests and brand-data changes from the portal. Reply from here or on the case."
        actions={<Segmented label="Show" active={all ? "all" : "open"} items={[{ key: "open", label: "Unanswered", href: "/ops/messages" }, { key: "all", label: "All", href: "/ops/messages?all=1" }]} />}
      />
      <Panel flush>
        {rows?.length ? (
          <ul className="divide-y divide-line">
            {rows.map((m) => (
              <li key={m.id} className="grid gap-3 px-4 py-3.5 lg:grid-cols-[1fr_22rem]">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                    <Link className="font-[560] text-ink hover:underline" href={`/ops/orgs/${m.org_id}`}>{m.organizations?.name}</Link>
                    <Tag>{KIND[m.kind] ?? m.kind}</Tag>
                    {m.case_id && <Link className="num hover:underline" href={`/ops/cases/${m.case_id}`}>{caseRef(m.case_id)}</Link>}
                    <span>{new Date(m.created_at).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    {m.handled_at && <span>answered</span>}
                  </p>
                  <p className="mt-1 text-[13px] whitespace-pre-line">{m.body}</p>
                </div>
                {!m.handled_at && (
                  <div className="space-y-1.5">
                    <form action={replyToCustomer} className="space-y-1.5">
                      <input type="hidden" name="org_id" value={m.org_id} />
                      {m.case_id && <input type="hidden" name="case_id" value={m.case_id} />}
                      <input type="hidden" name="back" value="/ops/messages" />
                      <textarea name="body" rows={2} required placeholder="Reply (customer sees it)" className="text-[12.5px]" />
                      <Btn size="sm" variant="primary">Reply</Btn>
                    </form>
                    <form action={markMessageHandled}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="back" value="/ops/messages" />
                      <Btn size="sm" variant="ghost">Mark handled without reply</Btn>
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<IconMessage />} title={all ? "No messages yet" : "Nothing unanswered"} />
        )}
      </Panel>
    </>
  );
}
