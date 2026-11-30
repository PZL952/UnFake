import Link from "next/link";

// Placeholder. The marketing site and free brand scan form are Phase 4.
export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-24">
      <p className="text-sm font-medium text-brand">Unfake</p>
      <h1 className="mt-2 text-4xl">Protect what&apos;s real.</h1>
      <p className="mt-4 text-stone-600">
        Managed brand protection for e-commerce brands in the Netherlands and Belgium: we find fake webshops, counterfeit listings and
        impersonation, and our team handles the takedowns with your approval.
      </p>
      <p className="mt-8 text-sm text-stone-500">
        <Link className="link" href="/login">Sign in</Link>
      </p>
    </main>
  );
}
