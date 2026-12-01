import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Button, Notice } from "@/components/ui";
import { requestPasswordReset } from "../actions";

export const metadata = { title: "Wachtwoord vergeten" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-24">
      <Link href="/" aria-label="Unfake"><Logo tone="dark" className="text-3xl" /></Link>
      <h1 className="mt-6">Wachtwoord vergeten</h1>
      {sent ? (
        <Notice tone="green">Als er een account bij dit e-mailadres hoort, hebben we een link gestuurd om een nieuw wachtwoord in te stellen.</Notice>
      ) : (
        <form action={requestPasswordReset} className="mt-6 space-y-4">
          <label>
            E-mailadres
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <Button type="submit">Stuur link</Button>
        </form>
      )}
      <Link href="/login" className="link mt-6 inline-block text-sm">Terug naar inloggen</Link>
    </main>
  );
}
