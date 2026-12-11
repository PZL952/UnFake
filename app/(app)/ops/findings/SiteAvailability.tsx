import { OpsUrl, StatusDot, type Tone } from "@/components/app/ui";
import { PendingButton } from "@/components/PendingButton";
import { Card, fmtDate } from "@/components/ui";
import type { Json } from "@/lib/database.types";
import { isWebsiteFinding, SITE_STATUS_LABEL, type SiteStatus, siteCheckOf } from "@/ops/siteAvailability";
import { recheckWebsites } from "../actions";

export const SITE_TONE: Record<SiteStatus, Tone> = {
  live_webshop: "alert",
  live_website: "info",
  offline: "muted",
  blocked: "warn",
  parked: "muted",
  suspended: "muted",
  redirected: "neutral",
  unknown: "warn",
};

/** Compact status for the queue: status, plus a warning mark when it could not be verified. */
export function SiteStatusTag({ status, check }: { status?: string | null; check?: Json | null }) {
  const c = siteCheckOf(check);
  if (!status || !c) return <span className="text-[11.5px] text-subtle">not checked</span>;
  const s = status as SiteStatus;
  return (
    <span title={`${c.reasons.join("; ")}${c.warning ? ` · ${c.warning}` : ""} · checked ${c.checkedAt.slice(0, 16).replace("T", " ")} UTC`}>
      <StatusDot tone={SITE_TONE[s] ?? "warn"}>
        {SITE_STATUS_LABEL[s] ?? s}
        {c.warning ? " ⚠" : ""}
      </StatusDot>
    </span>
  );
}

/** Website availability card in the finding workspace, with the "Recheck website" button. */
export function SiteAvailabilityCard({ f, back }: { f: { id: string; url: string; site_status?: string | null; site_check?: Json | null }; back: string }) {
  if (!isWebsiteFinding(f.url)) return null;
  const c = siteCheckOf(f.site_check);
  const s = (f.site_status ?? c?.status) as SiteStatus | undefined;
  return (
    <Card title="Website availability">
      {c && s ? (
        <div className="space-y-2 text-sm">
          <StatusDot tone={SITE_TONE[s] ?? "warn"}><span className="font-[560] text-ink">{SITE_STATUS_LABEL[s] ?? s}</span></StatusDot>
          {c.warning && <p className="rounded-md border border-[#ecd9a6] bg-[#fdf9ee] px-3 py-2 text-[13px] text-[#7a4b00]">⚠ {c.warning}</p>}
          <dl className="grid grid-cols-[10rem_1fr] gap-x-3 gap-y-1">
            <dt className="text-stone-500">Last check</dt>
            <dd>{fmtDate(c.checkedAt)}{c.automatic ? " (automatic)" : ""} · {c.attempts} attempt{c.attempts === 1 ? "" : "s"}</dd>
            {c.verifiedAt && c.verifiedAt !== c.checkedAt && (
              <>
                <dt className="text-stone-500">Status verified</dt>
                <dd>{fmtDate(c.verifiedAt)}</dd>
              </>
            )}
            <dt className="text-stone-500">HTTP status</dt>
            <dd>{c.httpStatus ?? "none (no answer)"}</dd>
            <dt className="text-stone-500">Final URL</dt>
            <dd className="break-words">{c.finalUrl ? <OpsUrl url={c.finalUrl} /> : "unknown"}</dd>
            <dt className="text-stone-500">Why</dt>
            <dd>{c.reasons.join("; ")}</dd>
            {c.history?.length ? (
              <>
                <dt className="text-stone-500">Earlier</dt>
                <dd className="text-[12.5px] text-muted">{c.history.slice(0, 5).map((h) => `${h.at.slice(0, 10)} ${SITE_STATUS_LABEL[h.status] ?? h.status}`).join(" · ")}</dd>
              </>
            ) : null}
          </dl>
        </div>
      ) : (
        <p className="text-sm text-muted">Not checked yet. Open website findings are checked automatically every 24 hours.</p>
      )}
      <form action={recheckWebsites} className="mt-3">
        <input type="hidden" name="id" value={f.id} />
        <input type="hidden" name="back" value={back} />
        <PendingButton variant="secondary" pendingText="Checking… (up to a minute)">Recheck website</PendingButton>
      </form>
      <p className="mt-2 text-xs text-stone-500">
        Availability only: separate from the assessment, the evidence and your review. 403, 429, bot checks and single timeouts never count as offline.
        Offline is not a takedown result and never closes a case.
      </p>
    </Card>
  );
}
