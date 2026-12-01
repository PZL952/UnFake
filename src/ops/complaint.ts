/**
 * Deterministic complaint drafts (no AI). The operator edits, sends by hand from their own mailbox/form,
 * then records the submission. Nothing here sends anything.
 */
export interface ComplaintInput {
  channel: "registrar" | "host" | "marketplace" | "platform" | "other";
  brandName: string;
  rightsHolder: string; // organization name
  ipRights?: string | null;
  targetUrl: string;
  domain?: { registeredAt?: string; registrar?: string; ipNetwork?: string };
  observations: string[]; // observed facts, not conclusions
  evidence: { fileName: string; sha256: string; capturedAt?: string | null }[];
  authorization: { signatoryName: string; validFrom: string };
  senderName: string;
}

export function draftComplaint(i: ComplaintInput): { subject: string; body: string } {
  const host = (() => {
    try {
      return new URL(i.targetUrl).hostname;
    } catch {
      return i.targetUrl;
    }
  })();
  const subject =
    i.channel === "registrar" || i.channel === "host"
      ? `Abuse report: ${host} infringes ${i.brandName} rights`
      : `Notice of infringement: ${i.brandName} – ${host}`;
  const lines = [
    "Dear abuse team,",
    "",
    `We act on behalf of ${i.rightsHolder}, owner of the ${i.brandName} brand${i.ipRights ? ` (${i.ipRights})` : ""}, under a written authorization signed by ${i.authorization.signatoryName} on ${i.authorization.validFrom}.`,
    "",
    `We report the following content: ${i.targetUrl}`,
    "",
    "Observed facts:",
    ...i.observations.map((o) => `- ${o}`),
    ...(i.domain?.registeredAt ? [`- Domain registered on ${i.domain.registeredAt.slice(0, 10)}${i.domain.registrar ? ` via ${i.domain.registrar}` : ""}`] : []),
    ...(i.domain?.ipNetwork ? [`- Hosted on network: ${i.domain.ipNetwork}`] : []),
    "",
    "Evidence (available on request; SHA-256 hashes for integrity):",
    ...(i.evidence.length ? i.evidence.map((e) => `- ${e.fileName}${e.capturedAt ? `, captured ${e.capturedAt.slice(0, 16).replace("T", " ")} UTC` : ""}, sha256 ${e.sha256.slice(0, 16)}…`) : ["- (none attached yet)"]),
    "",
    i.channel === "marketplace" || i.channel === "platform"
      ? "We request removal of this listing under your intellectual property policy."
      : "We request that you take appropriate action under your acceptable use policy, such as suspending the service.",
    "",
    "We have a good-faith belief that the use described above is not authorized by the rights holder, its agent, or the law. The information in this notice is accurate to the best of our knowledge.",
    "",
    "Kind regards,",
    i.senderName,
    `Unfake – on behalf of ${i.rightsHolder}`,
  ];
  return { subject, body: lines.join("\n") };
}

/** Plain-language observations derived from stored facts (no inference beyond what was observed). */
export function observationsFromFacts(f: {
  page?: { title?: string; brandMentions?: number; shopSignals?: string[]; discountSignals?: string[]; finalUrl?: string; httpStatus?: number };
  inspectedAt?: string;
}): string[] {
  const out: string[] = [];
  const p = f.page;
  if (!p) return out;
  const when = f.inspectedAt ? ` (checked ${f.inspectedAt.slice(0, 16).replace("T", " ")} UTC)` : "";
  if (p.title) out.push(`The page title reads "${p.title.slice(0, 160)}"${when}`);
  if (p.brandMentions) out.push(`The brand name appears ${p.brandMentions} times on the page`);
  if (p.shopSignals?.length) out.push("The site operates a web shop (shopping cart / checkout present)");
  if (p.discountSignals?.length) out.push("The site advertises sale/outlet discounts on the brand");
  return out;
}

/** Abuse contacts found in a finding's domain facts (RDAP role mailboxes and known abuse forms). */
export interface AbuseContacts {
  registrar?: string;
  registrarAbuseEmail?: string;
  ipNetwork?: string;
  hostAbuseEmail?: string;
  hostAbuseForm?: string;
}

/** Recipient suggestion for a complaint channel; undefined when no contact is known for it. */
export function suggestedRecipient(channel: ComplaintInput["channel"], d: AbuseContacts | undefined): string | undefined {
  if (channel === "registrar") return d?.registrarAbuseEmail;
  if (channel === "host") return d?.hostAbuseForm ?? d?.hostAbuseEmail;
  return undefined;
}

/** All known contacts, labelled, for the operator to pick from. */
export function abuseContactOptions(d: AbuseContacts | undefined): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  if (d?.registrarAbuseEmail) out.push({ label: `registrar${d.registrar ? ` (${d.registrar})` : ""}`, value: d.registrarAbuseEmail });
  if (d?.hostAbuseForm) out.push({ label: `host form${d.ipNetwork ? ` (${d.ipNetwork})` : ""}`, value: d.hostAbuseForm });
  if (d?.hostAbuseEmail) out.push({ label: `host${d.ipNetwork ? ` (${d.ipNetwork})` : ""}`, value: d.hostAbuseEmail });
  return out;
}
