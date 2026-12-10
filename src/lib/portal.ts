import { socialHandle } from "../discovery/score";
import { type Candidate, isPhotoSource } from "../discovery/types";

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
  compatible_accessory: "Accessoire van een ander merk",
  secondhand_resale: "Tweedehands doorverkoop",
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

/** Public Ad Library page listing all ads of one Facebook/Instagram page (no token). */
export function adLibraryPageUrl(pageId: string): string {
  return `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=ALL&view_all_page_id=${encodeURIComponent(pageId)}`;
}

export interface FindingSummaryNl {
  /** What kind of finding this is, in plain Dutch. */
  kind: string;
  /** One line of what was seen (ad text, account name), untrusted text shown escaped. */
  detail?: string;
  /** A safe public page to look at it (Ad Library, the social post); never the suspect site itself. */
  link?: { href: string; label: string };
}

const SOCIAL_NL: Record<string, string> = { "instagram.com": "Instagram", "facebook.com": "Facebook", "tiktok.com": "TikTok" };

/** Plain-Dutch description of a shared finding for the portal: an ad, a social account or post, or a copied photo. */
export function findingSummaryNl(f: { url: string; registrable_domain: string; facts: unknown }): FindingSummaryNl | undefined {
  const facts = (f.facts ?? {}) as Partial<Candidate>;
  if (facts.ad) {
    const text = facts.ad.linkTitles[0] ?? facts.ad.bodies[0];
    return {
      kind: `Advertentie van ${facts.ad.advertiser || "onbekende pagina"}${facts.ad.platforms.length ? ` op ${facts.ad.platforms.map((p) => p[0]?.toUpperCase() + p.slice(1)).join(", ")}` : ""}`,
      detail: text ? `“${text.slice(0, 160)}${text.length > 160 ? "…" : ""}”` : undefined,
      link: { href: f.url, label: "Bekijk in de Meta-advertentiebibliotheek" },
    };
  }
  const social = SOCIAL_NL[f.registrable_domain];
  if (social) {
    const handle = socialHandle(f.url, facts.title);
    return { kind: `${social}${handle ? `-account @${handle}` : "-bericht"}`, detail: facts.title?.slice(0, 160), link: { href: f.url, label: `Bekijk op ${social}` } };
  }
  if ((facts.provenance ?? []).some((p) => isPhotoSource(p.source))) return { kind: "Gebruikt een van jullie officiële productfoto's" };
  return undefined;
}
