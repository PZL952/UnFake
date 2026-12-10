"use client";

import { Callout } from "@/components/app/ui";

export default function OpsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Callout tone="error" title="This page failed to load" action={<button type="button" className="font-[560] underline" onClick={reset}>Try again</button>}>
      {error.message}{error.digest ? ` (digest ${error.digest})` : ""}
    </Callout>
  );
}
