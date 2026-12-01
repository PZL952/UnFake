/**
 * The authorization (machtiging) a customer signs in the portal: Dutch plain text, stored as a file with
 * its SHA-256 so the signed wording can be shown later exactly as it was accepted.
 *
 * DRAFT WORDING: written for the founder to review (ideally with a lawyer) before real customers sign.
 */

export const AUTHORIZATION_VERSION = "machtiging-v1";

export interface AuthorizationInput {
  orgName: string;
  brandName: string;
  signatoryName: string;
  signatoryRole: string;
  ipRights: string;
  agentName: string; // Unfake's legal name (or "Unfake" when not configured)
  signerEmail: string;
  signedAt: string; // ISO timestamp
}

export function authorizationScope(brandName: string): string {
  return (
    `Opsporen en melden van inbreuk op de merk- en auteursrechten van ${brandName} ` +
    "(namaak, nepwebshops, misbruik van de merknaam, gekopieerde productfoto's en teksten) bij registrars, " +
    "hostingproviders, marktplaatsen, advertentie- en sociale platforms. Per zaak alleen na akkoord van de opdrachtgever."
  );
}

export function authorizationText(i: AuthorizationInput): string {
  const lines = [
    `MACHTIGING (${AUTHORIZATION_VERSION})`,
    "",
    `Opdrachtgever: ${i.orgName}`,
    `Merk: ${i.brandName}`,
    `Rechten: ${i.ipRights}`,
    `Gemachtigde: ${i.agentName}`,
    "",
    `${i.orgName} machtigt ${i.agentName} om namens haar op te treden bij het volgende:`,
    `${authorizationScope(i.brandName)}`,
    "",
    "Daarbij geldt:",
    `1. ${i.agentName} dient geen melding in zonder voorafgaand akkoord van de opdrachtgever voor die zaak (via het portaal of schriftelijk).`,
    `2. ${i.agentName} mag in meldingen de naam van de opdrachtgever, het merk en de genoemde rechten noemen, en bewijs (schermafbeeldingen, pagina's) meesturen.`,
    `3. ${i.agentName} start geen rechtszaken en sluit geen schikkingen namens de opdrachtgever.`,
    "4. De opdrachtgever verklaart rechthebbende te zijn op de genoemde rechten, of bevoegd te zijn die te handhaven.",
    "5. Deze machtiging geldt vanaf de datum van ondertekening tot zij schriftelijk (bijvoorbeeld per e-mail) wordt ingetrokken.",
    "",
    "Ondertekening (elektronisch, in het Unfake-portaal):",
    `Naam: ${i.signatoryName}`,
    `Functie: ${i.signatoryRole}`,
    `Account: ${i.signerEmail}`,
    `Datum en tijd (UTC): ${i.signedAt.slice(0, 19).replace("T", " ")}`,
    `${i.signatoryName} verklaart bevoegd te zijn ${i.orgName} hierin te vertegenwoordigen.`,
  ];
  return `${lines.join("\n")}\n`;
}

/** Validates the signing form; returns an error message in Dutch or null. */
export function signingError(f: { signatoryName: string; signatoryRole: string; ipRights: string; authorized: boolean; agree: boolean }): string | null {
  if (f.signatoryName.length < 3) return "Vul je volledige naam in.";
  if (f.signatoryRole.length < 2) return "Vul je functie in.";
  if (f.ipRights.length < 3) return "Noem het merk of de merkregistratie(s), bijvoorbeeld 'Benelux-merk 1234567' of 'EUIPO 018000000'.";
  if (!f.authorized) return "Bevestig dat je bevoegd bent namens je organisatie te tekenen.";
  if (!f.agree) return "Vink aan dat je akkoord gaat met de machtiging.";
  return null;
}
