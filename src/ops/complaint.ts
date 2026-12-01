/**
 * Deterministic complaint drafts (no AI). The operator edits, sends by hand from their own mailbox/form,
 * then records the submission. Nothing here sends anything.
 */
export type ComplaintChannel = "registrar" | "host" | "marketplace" | "platform" | "payment" | "fraud_report" | "other";

export interface ComplaintInput {
  channel: ComplaintChannel;
  /** Platform-specific template (see COMPLAINT_TEMPLATES); changes the request line and adds identifiers. */
  template?: TemplateKey;
  /** Seller / advertiser / shop name as shown on the platform. */
  seller?: string;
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
    i.channel === "fraud_report" || i.channel === "payment"
      ? `Suspected fraudulent web shop using the ${i.brandName} brand: ${host}`
      : i.channel === "registrar" || i.channel === "host"
        ? `Abuse report: ${host} infringes ${i.brandName} rights`
        : `Notice of infringement: ${i.brandName} – ${host}`;
  const lines = [
    "Dear abuse team,",
    "",
    `We act on behalf of ${i.rightsHolder}, owner of the ${i.brandName} brand${i.ipRights ? ` (${i.ipRights})` : ""}, under a written authorization signed by ${i.authorization.signatoryName} on ${i.authorization.validFrom}.`,
    "",
    `We report the following content: ${i.targetUrl}`,
    ...(i.seller ? [`Seller / account as shown: ${i.seller}`] : []),
    "",
    "Observed facts:",
    ...i.observations.map((o) => `- ${o}`),
    ...(i.domain?.registeredAt ? [`- Domain registered on ${i.domain.registeredAt.slice(0, 10)}${i.domain.registrar ? ` via ${i.domain.registrar}` : ""}`] : []),
    ...(i.domain?.ipNetwork ? [`- Hosted on network: ${i.domain.ipNetwork}`] : []),
    "",
    "Evidence (available on request; SHA-256 hashes for integrity):",
    ...(i.evidence.length ? i.evidence.map((e) => `- ${e.fileName}${e.capturedAt ? `, captured ${e.capturedAt.slice(0, 16).replace("T", " ")} UTC` : ""}, sha256 ${e.sha256.slice(0, 16)}…`) : ["- (none attached yet)"]),
    "",
    requestLine(i),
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

function requestLine(i: ComplaintInput): string {
  const t: ComplaintTemplate | undefined = i.template ? COMPLAINT_TEMPLATES[i.template] : undefined;
  if (t?.request) return t.request;
  if (i.channel === "marketplace" || i.channel === "platform") return "We request removal of this listing under your intellectual property policy.";
  if (i.channel === "payment") return "We ask you to review this merchant account under your acceptable use and anti-fraud policies, as customers may be paying for goods that are not delivered or are counterfeit.";
  if (i.channel === "fraud_report") return "We ask you to review this site and, if you confirm our findings, warn users about it.";
  return "We request that you take appropriate action under your acceptable use policy, such as suspending the service.";
}

/**
 * Where and how to report on specific platforms. `recipient` is only set where the form address is stable and
 * well known; otherwise `where` tells the operator what to look for. `needs` lists what the platform's form asks
 * for, so the operator can check it before submitting by hand.
 */
export interface ComplaintTemplate {
  label: string;
  channel: ComplaintChannel;
  recipient?: string;
  where: string;
  needs: string[];
  request?: string;
}

export const COMPLAINT_TEMPLATES = {
  registrar: { label: "Registrar (abuse e-mail)", channel: "registrar", where: "Registrar abuse mailbox from RDAP (Look up).", needs: ["valid authorization", "evidence with hashes"] },
  host: { label: "Host / CDN (abuse)", channel: "host", where: "Hosting network abuse mailbox or form from RDAP (Look up).", needs: ["valid authorization", "evidence with hashes"] },
  cloudflare: {
    label: "Cloudflare (abuse form)",
    channel: "host",
    recipient: "https://abuse.cloudflare.com/",
    where: "Cloudflare abuse form, category trademark (or phishing/fraud).",
    needs: ["trademark registration number and office", "rights holder contact details", "the exact URLs"],
    request: "We request that you forward this report to the hosting provider and the site owner, and take action under your terms of service.",
  },
  amazon: {
    label: "Amazon (Report Infringement)",
    channel: "marketplace",
    recipient: "https://www.amazon.com/report/infringement",
    where: "Amazon Report Infringement form (brand owner or authorized agent).",
    needs: ["ASIN(s) of the listings", "trademark registration number and office", "rights holder name", "type of infringement (counterfeit / trademark)"],
  },
  bolcom: {
    label: "bol.com (inbreuk melden)",
    channel: "marketplace",
    where: "bol.com notice-and-takedown / inbreuk melden form (search the bol.com help pages for 'inbreuk melden').",
    needs: ["product URL(s) and EAN", "seller name", "trademark registration number", "authorization of the agent"],
  },
  marktplaats: {
    label: "Marktplaats (merkinbreuk melden)",
    channel: "marketplace",
    where: "Marktplaats help pages: report trademark infringement (rights holder form).",
    needs: ["advertisement URL(s)", "trademark registration number", "authorization of the agent"],
  },
  alibaba: {
    label: "AliExpress / Alibaba (IPP)",
    channel: "marketplace",
    recipient: "https://ipp.alibabagroup.com/",
    where: "Alibaba IP Protection Platform; register the rights holder and the trademark once, then file per listing.",
    needs: ["trademark certificate (scan)", "rights holder ID document or company registration", "authorization letter for the agent", "listing URLs"],
  },
  meta: {
    label: "Meta (Facebook / Instagram IP report)",
    channel: "platform",
    where: "Meta intellectual property reporting form for trademarks (Facebook Help Centre > Intellectual property > Trademark).",
    needs: ["Ad Library link or post/page URL", "trademark registration number and office", "rights holder name", "relationship to the rights holder (authorized agent)"],
  },
  payment: {
    label: "Payment provider (merchant fraud)",
    channel: "payment",
    where: "The payment provider shown at checkout (e.g. Mollie, Stripe, PayPal, Adyen): their abuse / fraud report address.",
    needs: ["checkout screenshot showing the provider", "shop URL", "why the shop appears fraudulent (observed facts only)"],
  },
  safebrowsing: {
    label: "Google Safe Browsing (fraud report)",
    channel: "fraud_report",
    recipient: "https://safebrowsing.google.com/safebrowsing/report_phish/",
    where: "Google Safe Browsing report form; only for sites that are clearly fraudulent.",
    needs: ["shop URL", "a short factual description"],
    request: "We ask you to review this site and, if you confirm our findings, warn users about it.",
  },
  fraudehelpdesk: {
    label: "Fraudehelpdesk (NL)",
    channel: "fraud_report",
    recipient: "https://www.fraudehelpdesk.nl/",
    where: "Fraudehelpdesk report (melden) for suspected fake web shops in the Netherlands.",
    needs: ["shop URL", "observed facts", "screenshots"],
  },
  other: { label: "Other", channel: "other", where: "Enter the recipient.", needs: [] },
} satisfies Record<string, ComplaintTemplate>;

export type TemplateKey = keyof typeof COMPLAINT_TEMPLATES;

export const isTemplateKey = (k: string): k is TemplateKey => Object.hasOwn(COMPLAINT_TEMPLATES, k);

/** The recipient to prefill: a fixed form for the template, else the RDAP contact for its channel. */
export function templateRecipient(key: TemplateKey, d: AbuseContacts | undefined): string | undefined {
  const t: ComplaintTemplate = COMPLAINT_TEMPLATES[key];
  return t.recipient ?? suggestedRecipient(t.channel, d);
}

/** Which template fits a finding's URL best (used as the default in the draft form). */
export function defaultTemplate(targetUrl: string): TemplateKey {
  const h = (() => {
    try {
      return new URL(targetUrl).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  if (/(^|\.)amazon\./.test(h)) return "amazon";
  if (/(^|\.)bol\.com$/.test(h)) return "bolcom";
  if (/(^|\.)marktplaats\.nl$|(^|\.)2dehands\.be$/.test(h)) return "marktplaats";
  if (/(^|\.)(aliexpress|alibaba)\.com$/.test(h)) return "alibaba";
  if (/(^|\.)(facebook|instagram)\.com$/.test(h)) return "meta";
  return "registrar";
}
