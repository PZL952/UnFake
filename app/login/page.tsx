import { Button, Notice } from "@/components/ui";
import { signIn } from "./actions";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto max-w-sm px-4 py-24">
      <h1>Sign in</h1>
      <form action={signIn} className="mt-6 space-y-4">
        {error && <Notice tone="red">{error === "not-staff" ? "This account has no operator access." : "Wrong email or password."}</Notice>}
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input name="password" type="password" required autoComplete="current-password" />
        </label>
        <Button type="submit">Sign in</Button>
      </form>
    </main>
  );
}
