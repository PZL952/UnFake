"use client";
import { IconDownload } from "./icons";
import { btnClass } from "./ui";

/** Opens the browser's print dialog (save as PDF). The report page has a print stylesheet. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={`${btnClass("primary")} no-print`}>
      <IconDownload /> {label}
    </button>
  );
}
