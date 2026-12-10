import { notFound } from "next/navigation";
import { CompareSlider } from "@/components/app/CompareSlider";
import { IconDownload, IconLock } from "@/components/app/icons";
import { Btn, Callout, DefangedUrl, hostOf, KeyValues, Level, PageHeader, Panel, StatusDot, Stepper, Tag, Timeline } from "@/components/app/ui";
import { canDecide } from "@/lib/auth";
import { isPlatformUrl } from "@/lib/platformLink";
import { type CustomerCategory, caseRef, caseStage, platformOf, type RemovalBasis, STAGES } from "@/lib/threats";
import { authorizationValid } from "@/ops/caseFlow";
import { fetchReportImage, toDataUri } from "@/ops/reportImage";
import { ApprovalForm } from "@/portal/ApprovalForm";
import { portal } from "@/portal/context";
import { isRisk, riskLevel, statusTone } from "@/portal/view";
import { decideCase, sendMessage } from "../../actions";

export const metadata = { title: "Dreiging" };

export default async function ThreatDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; done?: string; sent?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { db, current, t, day, dayTime } = await portal();
  // The view only returns published cases of the user's own organizations; the org filter keeps the selection explicit.
  const { data: c } = await db.from("portal_cases").select("*").eq("id", id).eq("org_id", current.orgId).maybeSingle();
  if (!c?.id) notFound();
  const [{ data: events }, { data: evidence }, { data: findings }, { data: complaints }, { data: messages }, { data: auths }, { data: version }] = await Promise.all([
    db.from("portal_case_events").select("id, kind, to_status, customer_note, created_at").eq("case_id", id).order("created_at", { ascending: false }),
    db.from("portal_evidence").select("id, kind, file_name, content_type, sha256, captured_at, created_at, description, storage_path").eq("case_id", id).order("created_at"),
    db.from("portal_findings").select("id, url, registrable_domain, title, seller, price, currency, first_seen, last_seen, photo, domain, ad").eq("case_id", id).order("first_seen"),
    db.from("portal_complaints").select("id, channel, recipient, subject, body, status, submitted_at, external_reference").eq("case_id", id).order("created_at"),
    db.from("case_messages").select("id, author_kind, kind, body, created_at").eq("case_id", id).order("created_at"),
    db.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", c.brand_id ?? "").eq("org_id", current.orgId),
    db.rpc("case_evidence_version", { p_case: id }),
  ]);

  // Evidence files: short-lived signed download links (storage RLS only signs customer-visible files of this org).
  const links = new Map<string, string>();
  await Promise.all(
    (evidence ?? []).map(async (e) => {
      if (!e.storage_path || !e.id) return;
      const { data } = await db.storage.from("evidence").createSignedUrl(e.storage_path, 600, { download: e.file_name ?? true });
      if (data) links.set(e.id, data.signedUrl);
    }),
  );
  // Screenshot shown inline, re-encoded server-side (no active content from the suspect site reaches the browser).
  const shot = (evidence ?? []).find((e) => e.kind === "screenshot" && /^image\/(png|jpeg|webp)$/.test(e.content_type ?? ""));
  let shotUri: string | undefined;
  if (shot?.storage_path) {
    const { data: blob } = await db.storage.from("evidence").download(shot.storage_path);
    if (blob) shotUri = await toDataUri(new Uint8Array(await blob.arrayBuffer()), { width: 1100, maxHeightRatio: 1.1 });
  }
  const photoFinding = (findings ?? []).find((f) => (f.photo as { matched?: boolean } | null)?.matched);
  const photo = photoFinding?.photo as { officialImage?: string; bestImage?: string; verdict?: string } | undefined;
  const [officialImg, suspectImg] = photo?.officialImage && photo.bestImage ? await Promise.all([fetchReportImage([photo.officialImage]), fetchReportImage([photo.bestImage])]) : [undefined, undefined];

  const stage = caseStage(c.status ?? "", c.removal_basis);
  const platform = platformOf(c.target_url ?? "");
  const lead = findings?.[0];
  const dom = (lead?.domain ?? {}) as { registeredAt?: string; registrar?: string; ipCountry?: string };
  const authorized = (auths ?? []).some((a) => authorizationValid(a));
  const back = `/portal/threats/${id}`;
  const err = sp.error ? t.approvals.errors[sp.error] ?? t.approvals.errors.generic : undefined;

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/portal/threats", label: t.detail.back }]}
        title={c.title}
        meta={
          <>
            <StatusDot tone={statusTone(c.status)}>{t.status[c.status ?? ""] ?? c.status}</StatusDot>
            {c.category && <Tag>{t.category[c.category as CustomerCategory]}</Tag>}
            <span className="num">{caseRef(id)}</span>
            <span>{c.brand_name}</span>
          </>
        }
      />
      <div className="space-y-6">
        {err && <Callout tone="error">{err}</Callout>}
        {sp.done && <Callout tone="ok">{t.approvals.done[sp.done] ?? ""}</Callout>}
        {sp.sent && <Callout tone="ok">{t.detail.messageSent}</Callout>}

        <Panel>
          <Stepper steps={STAGES.map((s) => t.stage[s])} current={stage.step} off={stage.side ? t.sideNote[stage.side] : c.removal_basis ? t.removal[c.removal_basis as RemovalBasis] : undefined} />
        </Panel>

        {c.status === "awaiting_approval" && (
          <Panel title={t.approvals.title} id="approve" className="border-ink/25">
            <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
              <KeyValues rows={[
                [t.approvals.target, <DefangedUrl key="t" url={c.target_url ?? ""} />],
                [t.approvals.action, c.proposed_action || t.approvals.defaultAction(t.approvals.channel[c.channel ?? "other"] ?? t.approvals.channel.other ?? "")],
                [t.approvals.reason, c.summary],
                [t.approvals.evidence, t.threats.evidenceCount(c.evidence_count ?? 0)],
                [t.approvals.scope, t.approvals.scopeText],
              ]} />
              <div className="space-y-3">
                {!authorized && <Callout tone="attention">{t.approvals.noAuth}</Callout>}
                {version && <ApprovalForm action={decideCase} id={id} version={version} brand={c.brand_name ?? ""} back={back} t={t} canDecide={canDecide(current.role)} />}
                <p className="text-[12px] text-subtle">{t.approvals.authNote}</p>
              </div>
            </div>
          </Panel>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0 space-y-6">
            <Panel title={t.detail.summary}>
              <div className="space-y-4">
                {c.summary && (
                  <div>
                    <p className="mb-1 text-[12.5px] font-[560] text-muted">{t.detail.why}</p>
                    <p className="text-[14px] leading-relaxed whitespace-pre-line">{c.summary}</p>
                  </div>
                )}
                {c.recommended_action && (
                  <div className="rounded-lg bg-canvas px-3 py-2.5">
                    <p className="text-[12.5px] font-[560] text-muted">{t.detail.recommended}</p>
                    <p className="mt-0.5 text-[13.5px]">{c.recommended_action}</p>
                  </div>
                )}
                <div className="rounded-lg border border-dashed border-line-strong px-3 py-2.5">
                  <p className="text-[12.5px] font-[560] text-muted">{t.detail.uncertain}</p>
                  <p className="mt-0.5 text-[13px] text-muted">{t.detail.uncertainBody}</p>
                </div>
              </div>
            </Panel>

            <Panel title={t.detail.screenshot} description={t.detail.screenshotNote}>
              {shotUri ? (
                <figure>
                  {/* biome-ignore lint/performance/noImgElement: server re-encoded data URI */}
                  <img src={shotUri} alt={t.detail.screenshot} className="w-full rounded-lg ring-1 ring-line" />
                  <figcaption className="mt-2 flex items-center gap-1.5 text-[12px] text-muted"><IconLock className="size-3.5" /> {day(shot?.captured_at ?? shot?.created_at)} · SHA-256 <span className="mono">{shot?.sha256?.slice(0, 12)}…</span></figcaption>
                </figure>
              ) : (
                <p className="text-[13px] text-muted">{t.detail.noScreenshot}</p>
              )}
            </Panel>

            {officialImg && suspectImg && (
              <Panel title={t.detail.compare} description={t.detail.compareNote}>
                <CompareSlider left={officialImg} right={suspectImg} leftLabel={t.detail.official} rightLabel={t.detail.suspect} zoomLabel="Zoom" />
                {photo?.verdict && t.detail.photoVerdict[photo.verdict] && <p className="mt-3 text-[13px]">{t.detail.photoVerdict[photo.verdict]}</p>}
              </Panel>
            )}

            <Panel title={t.detail.evidence} flush>
              {evidence?.length ? (
                <table className="tbl-flush">
                  <thead><tr><th>{t.detail.evidenceCols.file}</th><th className="hidden sm:table-cell">{t.detail.evidenceCols.kind}</th><th>{t.detail.evidenceCols.captured}</th><th className="hidden md:table-cell">{t.detail.evidenceCols.hash}</th><th /></tr></thead>
                  <tbody>
                    {evidence.map((e) => (
                      <tr key={e.id}>
                        <td>{e.file_name}{e.description && <div className="text-[12px] text-muted">{e.description}</div>}</td>
                        <td className="hidden sm:table-cell">{t.detail.evidenceKind[e.kind ?? "other"] ?? e.kind}</td>
                        <td className="num whitespace-nowrap">{day(e.captured_at ?? e.created_at)}</td>
                        <td className="mono hidden md:table-cell" title={e.sha256 ?? ""}>{e.sha256?.slice(0, 16)}…</td>
                        <td className="text-right">{e.id && links.has(e.id) ? <a className="inline-flex items-center gap-1 text-[12.5px] font-[540] hover:underline" href={links.get(e.id)}><IconDownload className="size-3.5" />{t.detail.download}</a> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="px-4 py-5 text-[13px] text-muted">{t.detail.noEvidence}</p>
              )}
            </Panel>

            {(complaints ?? []).map((cp) => (
              <Panel key={cp.id} title={cp.status === "submitted" ? t.detail.complaintSent : t.detail.complaintPlanned} description={`${t.detail.to}: ${cp.recipient}${cp.submitted_at ? ` · ${day(cp.submitted_at)}` : ""}${cp.external_reference ? ` · ${t.detail.ref} ${cp.external_reference}` : ""}`}>
                <p className="text-[13px] font-[560]">{cp.subject}</p>
                <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-canvas p-3 font-sans text-[12.5px] whitespace-pre-wrap">{cp.body}</pre>
              </Panel>
            ))}

            <Panel title={t.detail.messages}>
              <div className="space-y-3">
                {(messages ?? []).length ? (
                  <ul className="space-y-3">
                    {(messages ?? []).map((m) => (
                      <li key={m.id} className={m.author_kind === "customer" ? "ml-8 rounded-lg bg-canvas px-3 py-2" : "mr-8 rounded-lg border border-line px-3 py-2"}>
                        <p className="text-[12px] text-muted">{m.author_kind === "customer" ? current.orgName : t.common.unfakeTeam} · {dayTime(m.created_at)}</p>
                        <p className="mt-0.5 text-[13px] whitespace-pre-line">{m.body}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[13px] text-muted">{t.detail.messagesEmpty}</p>
                )}
                <form action={sendMessage} className="space-y-2">
                  <input type="hidden" name="case_id" value={id} />
                  <input type="hidden" name="back" value={back} />
                  <label className="sr-only" htmlFor="msg">{t.detail.messagePlaceholder}</label>
                  <textarea id="msg" name="body" rows={2} required maxLength={4000} placeholder={t.detail.messagePlaceholder} />
                  <Btn>{t.common.send}</Btn>
                </form>
              </div>
            </Panel>
          </div>

          <div className="min-w-0 space-y-6">
            <Panel title={t.detail.observed} description={t.detail.observedNote}>
              <KeyValues rows={[
                [t.detail.target, <span key="u"><DefangedUrl url={c.target_url ?? ""} />{!isPlatformUrl(c.target_url ?? "") && <span className="block text-[11.5px] text-subtle">{t.common.notClickable}</span>}</span>],
                [t.detail.platform, platform.kind === "website" ? hostOf(c.target_url ?? "") : platform.name],
                [t.detail.seller, lead?.seller],
                [t.detail.registered, dom.registeredAt ? day(dom.registeredAt) : undefined],
                [t.detail.registrar, dom.registrar],
                [t.detail.hosting, dom.ipCountry],
                [t.detail.firstSeen, day(c.first_seen ?? c.published_at)],
                [t.detail.published, day(c.published_at)],
              ]} />
            </Panel>
            <Panel title={t.detail.assessment}>
              <KeyValues rows={[
                [t.detail.category, c.category ? t.category[c.category as CustomerCategory] : undefined],
                [t.detail.risk, isRisk(c.risk_level) ? <Level key="r" level={riskLevel(c.risk_level)} label={t.risk[c.risk_level]} /> : undefined],
                [t.detail.specialist, c.specialist ?? t.common.unfakeTeam],
                [t.detail.reference, <span key="ref" className="num">{caseRef(id)}</span>],
              ]} />
            </Panel>
            <Panel title={t.detail.timeline}>
              <Timeline
                fmt={day}
                empty={t.detail.timelineEmpty}
                items={(events ?? []).map((e) => ({
                  key: String(e.id),
                  at: e.created_at ?? "",
                  tone: e.kind === "status_change" ? statusTone(e.to_status) : "muted",
                  title: e.kind === "status_change" ? t.status[e.to_status ?? ""] ?? e.to_status : t.detail.event[e.kind ?? ""] ?? e.kind,
                  body: e.customer_note,
                }))}
              />
            </Panel>
            {(findings ?? []).length > 1 && (
              <Panel title={t.detail.related} flush>
                <ul className="divide-y divide-line">
                  {(findings ?? []).map((f) => (
                    <li key={f.id} className="px-4 py-2.5 text-[13px]">
                      <DefangedUrl url={f.url ?? ""} />
                      <p className="text-[12px] text-muted">{[f.title?.slice(0, 80), day(f.last_seen)].filter(Boolean).join(" · ")}</p>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
