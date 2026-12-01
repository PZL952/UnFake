import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Button, Notice } from "@/components/ui";
import { signIn } from "./actions";

export const metadata = { title: "Inloggen" };

const ERRORS: Record<string, string> = {
  invalid: "E-mailadres of wachtwoord klopt niet.",
  "not-staff": "Dit account heeft geen toegang tot de ops-omgeving.",
  "no-access": "Dit account is nog niet aan een organisatie gekoppeld. Neem contact met ons op.",
  link: "De link is verlopen of al gebruikt. Vraag een nieuwe aan.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; reset?: string }> }) {
  const { error, reset } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-24">
      <Link href="/" aria-label="Unfake"><Logo tone="dark" className="text-3xl" /></Link>
      <h1 className="mt-6">Inloggen</h1>
      <form action={signIn} className="mt-6 space-y-4">
        {error && <Notice tone="red">{ERRORS[error] ?? ERRORS.invalid}</Notice>}
        {reset && <Notice tone="green">Je wachtwoord is gewijzigd. Log in met je nieuwe wachtwoord.</Notice>}
        <label>
          E-mailadres
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Wachtwoord
          <input name="password" type="password" required autoComplete="current-password" />
        </label>
        <div className="flex items-center justify-between">
          <Button type="submit">Inloggen</Button>
          <Link href="/login/reset" className="link text-sm">Wachtwoord vergeten?</Link>
        </div>
      </form>
    </main>
  );
}
