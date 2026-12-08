import type { Locale } from "../i18n";

/** Labels for the illustrated comparisons on the impersonation and advertising pages. Placeholder brand only. */
const nl = {
  example: "Voorbeeld",
  social: {
    official: "Officieel account",
    fake: "Verdacht account",
    handleOfficial: "@jouwmerk",
    handleFake: "@jouwmerk.sale",
    bioOfficial: "Officieel account van Jouwmerk",
    bioFake: "OUTLET −70% Alleen deze week",
    link: "jouwmerk-outlet.shop",
    follow: "Volgen",
    signals: [
      ["Naam", "Een accountnaam die bijna gelijk is aan de jouwe."],
      ["Beelden", "Jouw campagnefoto's, zonder toestemming gebruikt."],
      ["Belofte", "Kortingen en acties die jij nooit hebt aangekondigd."],
      ["Link", "Een link naar een shop buiten het platform."],
    ] as [string, string][],
  },
  ad: {
    official: "Jouw advertentie",
    fake: "Verdachte advertentie",
    sponsored: "Gesponsord",
    advertiserOfficial: "Jouwmerk",
    advertiserFake: "Jouwmerk Outlet Store",
    textOfficial: "De nieuwe collectie is er.",
    textFake: "Alles −70%! Alleen vandaag, OP=OP",
    urlOfficial: "jouwmerk.nl",
    urlFake: "jouwmerk-sale.store",
    cta: "Shop nu",
    signals: [
      ["Adverteerder", "Een naam die lijkt op jouw merk, maar niet van jou is."],
      ["Beeld", "Jouw productfoto's in hun advertentie."],
      ["Tekst", "Schreeuwende kortingen en tijdsdruk."],
      ["Bestemming", "De link leidt naar een ander domein dan het jouwe."],
    ] as [string, string][],
  },
};

export type VisualText = typeof nl;

const en: VisualText = {
  example: "Example",
  social: {
    official: "Official account",
    fake: "Suspicious account",
    handleOfficial: "@yourbrand",
    handleFake: "@yourbrand.sale",
    bioOfficial: "Official account of Yourbrand",
    bioFake: "OUTLET −70% This week only",
    link: "yourbrand-outlet.shop",
    follow: "Follow",
    signals: [
      ["Name", "An account name that's almost identical to yours."],
      ["Images", "Your campaign photos, used without permission."],
      ["Promise", "Discounts and deals you never announced."],
      ["Link", "A link to a shop outside the platform."],
    ],
  },
  ad: {
    official: "Your ad",
    fake: "Suspicious ad",
    sponsored: "Sponsored",
    advertiserOfficial: "Yourbrand",
    advertiserFake: "Yourbrand Outlet Store",
    textOfficial: "The new collection is here.",
    textFake: "Everything −70%! Today only, while stocks last",
    urlOfficial: "yourbrand.com",
    urlFake: "yourbrand-sale.store",
    cta: "Shop now",
    signals: [
      ["Advertiser", "A name that resembles your brand, but isn't yours."],
      ["Image", "Your product photos in their ad."],
      ["Copy", "Shouting discounts and time pressure."],
      ["Destination", "The link leads to a different domain than yours."],
    ],
  },
};

export const VISUALS: Record<Locale, VisualText> = { nl, en };
