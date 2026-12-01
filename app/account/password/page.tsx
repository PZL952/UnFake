import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { Button, Notice } from "@/components/ui";
import { userDb } from "@/lib/supabase";
import { setPassword } from "./actions";

export const metadata = { title: "Wachtwoord instellen" };
export const dynamic = "force-dynamic";

export default async function Password({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const db = await userDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  return (
    <main className="mx-auto max-w-sm px-4 py-24">
      <Link href="/portal" aria-label="Unfake"><Logo tone="dark" className="text-3xl" /></Link>
      <h1 className="mt-6">Wachtwoord instellen</h1>
      <p className="mt-2 text-sm text-stone-600">Voor {data.user.email}</p>
      <form action={setPassword} className="mt-6 space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <label>
          Nieuw wachtwoord
          <input name="password" type="password" required minLength={10} autoComplete="new-password" />
        </label>
        <label>
          Nog een keer
          <input name="again" type="password" required minLength={10} autoComplete="new-password" />
        </label>
        <Button type="submit">Opslaan</Button>
      </form>
    </main>
  );
}
