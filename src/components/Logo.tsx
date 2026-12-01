const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** Wordmark: "unfake" with the mint dot. `tone` is the color of the letters. */
export function Logo({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  return (
    <span className={cx("font-bold tracking-tight", tone === "light" ? "text-white" : "text-stone-900", className)}>
      unfake<span className={tone === "light" ? "text-mint" : "text-brand"}>.</span>
    </span>
  );
}
