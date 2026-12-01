"use client";
import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "./ui";

/** Submit button that shows it is working while its form's server action runs (some take minutes). */
export function PendingButton({ pendingText, children, ...p }: ComponentProps<typeof Button> & { pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <Button {...p} type="submit" disabled={pending || p.disabled} aria-busy={pending}>
      {pending ? pendingText : children}
    </Button>
  );
}
