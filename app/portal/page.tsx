import { redirect } from "next/navigation";
import { userDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// The customer portal is Phase 4. This page only proves that a customer login reaches RLS-scoped data.
export default async function Portal() {
  const db = await userDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: cases } = await db.from("cases").select("id, title, status").order("created_at", { ascending: false }).limit(50);
  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1>Your cases</h1>
      <p className="mt-2 text-sm text-stone-500">The full customer portal is coming soon.</p>
      <ul className="mt-6 space-y-2 text-sm">
        {(cases ?? []).map((c) => (
          <li key={c.id}>{c.title} – {c.status.replaceAll("_", " ")}</li>
        ))}
        {!cases?.length && <li className="text-stone-500">No cases yet.</li>}
      </ul>
    </main>
  );
}
