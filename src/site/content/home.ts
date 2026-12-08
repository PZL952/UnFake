import type { Locale, SolutionKey } from "../i18n";

/**
 * Home page copy. Every claim must match what the service does today (see docs/WEBSITE.md for the capability
 * check behind it). Figures are public, sourced market figures, never results of Unfake or losses of one brand.
 */

/** How a channel is covered: official API, search data via our data provider, public search results, or public registries. */
export type Method = "api" | "data" | "search" | "public";

const nl = {
  meta: {
    title: "Unfake – Merkbescherming tegen nep-webshops, namaak en merkmisbruik",
    description:
      "AI-gestuurde merkbescherming, beheerd door experts. Wij sporen nep-webshops, namaak en online merkmisbruik op, onderzoeken elke vondst en verzorgen de verwijderverzoeken. Na jouw akkoord.",
  },
  hero: {
    eyebrow: "AI-gestuurde merkbescherming, beheerd door experts",
    title: "Jouw merk verdient bescherming.",
    lead: "Wij sporen nep-webshops, namaakproducten en online merkmisbruik op. We onderzoeken elke dreiging en verzorgen de verwijderverzoeken, zodat jij je kunt richten op de groei van je merk.",
    inputLabel: "Website van je merk",
    submit: "Scan mijn merk",
    points: ["Gratis en vrijblijvend", "Persoonlijk beoordeeld", "Geen betaalgegevens nodig"],
  },
  pillars: [
    ["Monitoring", "Websites, domeinen, marketplaces, social media en advertenties"],
    ["Onderzoek", "Elke vondst beoordeeld door een analist, met vastgelegd bewijs"],
    ["Jouw akkoord", "Er gaat niets de deur uit zonder jouw goedkeuring"],
    ["Handhaving", "Verwijderverzoeken bij platform, host of registrar, en controle achteraf"],
  ] as [string, string][],
  solutions: {
    kicker: "Oplossingen",
    title: "Eén dienst tegen de vormen van merkmisbruik die je omzet raken",
    lead: "Je krijgt geen lijst met ruwe zoekresultaten, maar onderzochte zaken met bewijs en een voorstel voor actie.",
    find: "Zo vinden we het",
    get: "Wat je krijgt",
    items: {
      fakeWebsites: {
        title: "Nep-webshops",
        threat: "Shops die jouw producten met grote kortingen 'verkopen', met je foto's en vaak je naam.",
        find: "Zoekmachines, nieuwe domeinen, openbare website-scans en gedeelde shop-kits.",
        get: "Bewijs per shop en een verwijderverzoek bij host, registrar of betaalpartij.",
      },
      counterfeits: {
        title: "Namaakproducten",
        threat: "Listings die je product verdacht goedkoop of zonder herkomst aanbieden.",
        find: "Marketplace-zoekopdrachten, Google Shopping, Amazon en prijsvergelijking met jouw prijslijst.",
        get: "Beoordeelde listings, gescheiden van echte resellers, en een melding via het platform.",
      },
      impersonation: {
        title: "Merkimitatie",
        threat: "Accounts en pagina's die zich voordoen als jouw merk of je officiële content gebruiken.",
        find: "Openbare social-mediaresultaten, kenmerken van accounts en zoeken op je eigen productfoto's.",
        get: "Een overzicht van verdachte accounts en meldingen via de kanalen van het platform.",
      },
      advertising: {
        title: "Frauduleuze advertenties",
        threat: "Advertenties die je merknaam of beelden gebruiken om klanten naar een andere shop te leiden.",
        find: "De openbare advertentiebibliotheken van Meta en Google.",
        get: "De advertentie, de adverteerder en de bestemming, vastgelegd als bewijs.",
      },
      domains: {
        title: "Domeinmonitoring",
        threat: "Tikfout- en lookalike-domeinen die klanten misleiden of later een nep-webshop worden.",
        find: "Varianten van je merknaam, dagelijkse lijsten met nieuwe registraties en DNS-gegevens.",
        get: "Een beoordeling per domein en een volglijst voor domeinen die (nog) leeg zijn.",
      },
      unauthorized: {
        title: "Ongeautoriseerd merkgebruik",
        threat: "Gekopieerde productfoto's, teksten en je merknaam in zoekresultaten van anderen.",
        find: "Zoeken op je officiële productfoto's en op je merknaam met woorden als sale en outlet.",
        get: "Pagina's die jouw content gebruiken, met een voorstel per geval.",
      },
    } as Record<Exclude<SolutionKey, "marketplaces"> | "unauthorized", { title: string; threat: string; find: string; get: string }>,
  },
  coverage: {
    kicker: "Dekking",
    title: "Waar we zoeken",
    lead: "We kijken alleen naar openbaar toegankelijke informatie, nooit achter een login. Per kanaal zie je hoe we het doen.",
    legend: {
      api: "Officiële API",
      data: "Zoekdata via dataleverancier",
      search: "Openbare zoekresultaten",
      public: "Openbare registers en scans",
    } as Record<Method, string>,
    groups: [
      {
        title: "Websites en domeinen",
        link: "solution:domains",
        items: [
          ["Lookalike- en tikfoutdomeinen", "public"],
          ["Nieuw geregistreerde domeinen", "public"],
          ["Openbare website-scans (urlscan.io)", "public"],
          ["Registratie- en hostinggegevens (RDAP)", "public"],
        ],
      },
      {
        title: "Online marketplaces",
        link: "solution:marketplaces",
        items: [
          ["Amazon", "data"],
          ["bol", "search"],
          ["AliExpress", "search"],
          ["Alibaba", "search"],
          ["DHgate", "search"],
          ["eBay", "search"],
          ["Temu", "search"],
          ["Etsy", "search"],
          ["Marktplaats", "search"],
          ["2dehands", "search"],
          ["Vinted", "search"],
          ["Shein", "search"],
          ["Wish", "search"],
        ],
      },
      {
        title: "Social media",
        link: "solution:impersonation",
        items: [
          ["Instagram", "search"],
          ["Facebook", "search"],
          ["TikTok", "search"],
        ],
      },
      {
        title: "Advertenties",
        link: "solution:advertising",
        items: [
          ["Meta Ads (Facebook, Instagram)", "api"],
          ["Google Ads", "data"],
        ],
      },
      {
        title: "Zoekmachines en shopping",
        link: "solution:fakeWebsites",
        items: [
          ["Google", "data"],
          ["Google Shopping", "data"],
          ["Google zoeken op afbeelding", "data"],
        ],
      },
    ] as { title: string; link: `solution:${SolutionKey}`; items: [string, Method][] }[],
    note: "Standaard zoeken we in Google voor Nederland en België, in het Nederlands en Engels. Domeinen, marketplaces en social media bekijken we wereldwijd. Meer landen en talen kunnen per merk worden ingesteld.",
    disclaimer: "Platformnamen zijn merken van hun eigenaars. We hebben geen partnerschap met deze platforms; meldingen gaan via hun openbare meldkanalen.",
  },
  impact: {
    kicker: "Wat er op het spel staat",
    title: "Merkmisbruik kost meer dan één verloren verkoop",
    lead: "Je investeert in je producten, je naam en je advertenties. Nep-webshops en kopieerders liften daar gratis op mee.",
    items: [
      ["Omzetverlies", "Klanten kopen bij een nep-webshop of onbevoegde verkoper in plaats van bij jou."],
      ["Vertrouwen van klanten", "Wie oplicht wordt of rommel ontvangt, legt de schuld vaak bij jouw merk."],
      ["Reputatie", "Slechte reviews en klachten over producten die nooit van jou kwamen."],
      ["Druk op je klantenservice", "Vragen over bestellingen die niet bij jou zijn gedaan, en boze klanten aan de lijn."],
      ["Rendement van je marketing", "Hoe meer je adverteert, hoe aantrekkelijker je merk wordt voor wie het misbruikt."],
      ["Productveiligheid", "Namaak voldoet niet aan jouw normen. Zeker bij kinderproducten en cosmetica is dat een risico."],
    ] as [string, string][],
    factsTitle: "Wat de cijfers zeggen",
    facts: [
      { value: "4,7%", label: "van de goederen die de EU importeert is namaak, samen bijna €99 miljard", source: "OECD en EUIPO, 2025 (cijfers over 2021)", url: "https://www.oecd.org/en/publications/mapping-global-trade-in-fakes-2025_94d3b29f-en.html" },
      { value: "196 mln", label: "namaakartikelen in 2025 tegengehouden in de EU, 67% meer dan in 2024", source: "Europese Commissie, oktober 2026", url: "https://taxation-customs.ec.europa.eu/news/eu-detains-record-196-million-counterfeit-items-worth-eur-63-billion-2025-2026-10-22_en" },
      { value: "+60%", label: "meldingen bij de Fraudehelpdesk in 2025: ruim 100.000 in één jaar", source: "Fraudehelpdesk, Terugblik 2025", url: "https://www.fraudehelpdesk.nl/wp-content/uploads/2026/02/Terugblik-2025.pdf" },
    ],
    factsNote: "Marktbrede cijfers over namaak en fraude, geen meting van de schade bij afzonderlijke merken.",
  },
  how: {
    kicker: "Werkwijze",
    title: "Software zoekt. Mensen beslissen.",
    lead: "Onze engine doet het speurwerk. Een analist onderzoekt wat hij vindt, en jij beslist wat er gemeld wordt.",
    steps: [
      { title: "Opsporen", who: "Engine", text: "Geplande scans zoeken op websites, domeinen, marketplaces, social media en advertenties. Regels en AI geven elke vondst een score met uitleg." },
      { title: "Onderzoeken", who: "Analist", text: "Een analist controleert de vondst, haalt echte resellers eruit en legt bewijs vast met screenshot, pagina en SHA-256-vingerafdruk." },
      { title: "Akkoord geven", who: "Jij", text: "In je portaal zie je het bewijs en de klacht die we willen indienen. Jij geeft akkoord, of niet." },
      { title: "Handhaven", who: "Analist", text: "We dienen het verwijderverzoek in bij het platform, de hostingpartij, de registrar of de betaalpartij, op basis van jouw machtiging." },
      { title: "Bewaken", who: "Engine + analist", text: "We controleren dagelijks of gemelde inhoud nog online staat en letten op terugkerende shops en domeinen." },
    ],
    note: "Of inhoud verwijderd wordt, beslist uiteindelijk het platform, de registrar of de hostingpartij. Een zaak staat pas op 'verwijderd' als we zelf hebben gecontroleerd dat de inhoud weg is.",
  },
  portal: {
    kicker: "Klantportaal",
    title: "Alles op één plek. Niets zonder jouw akkoord.",
    lead: "Je portaal laat zien wat we vonden, wat we onderzocht hebben en waar elke zaak staat.",
    features: [
      ["Overzicht van vondsten", "Websites, listings, accounts en advertenties die we met je delen."],
      ["Bewijs per zaak", "Adres, vastgelegde pagina's en de SHA-256-vingerafdruk van elk bestand."],
      ["Wat aandacht nodig heeft eerst", "Zaken die op jouw akkoord wachten staan bovenaan."],
      ["Akkoord met één vinkje", "Alleen wie daarvoor de rol heeft kan goedkeuren."],
      ["Zaakverloop", "Van onderzoek tot ingediend en gecontroleerd verwijderd."],
      ["Maandrapport", "Wat er gevonden, gemeld en verwijderd is, klaar om te delen of af te drukken."],
    ] as [string, string][],
    videoCaption: "Opname van het echte klantportaal, met fictieve voorbeeldgegevens",
    shots: [
      ["approval", "Zaak met verzoek om akkoord"],
      ["evidence", "Klacht en vastgelegd bewijs"],
      ["report", "Maandrapport"],
    ] as [string, string][],
  },
  why: {
    kicker: "Waarom Unfake",
    title: "Technologie die zoekt, mensen die je merk kennen",
    items: [
      ["AI-gestuurde monitoring", "Regels en AI beoordelen elke vondst uit zoekresultaten, domeinen, listings en advertenties."],
      ["Menselijk onderzoek", "Elke zaak wordt door een analist bekeken. AI geeft advies, geen oordeel."],
      ["Beheerde handhaving", "Wij stellen de klachten op en dienen ze in. Jij hoeft geen formulieren in te vullen."],
      ["Beslissingen op basis van bewijs", "We melden wat we zagen, met vastgelegd bewijs, en houden feiten en conclusies gescheiden."],
      ["Transparante zaken", "Je ziet per zaak wat we deden, wanneer, en wat het resultaat was."],
      ["Jij houdt de regie", "Geen melding zonder jouw akkoord, en echte resellers blijven buiten schot."],
      ["Toegankelijk voor groeiende merken", "Vaste, openbare maandprijzen in plaats van een offertetraject als startpunt."],
      ["Europese focus", "Begonnen in Nederland en België, met data opgeslagen in de EU."],
    ] as [string, string][],
  },
  pricing: {
    kicker: "Prijzen",
    title: "Duidelijke prijzen per maand",
    lead: "Alle prijzen in euro, per maand, exclusief btw. Begin met een gratis merkscan, dan weet je wat er speelt.",
    perMonth: "/ maand",
    exVat: "excl. btw",
    onRequest: "Op aanvraag",
    brands: "Merken",
    frequency: "Monitoring",
    popular: "Voor meerdere merken",
    startScan: "Begin met een gratis scan",
    note: "Verwijderverzoeken dienen we in na jouw akkoord. Of inhoud verwijderd wordt, beslist het platform, de registrar of de hostingpartij.",
  },
  faq: { kicker: "Veelgestelde vragen", title: "Vragen over merkbescherming" },
  final: {
    title: "Jij hebt het merk gebouwd. Wij helpen het beschermen.",
    lead: "Ontdek gratis waar jouw merk online kwetsbaar is voor namaak, nep-webshops en merkimitatie.",
  },
};

