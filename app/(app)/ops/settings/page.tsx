import { Btn, Callout, PageHeader, Panel, Tag } from "@/components/app/ui";
import { requireStaff } from "@/lib/auth";
import { updateStaffProfile } from "../actions";

export const metadata = { title: "Settings" };

/** Staff profile (shown to customers as their contact) and the staff list. */
export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const sp = await searchParams;
  const { db, user } = await requireStaff();
  const { data: staff } = await db.from("staff").select("user_id, role, display_name, title, contact_email, phone").order("created_at");
  const me = (staff ?? []).find((s) => s.user_id === user.id);
  return (
    <>
      <PageHeader title="Settings" description="Your profile is what customers see as their protection team contact. Only real people with a profile are shown; nothing is invented." />
      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Your profile" className="lg:col-span-3">
          {sp.saved && <div className="mb-3"><Callout tone="ok">Saved.</Callout></div>}
          {sp.error && <div className="mb-3"><Callout tone="error">{sp.error}</Callout></div>}
          <form action={updateStaffProfile} className="grid gap-3 sm:grid-cols-2">
            <label>Name<input name="display_name" defaultValue={me?.display_name ?? ""} maxLength={120} /></label>
            <label>Title<input name="title" defaultValue={me?.title ?? ""} maxLength={120} placeholder="e.g. Brand protection specialist" /></label>
            <label>Contact email (shown to customers)<input name="contact_email" type="email" defaultValue={me?.contact_email ?? ""} maxLength={320} /></label>
            <label>Phone (optional)<input name="phone" defaultValue={me?.phone ?? ""} maxLength={40} /></label>
            <div className="sm:col-span-2"><Btn variant="primary">Save profile</Btn></div>
          </form>
          <p className="mt-3 text-[12px] text-muted">Signed in as {user.email}. Your role ({me?.role}) can only be changed in the database.</p>
        </Panel>
        <Panel title="Staff" className="lg:col-span-2" flush>
          <ul className="divide-y divide-line">
            {(staff ?? []).map((s) => (
              <li key={s.user_id} className="flex items-center gap-2 px-4 py-2.5 text-[13px]">
                <span className="font-[540]">{s.display_name ?? "No profile yet"}</span>
                {s.title && <span className="text-muted">{s.title}</span>}
                <Tag className="ml-auto">{s.role}</Tag>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
