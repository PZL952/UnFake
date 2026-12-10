import { Btn } from "@/components/app/ui";
import type { PortalDict } from "./i18n";

/**
 * The decision form for one proposed takedown. The evidence version travels with the form, so the database
 * refuses the decision if evidence or the proposed action changed after the customer opened the page.
 */
export function ApprovalForm({ action: decideCase, id, version, brand, back, t, canDecide }: { action: (f: FormData) => Promise<void>; id: string; version: string; brand: string; back: string; t: PortalDict; canDecide: boolean }) {
  if (!canDecide) return <p className="text-[13px] text-muted">{t.approvals.viewerNote}</p>;
  return (
    <div className="space-y-3">
      <form action={decideCase} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
        <input type="hidden" name="back" value={back} />
        <input type="hidden" name="decision" value="approved" />
        <label className="flex items-start gap-2.5 font-normal">
          <input type="checkbox" name="confirm" required className="mt-0.5 shrink-0" />
          <span className="text-[13px]">{t.approvals.confirm(brand)}</span>
        </label>
        <label>
          {t.approvals.comment}
          <textarea name="comment" rows={2} maxLength={2000} />
        </label>
        <Btn variant="primary">{t.approvals.approve}</Btn>
      </form>
      <details className="group rounded-lg border border-line">
        <summary className="cursor-pointer list-none px-3 py-2 text-[13px] font-[540] text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
          {t.approvals.reject} · {t.approvals.moreInfo} · {t.approvals.legitimate}
        </summary>
        <form action={decideCase} className="space-y-3 border-t border-line p-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="back" value={back} />
          <label>
            {t.approvals.commentNeeded}
            <textarea name="comment" rows={2} minLength={3} maxLength={2000} required />
          </label>
          <div className="flex flex-wrap gap-2">
            <Btn name="decision" value="info_requested">{t.approvals.moreInfo}</Btn>
            <Btn name="decision" value="legitimate_seller">{t.approvals.legitimate}</Btn>
            <Btn name="decision" value="rejected" variant="danger">{t.approvals.reject}</Btn>
          </div>
        </form>
      </details>
    </div>
  );
}
