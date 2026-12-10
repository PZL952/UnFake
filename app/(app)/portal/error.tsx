"use client";

import { Callout } from "@/components/app/ui";

/** Shown when a portal page fails to load. No internal details are shown to customers. */
export default function PortalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const en = typeof document !== "undefined" && document.cookie.includes("unfake_lang=en");
  return (
    <Callout
      tone="error"
      title={en ? "This page could not be loaded" : "Deze pagina kon niet worden geladen"}
      action={<button type="button" className="font-[560] underline" onClick={reset}>{en ? "Try again" : "Opnieuw proberen"}</button>}
    >
      {en ? "Try again in a moment. If it keeps happening, contact your Unfake specialist." : "Probeer het zo opnieuw. Blijft het gebeuren, neem dan contact op met je Unfake-specialist."}
    </Callout>
  );
}
