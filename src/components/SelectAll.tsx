"use client";

/** Checkbox that ticks every checkbox named `name` that belongs to form `form` (optionally only inside `scope`). */
export function SelectAll({ form, name = "id", scope, label = "Select all" }: { form: string; name?: string; scope?: string; label?: string }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={label}
      onChange={(e) => {
        const root = scope ? document.getElementById(scope) : document;
        for (const el of root?.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"][form="${form}"]`) ?? []) el.checked = e.currentTarget.checked;
      }}
    />
  );
}
