/**
 * E-mail texts for notifications (Dutch, plain text). Pure functions: sending lives in src/lib/mail.ts.
 * Mails only point to the portal; they never contain evidence, complaint text or personal data of others.
 */

export interface Mail {
  subject: string;
  text: string;
}

const footer = "\n\n—\nUnfake · Protect what's real\nJe krijgt deze mail omdat je toegang hebt tot het Unfake-portaal van je organisatie.";

/** To the customer's approvers: a case is ready and needs their go-ahead before anything is submitted. */
export function approvalNeededMail(p: { brand: string; title: string; url: string }): Mail {
  return {
    subject: `Akkoord nodig: ${p.title} (${p.brand})`,
    text:
      `Hallo,\n\nWe hebben bewijs verzameld over ${p.title} en een melding voorbereid namens ${p.brand}. ` +
      "We dienen niets in zonder jouw akkoord.\n\n" +
      `Bekijk de zaak en geef akkoord in het portaal:\n${p.url}${footer}`,
  };
}

/** To the customer: a case reached "removed" after a re-check. */
export function removedMail(p: { brand: string; title: string; url: string }): Mail {
  return {
    subject: `Offline: ${p.title} (${p.brand})`,
    text: `Hallo,\n\nGoed nieuws: ${p.title} is na onze melding offline gehaald. We hebben dat opnieuw gecontroleerd.\n\nDetails in het portaal:\n${p.url}${footer}`,
  };
}

/** To the customer: a new high-risk threat was investigated and shared. */
export function newThreatMail(p: { brand: string; title: string; url: string }): Mail {
  return {
    subject: `Nieuwe dreiging met hoog risico: ${p.title} (${p.brand})`,
    text: `Hallo,\n\nWe hebben een nieuwe dreiging voor ${p.brand} onderzocht en met je gedeeld: ${p.title}. We houden het bewijs bij en stellen een vervolgstap voor.\n\nBekijk de details in het portaal:\n${p.url}${footer}`,
  };
}

const TAKEDOWN_NL: Record<string, string> = { submitted: "is ingediend bij de ontvanger", not_removed: "is (nog) niet verwijderd door de ontvanger; we bekijken de vervolgstap" };

/** To the customer: a takedown was submitted or not honoured. */
export function takedownUpdateMail(p: { brand: string; title: string; url: string; status: string }): Mail {
  return {
    subject: `Update takedown: ${p.title} (${p.brand})`,
    text: `Hallo,\n\nDe melding over ${p.title} ${TAKEDOWN_NL[p.status] ?? "heeft een nieuwe status"}.\n\nDetails in het portaal:\n${p.url}${footer}`,
  };
}

/** To the operator: a new free-scan request from the website. */
export function scanRequestMail(p: {
  company: string;
  website: string;
  email: string;
  contactName?: string | null;
  message?: string | null;
  url: string;
  /** Request type from the public site; default scan. */
  kind?: "scan" | "demo" | "contact";
  /** Language the visitor used on the site; default nl. */
  locale?: "nl" | "en";
}): Mail {
  const what = p.kind === "demo" ? "demo-aanvraag" : p.kind === "contact" ? "contactaanvraag" : "scanaanvraag";
  const lang = p.locale === "en" ? " (Engels)" : "";
  const lines = [
    `Taal: ${p.locale === "en" ? "Engels, antwoord in het Engels" : "Nederlands"}`,
    `Bedrijf: ${p.company}`,
    `Website: ${p.website}`,
    `Contact: ${p.contactName ? `${p.contactName} <${p.email}>` : p.email}`,
    p.message ? `Bericht: ${p.message.slice(0, 500)}` : undefined,
  ].filter(Boolean);
  return {
    subject: `Nieuwe ${what}${lang}: ${p.company}`,
    text: `${lines.join("\n")}\n\nBekijk en zet om in ops:\n${p.url}`,
  };
}

/** To the operator: submitted cases whose target looks gone after an automatic re-check. */
export function removalProposedMail(items: { title: string; reasons: string[]; url: string }[]): Mail {
  return {
    subject: items.length === 1 ? `Lijkt offline: ${items[0]?.title}` : `${items.length} zaken lijken offline`,
    text:
      "De dagelijkse hercontrole ziet deze doelen niet meer online. Controleer en zet de zaak zelf op \"removed\"; dat gebeurt nooit automatisch.\n\n" +
      items.map((i) => `- ${i.title} (${i.reasons.join("; ")})\n  ${i.url}`).join("\n"),
  };
}

/** To the operator: a scan found new findings with a high score (priority, not proof). */
export function highScoreFindingsMail(p: { brand: string; total: number; minScore: number; items: { domain: string; score: number; category: string | null; url: string }[]; scanUrl: string }): Mail {
  const more = p.total > p.items.length ? `\n…en ${p.total - p.items.length} meer.` : "";
  return {
    subject: `${p.total} nieuwe bevinding${p.total === 1 ? "" : "en"} met hoge score: ${p.brand}`,
    text:
      `De scan voor ${p.brand} vond ${p.total} nieuwe bevinding${p.total === 1 ? "" : "en"} met score ${p.minScore} of hoger. ` +
      "De score is een prioriteit, geen bewijs: beoordeel ze in ops.\n\n" +
      p.items.map((i) => `- ${i.domain} · score ${i.score}${i.category ? ` · ${i.category.replaceAll("_", " ")}` : ""}\n  ${i.url}`).join("\n") +
      `${more}\n\nScan: ${p.scanUrl}`,
  };
}

/** To the operator: a customer signed the authorization in the portal. */
export function authorizationSignedMail(p: { org: string; brand: string; signatory: string; url: string }): Mail {
  return {
    subject: `Machtiging getekend: ${p.brand} (${p.org})`,
    text: `${p.signatory} heeft namens ${p.org} de machtiging voor ${p.brand} getekend in het portaal.\n\nBekijk in ops:\n${p.url}`,
  };
}

/** To the operator: the Meta Ad Library token stops working soon (or already did); Meta ad search is skipped until it is renewed. */
export function metaTokenMail(p: { daysLeft: number; endsAt?: string; reason: string; url: string }): Mail {
  const when = p.daysLeft <= 0 ? "werkt niet (meer)" : `verloopt over ${p.daysLeft} dag${p.daysLeft === 1 ? "" : "en"}`;
  return {
    subject: `Meta Ad Library-token ${when}`,
    text:
      `De Meta Ad Library-token ${when}${p.endsAt ? ` (${p.endsAt.slice(0, 10)})` : ""}. Meta: ${p.reason}.\n\n` +
      "Zonder geldige token zoeken scans niet meer naar advertenties. Maak een nieuwe long-lived User Access Token aan " +
      "en zet die in Vercel als META_AD_LIBRARY_TOKEN; daarna opnieuw deployen.\n\n" +
      `Status: ${p.url}`,
  };
}

/** Operator mail when a Certificate Transparency log falls behind or keeps failing (at most hourly). */
export function ctLagMail(p: { lagging: string[]; url: string }): Mail {
  return {
    subject: `CT-monitor loopt achter (${p.lagging.length} log${p.lagging.length === 1 ? "" : "s"})`,
    text:
      `De Certificate Transparency-monitor verwerkt deze logs niet op tijd:\n\n${p.lagging.map((l) => `- ${l}`).join("\n")}\n\n` +
      "Nieuwe nepdomeinen uit deze logs worden later (of na een lange storing niet) gezien. " +
      "Kijk naar de foutmelding; na herstel haalt de monitor de achterstand zelf in tot CT_MAX_BACKLOG_ENTRIES.\n\n" +
      `Status: ${p.url}`,
  };
}