export type HomeText = typeof nl;

const en: HomeText = {
  meta: {
    title: "Unfake – Brand protection against fake websites, counterfeits and impersonation",
    description:
      "AI-powered brand protection, managed by experts. We detect fake websites, counterfeit listings and online impersonation, investigate every finding and handle takedown requests, with your approval.",
  },
  hero: {
    eyebrow: "AI-powered brand protection, managed by experts",
    title: "Your brand is worth protecting.",
    lead: "We detect fake websites, counterfeit products and online impersonation. We investigate every threat and manage the takedown requests, so you can focus on growing your brand.",
    inputLabel: "Your brand's website",
    submit: "Scan my brand",
    points: ["Free, no obligation", "Reviewed by a person", "No payment details needed"],
  },
  pillars: [
    ["Monitoring", "Websites, domains, marketplaces, social media and ads"],
    ["Investigation", "Every finding reviewed by an analyst, with evidence captured"],
    ["Your approval", "Nothing is submitted without your sign-off"],
    ["Enforcement", "Takedown requests to platform, host or registrar, then follow-up checks"],
  ],
  solutions: {
    kicker: "Solutions",
    title: "One service against the brand abuse that hurts your revenue",
    lead: "You don't get a list of raw search results. You get investigated cases with evidence and a proposed action.",
    find: "How we find it",
    get: "What you receive",
    items: {
      fakeWebsites: {
        title: "Fake websites",
        threat: "Shops that 'sell' your products at steep discounts, using your photos and often your name.",
        find: "Search engines, new domains, public website scans and shared shop templates.",
        get: "Evidence per shop and a takedown request to the host, registrar or payment provider.",
      },
      counterfeits: {
        title: "Counterfeit products",
        threat: "Listings offering your product suspiciously cheap or with no clear origin.",
        find: "Marketplace searches, Google Shopping, Amazon and price checks against your price list.",
        get: "Reviewed listings, separated from genuine resellers, and a report through the platform.",
      },
      impersonation: {
        title: "Brand impersonation",
        threat: "Accounts and pages posing as your brand or using your official content.",
        find: "Public social media results, account signals and searches on your own product photos.",
        get: "An overview of suspicious accounts and reports through the platform's channels.",
      },
      advertising: {
        title: "Fraudulent advertising",
        threat: "Ads using your brand name or images to send customers to another shop.",
        find: "The public ad libraries of Meta and Google.",
        get: "The ad, the advertiser and the landing page, captured as evidence.",
      },
      domains: {
        title: "Domain monitoring",
        threat: "Typo and lookalike domains that mislead customers or later turn into fake shops.",
        find: "Variations of your brand name, daily lists of new registrations and DNS data.",
        get: "An assessment per domain and a watchlist for domains that are (still) empty.",
      },
      unauthorized: {
        title: "Unauthorised brand use",
        threat: "Copied product photos, copy and your brand name in other people's search results.",
        find: "Searches on your official product photos and on your brand name with words like sale and outlet.",
        get: "Pages using your content, with a recommendation for each case.",
      },
    },
  },
  coverage: {
    kicker: "Coverage",
    title: "Where we look",
    lead: "We only look at publicly accessible information, never behind a login. For each channel you can see how we cover it.",
    legend: {
      api: "Official API",
      data: "Search data via data provider",
      search: "Public search results",
      public: "Public registries and scans",
    },
    groups: [
      {
        title: "Websites and domains",
        link: "solution:domains",
        items: [
          ["Lookalike and typo domains", "public"],
          ["Newly registered domains", "public"],
          ["Public website scans (urlscan.io)", "public"],
          ["Registration and hosting data (RDAP)", "public"],
        ],
      },
      {
        title: "Online marketplaces",
        link: "solution:marketplaces",
        items: [
          ["Amazon", "data"],
          ["bol", "search"],
          ["AliExpress", "search"],
          ["Alibaba", "search"],
          ["DHgate", "search"],
          ["eBay", "search"],
          ["Temu", "search"],
          ["Etsy", "search"],
          ["Marktplaats", "search"],
          ["2dehands", "search"],
          ["Vinted", "search"],
          ["Shein", "search"],
          ["Wish", "search"],
        ],
      },
      {
        title: "Social media",
        link: "solution:impersonation",
        items: [
          ["Instagram", "search"],
          ["Facebook", "search"],
          ["TikTok", "search"],
        ],
      },
      {
        title: "Paid advertising",
        link: "solution:advertising",
        items: [
          ["Meta Ads (Facebook, Instagram)", "api"],
          ["Google Ads", "data"],
        ],
      },
      {
        title: "Search engines and shopping",
        link: "solution:fakeWebsites",
        items: [
          ["Google", "data"],
          ["Google Shopping", "data"],
          ["Google search by image", "data"],
        ],
      },
    ],
    note: "By default we search Google for the Netherlands and Belgium, in Dutch and English. Domains, marketplaces and social media are checked worldwide. More countries and languages can be set up per brand.",
    disclaimer: "Platform names are trademarks of their owners. We have no partnership with these platforms; reports go through their public reporting channels.",
  },
  impact: {
    kicker: "What's at stake",
    title: "Brand abuse costs more than one lost sale",
    lead: "You invest in your products, your name and your advertising. Fake shops and copycats ride on that for free.",
    items: [
      ["Lost sales", "Customers buy from a fake shop or unauthorised seller instead of from you."],
      ["Customer trust", "People who get scammed or receive junk often blame your brand."],
      ["Reputation", "Bad reviews and complaints about products that never came from you."],
      ["Support workload", "Questions about orders that were never placed with you, and angry customers on the line."],
      ["Marketing efficiency", "The more you advertise, the more attractive your brand becomes to those who abuse it."],
      ["Product safety", "Counterfeits don't meet your standards. With children's products and cosmetics, that is a real risk."],
    ],
    factsTitle: "What the figures say",
    facts: [
      { value: "4.7%", label: "of goods imported into the EU are counterfeit, worth almost €99 billion", source: "OECD and EUIPO, 2025 (2021 data)", url: "https://www.oecd.org/en/publications/mapping-global-trade-in-fakes-2025_94d3b29f-en.html" },
      { value: "196M", label: "counterfeit items detained in the EU in 2025, 67% more than in 2024", source: "European Commission, October 2026", url: "https://taxation-customs.ec.europa.eu/news/eu-detains-record-196-million-counterfeit-items-worth-eur-63-billion-2025-2026-10-22_en" },
      { value: "+60%", label: "reports to the Dutch Fraud Help Desk in 2025: over 100,000 in one year", source: "Fraudehelpdesk, 2025 review", url: "https://www.fraudehelpdesk.nl/wp-content/uploads/2026/02/Terugblik-2025.pdf" },
    ],
    factsNote: "Market-wide figures on counterfeiting and fraud, not a measurement of losses at individual brands.",
  },
  how: {
    kicker: "How it works",
    title: "Software searches. People decide.",
    lead: "Our engine does the legwork. An analyst investigates what it finds, and you decide what gets reported.",
    steps: [
      { title: "Discover", who: "Engine", text: "Scheduled scans search websites, domains, marketplaces, social media and ads. Rules and AI give every finding a score with an explanation." },
      { title: "Investigate", who: "Analyst", text: "An analyst checks the finding, removes genuine resellers and captures evidence: screenshot, page and SHA-256 fingerprint." },
      { title: "Approve", who: "You", text: "Your portal shows the evidence and the complaint we propose to file. You approve it, or you don't." },
      { title: "Enforce", who: "Analyst", text: "We submit the takedown request to the platform, host, registrar or payment provider, under your written authorisation." },
      { title: "Monitor", who: "Engine + analyst", text: "We check daily whether reported content is still online, and watch for returning shops and domains." },
    ],
    note: "Whether content is removed is ultimately decided by the platform, registrar or hosting provider. A case is only marked 'removed' once we have verified that the content is gone.",
  },
  portal: {
    kicker: "Customer portal",
    title: "Everything in one place. Nothing without your approval.",
    lead: "Your portal shows what we found, what we investigated and where every case stands.",
    features: [
      ["Findings overview", "Websites, listings, accounts and ads we have investigated and shared with you."],
      ["Evidence per case", "Address, captured pages and the SHA-256 fingerprint of every file."],
      ["What needs attention first", "Cases waiting for your approval are at the top."],
      ["One-click approval", "Only people with the right role can approve."],
      ["Case tracking", "From investigation to submitted and verified removal."],
      ["Monthly report", "What was found, reported and removed, ready to share or print."],
    ],
    videoCaption: "Recording of the real customer portal with fictitious demo data. The portal is currently in Dutch.",
    shots: [
      ["approval", "Case awaiting approval"],
      ["evidence", "Complaint and captured evidence"],
      ["report", "Monthly report"],
    ],
  },
  why: {
    kicker: "Why Unfake",
    title: "Technology that searches, people who know your brand",
    items: [
      ["AI-powered monitoring", "Rules and AI assess every finding from search results, domains, listings and ads."],
      ["Human-reviewed investigations", "An analyst reviews every case. AI advises; it doesn't decide."],
      ["Managed enforcement", "We draft and submit the complaints. You don't fill in any forms."],
      ["Evidence-driven decisions", "We report what we observed, with captured evidence, and keep facts and conclusions apart."],
      ["Transparent case handling", "For every case you see what we did, when, and what the outcome was."],
      ["You stay in control", "No report without your approval, and genuine resellers are left alone."],
      ["Built for growing brands", "Fixed, published monthly prices instead of a sales quote as the starting point."],
      ["European focus", "Started in the Netherlands and Belgium, with data stored in the EU."],
    ],
  },
  pricing: {
    kicker: "Pricing",
    title: "Clear monthly pricing",
    lead: "All prices in euros, per month, excluding VAT. Start with a free brand scan so you know what's out there.",
    perMonth: "/ month",
    exVat: "excl. VAT",
    onRequest: "On request",
    brands: "Brands",
    frequency: "Monitoring",
    popular: "For several brands",
    startScan: "Start with a free scan",
    note: "We submit takedown requests after your approval. Whether content is removed is decided by the platform, registrar or hosting provider.",
  },
  faq: { kicker: "FAQ", title: "Questions about brand protection" },
  final: {
    title: "You built the brand. Let's protect it.",
    lead: "Find out, free of charge, where your brand may be exposed to counterfeits, fake websites and impersonation.",
  },
};

export const HOME: Record<Locale, HomeText> = { nl, en };
