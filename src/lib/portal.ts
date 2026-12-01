/** Customer-facing (Dutch) labels. Internal names stay English in the database and ops app. */
export const CASE_STATUS_NL: Record<string, string> = {
  investigating: "In onderzoek",
  awaiting_approval: "Wacht op jouw akkoord",
  approved: "Akkoord, wordt ingediend",
  submitted: "Ingediend",
  acknowledged: "In behandeling",
  removed: "Verwijderd (gecontroleerd)",
  not_removed: "Niet verwijderd",
  closed: "Gesloten",
};

export const CATEGORY_NL: Record<string, string> = {
  suspected_fake_webshop: "Mogelijke nep-webshop",
  suspected_impersonation: "Mogelijke imitatie van je merk",
  suspected_counterfeit_listing: "Mogelijk namaakproduct",
  suspected_copied_content: "Mogelijk gekopieerde content",
  potential_legitimate_reseller: "Mogelijk legitieme verkoper",
  insufficient_evidence: "Nog onvoldoende bewijs",
  parked_or_for_sale: "Geparkeerd domein",
  inactive_or_suspended: "Niet (meer) actief",
  no_website: "Geen website",
  unrelated_business: "Niet gerelateerd",
  coupon_or_deal_site: "Kortingscode-site",
  authorized_or_brand_owned: "Van jouw merk of geautoriseerd",
  official: "Officieel",
};

export const EVENT_NL: Record<string, string> = {
  status_change: "Status gewijzigd",
  evidence_added: "Bewijs toegevoegd",
  submission_recorded: "Klacht ingediend",
  response_received: "Reactie ontvangen",
  verification: "Gecontroleerd",
};

export const ROLE_NL: Record<string, string> = { viewer: "Meekijker", approver: "Beslisser" };

export const fmtDateNl = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Amsterdam" }) : "–";
