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

/** To the operator: a new free-scan request from the website. */
export function scanRequestMail(p: { company: string; website: string; email: string; contactName?: string | null; message?: string | null; url: string }): Mail {
  const lines = [
    `Bedrijf: ${p.company}`,
    `Website: ${p.website}`,
    `Contact: ${p.contactName ? `${p.contactName} <${p.email}>` : p.email}`,
    p.message ? `Bericht: ${p.message.slice(0, 500)}` : undefined,
  ].filter(Boolean);
  return {
    subject: `Nieuwe scanaanvraag: ${p.company}`,
    text: `${lines.join("\n")}\n\nBekijk en zet om in ops:\n${p.url}`,
  };
}
