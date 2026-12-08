import type { Locale, SolutionKey } from "../i18n";

/**
 * Home page copy and the labels of the illustrated product visuals.
 * Sales-led, but every claim must match what the service does today (see docs/WEBSITE.md): no "24/7", no guaranteed
 * removal, no invented numbers or customers. We deliberately do not list sources or methods in detail (user decision
 * 2026-12-08): say "thousands of sources" and show logos instead. Figures are public, sourced market figures.
 * Visuals are illustrations with placeholder brand "jouwmerk"/"yourbrand", never real cases.
 */

interface Step {
  key: "monitor" | "detect" | "investigate" | "approve" | "enforce" | "verify" | "repeat";
  title: string;
  who: string;
  text: string;
}

const nl = {
  meta: {
    title: "Unfake – Merkbescherming tegen nep-webshops, namaak en merkmisbruik",
    description:
      "Online merkbescherming, beheerd door experts. Wij sporen nep-webshops, namaak en merkmisbruik op, onderzoeken elke vondst en dienen na jouw akkoord de verwijderverzoeken in.",
  },
  hero: {
    title: "Jouw merk verdient bescherming.",
    lead: "Nep-webshops, namaak en merkmisbruik kosten je omzet en vertrouwen. Wij sporen ze op, onderzoeken ze en halen ze offline. Jij richt je op de groei van je merk.",
    inputLabel: "Website van je merk",
    submit: "Scan mijn merk",
    points: ["Gratis en vrijblijvend", "Persoonlijk beoordeeld", "Geen betaalgegevens nodig"],
  },
  monitor: {
    label: "Illustratie van doorlopende merkmonitoring",
    channelsTitle: "Wat we in de gaten houden",
    channels: ["Webshops en domeinen", "Marketplaces", "Social media", "Advertenties"],
    engine: "Unfake",
    engineStatus: "Monitoring actief",
    engineSub: "Doorzoekt duizenden bronnen",
    feedTitle: "Vondsten voor jouwmerk",
    findings: [
      ["jouwmerk-outlet.shop", "Nep-webshop"],
      ["@jouwmerk.sale", "Nep-account"],
      ["Listing 'Jouwmerk tas -70%'", "Namaak"],
      ["jouwmerk-nl.store", "Lookalike-domein"],
    ] as [string, string][],
    statuses: ["Gevonden", "In onderzoek", "Wacht op akkoord", "Gemeld", "Offline"],
    caption: "Illustratie. Namen en vondsten zijn voorbeelden.",
  },
  sources: {
    kicker: "Bronnen",
    title: "Duizenden bronnen. Elke week meer.",
    lead: "Webshops, marketplaces, social media, advertenties en nieuwe domeinen: waar jouw merk opduikt, kijken wij mee. En vinden we iets, dan weten we precies bij wie we moeten aankloppen.",
    rows: ["Waar we zoeken", "Waar we melden"],
    disclaimer: "Logo's en namen zijn merken van hun eigenaars. Unfake werkt onafhankelijk van deze partijen.",
  },
  flow: {
    kicker: "Werkwijze",
    title: "Van eerste signaal tot offline",
    lead: "Wij regelen het hele traject, van opsporen tot controleren of het echt weg is. Jij geeft alleen akkoord.",
    steps: [
      { key: "monitor", title: "Monitoren", who: "Unfake", text: "Onze engine scant doorlopend het web, marketplaces, social media en advertenties op jouw merk." },
      { key: "detect", title: "Opsporen", who: "Unfake", text: "Slimme regels en AI wegen elke vondst. Wat echt verdacht is, komt bovenaan." },
      { key: "investigate", title: "Onderzoeken", who: "Analist", text: "Een analist bekijkt de zaak, haalt je echte resellers eruit en legt het bewijs vast." },
      { key: "approve", title: "Akkoord geven", who: "Jij", text: "Je ziet het bewijs en de klacht in je portaal. Eén klik en wij gaan aan de slag." },
      { key: "enforce", title: "Handhaven", who: "Analist", text: "Wij dienen het verwijderverzoek in bij het platform, de hostingpartij of de registrar." },
      { key: "verify", title: "Controleren", who: "Unfake", text: "We controleren zelf of het echt offline is. Pas dan staat de zaak op 'verwijderd'." },
      { key: "repeat", title: "Blijven bewaken", who: "Unfake", text: "Komt dezelfde shop terug onder een nieuwe naam? Dan zien we dat, en begint het opnieuw." },
    ] as Step[],
    stepLabel: "Stap",
    note: "Of inhoud verwijderd wordt, beslist uiteindelijk het platform, de registrar of de hostingpartij.",
    vignettes: {
      scanning: "Scan loopt",
      scanned: ["Webshops", "Marketplaces", "Social media", "Advertenties", "Nieuwe domeinen", "Zoekmachines"],
      results: [
        ["jouwmerk-outlet.shop", "Hoog"],
        ["jouwmerk.com", "Officieel"],
        ["reseller-voorbeeld.nl", "Erkende reseller"],
        ["jouwmerk-sale.store", "Middel"],
      ] as [string, string][],
      checks: ["Schermafbeelding vastgelegd", "Pagina bewaard met vingerafdruk", "Hostingpartij en registrar bepaald", "Geen erkende reseller"],
      approveTitle: "Klacht klaar voor jouw akkoord",
      approveTo: "Aan: abuse@hostingpartij",
      approveButton: "Akkoord geven",
      enforceSent: "Verwijderverzoek verstuurd",
      enforceTo: ["Hostingpartij", "Registrar", "Platform"],
      verifyTitle: "Gecontroleerd: offline",
      verifyNote: "Deze site is niet meer bereikbaar",
      repeatTitle: "Volgende scan gepland",
      repeatNote: "We houden ook terugkerende shops en nieuwe domeinen in het oog.",
    },
  },
  stories: {
    kicker: "Wat we vinden",
    title: "Zo herkennen we misbruik van jouw merk",
    lead: "Geen ruwe lijst met zoekresultaten, maar onderzochte zaken met bewijs. Dit is waar we op letten.",
    example: "Voorbeeld",
    more: "Meer over",
    webshop: {
      title: "Nep-webshops vallen door de mand op de details",
      lead: "Een nepshop lijkt op het eerste gezicht op de jouwe. Wij leggen naast elkaar wat niet klopt, en bewaren het als bewijs.",
      official: "Officiële webshop",
      fake: "Verdachte webshop",
      signals: [
        ["Domeinnaam", "Jouw merk met 'outlet', 'sale' of een vreemde extensie."],
        ["Prijs", "Kortingen die te mooi zijn om waar te zijn."],
        ["Productfoto's", "Jouw eigen beelden, één op één gekopieerd."],
        ["Keurmerken", "Logo's van keurmerken zonder geldige registratie."],
        ["Bedrijfsgegevens", "Geen KvK-nummer, adres of telefoon. Alleen een formulier."],
      ] as [string, string][],
    },
    counterfeit: {
      title: "Jouw productfoto, hun prijs",
      lead: "We zoeken op je eigen productfoto's en vergelijken prijzen met jouw prijslijst. Je echte resellers houden we erbuiten.",
      original: "Jouw product",
      listings: [
        ["Jouwmerk Tote, origineel", "€ 34", "suspect"],
        ["Tas zoals Jouwmerk", "€ 29", "suspect"],
        ["Jouwmerk Tote", "€ 119", "reseller"],
        ["Jouwmerk Tote outlet", "€ 31", "suspect"],
        ["Shopper beige", "€ 22", "clear"],
        ["Jouwmerk Tote sale", "€ 38", "suspect"],
      ] as [string, string, "suspect" | "reseller" | "clear"][],
      tags: { photo: "Zelfde foto", price: "Ver onder je prijs", reseller: "Erkende reseller" },
    },
    network: {
      title: "Eén nepshop komt zelden alleen",
      lead: "Achter één verdacht domein zit vaak een heel netwerk. Wij volgen de sporen en brengen de hele groep in kaart, zodat je niet steeds achter de feiten aanloopt.",
      center: "jouwmerk-outlet.shop",
      nodes: [
        ["jouwmerk-sale.store", "Zelfde shop-sjabloon"],
        ["jouwmerk-nl.shop", "Zelfde tracking-code"],
        ["outlet-jouwmerk.com", "Zelfde hosting"],
        ["jouwmerkshop.top", "Zelfde week geregistreerd"],
        ["jouwmerk-official.store", "Zelfde productfoto's"],
      ] as [string, string][],
    },
    evidence: {
      title: "Bewijs dat overeind blijft",
      lead: "Elke zaak krijgt een dossier dat platforms en hostingpartijen serieus nemen: vastgelegd, gedateerd en met een digitale vingerafdruk.",
      caseLabel: "Zaak",
      items: ["Schermafbeelding van de pagina", "Volledige pagina bewaard", "SHA-256-vingerafdruk", "Hostingpartij en registrar", "Klacht opgesteld"],
      ready: "Klaar voor jouw akkoord",
      captured: "Vastgelegd",
    },
    all: "Alle oplossingen",
    items: {
      fakeWebsites: { title: "Nep-webshops", threat: "Shops die jouw producten 'verkopen' met jouw foto's en vaak onder jouw naam." },
      counterfeits: { title: "Namaakproducten", threat: "Aanbiedingen die verdacht goedkoop zijn of geen duidelijke herkomst hebben." },
      marketplaces: { title: "Marketplace-bescherming", threat: "Verdachte listings van je merk op marketplaces wereldwijd." },
      impersonation: { title: "Merkimitatie", threat: "Accounts en pagina's die zich voordoen als jouw merk." },
      advertising: { title: "Frauduleuze advertenties", threat: "Advertenties die met jouw naam klanten naar een andere shop lokken." },
      domains: { title: "Domeinmonitoring", threat: "Lookalike-domeinen die klanten misleiden of later een nepshop worden." },
    } as Record<SolutionKey, { title: string; threat: string }>,
  },
  impact: {
    kicker: "Wat er op het spel staat",
    title: "Merkmisbruik kost meer dan een gemiste verkoop",
    lead: "Je investeert in je producten, je naam en je advertenties. Nep-webshops en kopieerders liften daar gratis op mee, en jouw klanten betalen de prijs.",
    facts: [
      { value: "4,7%", label: "van alle goederen die de EU invoert is namaak, samen bijna € 99 miljard", source: "OECD en EUIPO, 2025 (cijfers over 2021)", url: "https://www.oecd.org/en/publications/mapping-global-trade-in-fakes-2025_94d3b29f-en.html" },
      { value: "196 mln", label: "namaakartikelen in 2025 in beslag genomen in de EU, 67% meer dan in 2024", source: "Europese Commissie, oktober 2026", url: "https://taxation-customs.ec.europa.eu/news/eu-detains-record-196-million-counterfeit-items-worth-eur-63-billion-2025-2026-10-22_en" },
      { value: "+60%", label: "meer meldingen bij de Fraudehelpdesk in 2025, ruim 100.000 in totaal", source: "Fraudehelpdesk, Terugblik 2025", url: "https://www.fraudehelpdesk.nl/wp-content/uploads/2026/02/Terugblik-2025.pdf" },
    ],
  },
  partner: {
    kicker: "Jouw partner",
    title: "Jij focust op groei. Wij beschermen je merk.",
    lead: "Een eigen team voor merkbescherming opbouwen kost tijd en geld. Met Unfake heb je een vaste partner die monitort, onderzoekt en handhaaft, met software die zoekt en mensen die beslissen.",
    columns: [
      { title: "Jouw merk", items: ["Webshop en domeinen", "Producten en foto's", "Social media en advertenties"] },
      { title: "Unfake", items: ["Doorlopende monitoring", "Onderzoek door een analist", "Verwijderverzoeken namens jou", "Controle tot het offline is"] },
      { title: "Wat jij ziet", items: ["Zaken met bewijs in je portaal", "Akkoord met één klik", "Een helder maandrapport"] },
    ],
    points: [
      ["AI-gedreven opsporing", "Software die blijft zoeken, scan na scan, zonder moe te worden."],
      ["Onderzoek door mensen", "Elke zaak wordt bekeken door een analist. AI adviseert, mensen beslissen."],
      ["Jij houdt de regie", "Er gaat niets de deur uit zonder jouw akkoord."],
      ["Europees", "Begonnen in Nederland en België, met data in de EU."],
    ] as [string, string][],
  },
  pricing: {
    kicker: "Pakketten",
    title: "Drie pakketten, dezelfde aanpak",
    lead: "Elk pakket werkt hetzelfde: wij zoeken, onderzoeken en handhaven, jij geeft akkoord. Ze verschillen in het aantal merken, hoe vaak we scannen en hoe diep we zoeken.",
    afterScan: "Over de prijs praten we na de gratis merkscan, als we weten wat er rond jouw merk speelt.",
    brands: "Merken",
    frequency: "Monitoring",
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
      "Online brand protection, managed by experts. We detect fake websites, counterfeit listings and online impersonation, investigate every finding and handle takedown requests, with your approval.",
  },
  hero: {
    title: "Your brand is worth protecting.",
    lead: "Fake websites, counterfeits and impersonation cost you revenue and trust. We find them, investigate them and take them down, so you can focus on growing your brand.",
    inputLabel: "Your brand's website",
    submit: "Scan my brand",
    points: ["Free, no obligation", "Reviewed by a person", "No payment details needed"],
  },
  monitor: {
    label: "Illustration of continuous brand monitoring",
    channelsTitle: "What we watch",
    channels: ["Webshops and domains", "Marketplaces", "Social media", "Ads"],
    engine: "Unfake",
    engineStatus: "Monitoring active",
    engineSub: "Searching thousands of sources",
    feedTitle: "Findings for yourbrand",
    findings: [
      ["yourbrand-outlet.shop", "Fake website"],
      ["@yourbrand.sale", "Fake account"],
      ["Listing 'Yourbrand tote -70%'", "Counterfeit"],
      ["yourbrand-eu.store", "Lookalike domain"],
    ],
    statuses: ["Detected", "Under review", "Awaiting approval", "Reported", "Offline"],
    caption: "Illustration. Names and findings are examples.",
  },
  sources: {
    kicker: "Sources",
    title: "Thousands of sources. More every week.",
    lead: "Webshops, marketplaces, social media, ads and new domains: wherever your brand shows up, we're watching. And when we find something, we know exactly who to report it to.",
    rows: ["Where we look", "Where we report"],
    disclaimer: "Logos and names are trademarks of their owners. Unfake operates independently of these companies.",
  },
  flow: {
    kicker: "How it works",
    title: "From first signal to offline",
    lead: "We handle the whole process, from detection to checking that it's really gone. All you do is approve.",
    steps: [
      { key: "monitor", title: "Monitor", who: "Unfake", text: "Our engine continuously scans the web, marketplaces, social media and ads for your brand." },
      { key: "detect", title: "Detect", who: "Unfake", text: "Smart rules and AI weigh every finding. What's genuinely suspicious rises to the top." },
      { key: "investigate", title: "Investigate", who: "Analyst", text: "An analyst reviews the case, filters out your genuine resellers and captures the evidence." },
      { key: "approve", title: "Approve", who: "You", text: "You see the evidence and the complaint in your portal. One click and we get to work." },
      { key: "enforce", title: "Enforce", who: "Analyst", text: "We file the takedown request with the platform, host or registrar." },
      { key: "verify", title: "Verify", who: "Unfake", text: "We check for ourselves that it's really offline. Only then is the case marked 'removed'." },
      { key: "repeat", title: "Keep watching", who: "Unfake", text: "Does the same shop come back under a new name? We'll spot it, and the cycle starts again." },
    ],
    stepLabel: "Step",
    note: "Whether content is removed is ultimately decided by the platform, registrar or hosting provider.",
    vignettes: {
      scanning: "Scan running",
      scanned: ["Webshops", "Marketplaces", "Social media", "Ads", "New domains", "Search engines"],
      results: [
        ["yourbrand-outlet.shop", "High"],
        ["yourbrand.com", "Official"],
        ["reseller-example.com", "Authorised reseller"],
        ["yourbrand-sale.store", "Medium"],
      ],
      checks: ["Screenshot captured", "Page stored with fingerprint", "Host and registrar identified", "Not an authorised reseller"],
      approveTitle: "Complaint ready for your approval",
      approveTo: "To: abuse@hosting-provider",
      approveButton: "Approve",
      enforceSent: "Takedown request sent",
      enforceTo: ["Hosting provider", "Registrar", "Platform"],
      verifyTitle: "Verified: offline",
      verifyNote: "This site can no longer be reached",
      repeatTitle: "Next scan scheduled",
      repeatNote: "We also watch for returning shops and new domains.",
    },
  },
  stories: {
    kicker: "What we find",
    title: "How we spot abuse of your brand",
    lead: "Not a raw list of search results, but investigated cases with evidence. This is what we look for.",
    example: "Example",
    more: "More about",
    webshop: {
      title: "Fake websites give themselves away in the details",
      lead: "At first glance a fake shop looks like yours. We put what doesn't add up side by side, and keep it as evidence.",
      official: "Official store",
      fake: "Suspicious store",
      signals: [
        ["Domain name", "Your brand plus 'outlet', 'sale' or an odd extension."],
        ["Price", "Discounts that are too good to be true."],
        ["Product photos", "Your own images, copied one to one."],
        ["Trust badges", "Trust-mark logos without a valid membership."],
        ["Company details", "No registration number, address or phone. Just a form."],
      ],
    },
    counterfeit: {
      title: "Your product photo, their price",
      lead: "We search on your own product photos and compare prices with your price list. Your genuine resellers are left alone.",
      original: "Your product",
      listings: [
        ["Yourbrand Tote, original", "€34", "suspect"],
        ["Bag like Yourbrand", "€29", "suspect"],
        ["Yourbrand Tote", "€119", "reseller"],
        ["Yourbrand Tote outlet", "€31", "suspect"],
        ["Beige shopper", "€22", "clear"],
        ["Yourbrand Tote sale", "€38", "suspect"],
      ],
      tags: { photo: "Same photo", price: "Far below your price", reseller: "Authorised reseller" },
    },
    network: {
      title: "A fake shop rarely comes alone",
      lead: "Behind one suspicious domain there's often a whole network. We follow the trail and map the entire group, so you're not always one step behind.",
      center: "yourbrand-outlet.shop",
      nodes: [
        ["yourbrand-sale.store", "Same shop template"],
        ["yourbrand-eu.shop", "Same tracking code"],
        ["outlet-yourbrand.com", "Same hosting"],
        ["yourbrandshop.top", "Registered the same week"],
        ["yourbrand-official.store", "Same product photos"],
      ],
    },
    evidence: {
      title: "Evidence that holds up",
      lead: "Every case gets a file that platforms and hosts take seriously: captured, dated and with a digital fingerprint.",
      caseLabel: "Case",
      items: ["Screenshot of the page", "Full page stored", "SHA-256 fingerprint", "Host and registrar", "Complaint drafted"],
      ready: "Ready for your approval",
      captured: "Captured",
    },
    all: "All solutions",
    items: {
      fakeWebsites: { title: "Fake websites", threat: "Shops 'selling' your products with your photos, often under your name." },
      counterfeits: { title: "Counterfeit products", threat: "Offers that are suspiciously cheap or have no clear origin." },
      marketplaces: { title: "Marketplace protection", threat: "Suspicious listings of your brand on marketplaces worldwide." },
      impersonation: { title: "Brand impersonation", threat: "Accounts and pages posing as your brand." },
      advertising: { title: "Fraudulent advertising", threat: "Ads using your name to lure customers to another shop." },
      domains: { title: "Domain monitoring", threat: "Lookalike domains that mislead customers or later become fake shops." },
    },
  },
  impact: {
    kicker: "What's at stake",
    title: "Brand abuse costs more than one lost sale",
    lead: "You invest in your products, your name and your advertising. Fake shops and copycats ride on that for free, and your customers pay the price.",
    facts: [
      { value: "4.7%", label: "of goods imported into the EU are counterfeit, worth almost €99 billion", source: "OECD and EUIPO, 2025 (2021 data)", url: "https://www.oecd.org/en/publications/mapping-global-trade-in-fakes-2025_94d3b29f-en.html" },
      { value: "196M", label: "counterfeit items detained in the EU in 2025, 67% more than in 2024", source: "European Commission, October 2026", url: "https://taxation-customs.ec.europa.eu/news/eu-detains-record-196-million-counterfeit-items-worth-eur-63-billion-2025-2026-10-22_en" },
      { value: "+60%", label: "reports to the Dutch Fraud Help Desk in 2025: over 100,000 in one year", source: "Fraudehelpdesk, 2025 review", url: "https://www.fraudehelpdesk.nl/wp-content/uploads/2026/02/Terugblik-2025.pdf" },
    ],
  },
  partner: {
    kicker: "Your partner",
    title: "You focus on growth. We protect your brand.",
    lead: "Building your own brand-protection team takes time and money. With Unfake you have a dedicated partner that monitors, investigates and enforces, with software that searches and people who decide.",
    columns: [
      { title: "Your brand", items: ["Webshop and domains", "Products and photos", "Social media and ads"] },
      { title: "Unfake", items: ["Continuous monitoring", "Investigation by an analyst", "Takedown requests on your behalf", "Follow-up until it's offline"] },
      { title: "What you see", items: ["Cases with evidence in your portal", "One-click approval", "A clear monthly report"] },
    ],
    points: [
      ["AI-powered detection", "Software that keeps searching, scan after scan."],
      ["Human-led investigations", "An analyst reviews every case. AI advises, people decide."],
      ["You stay in control", "Nothing goes out without your approval."],
      ["European", "Started in the Netherlands and Belgium, with data in the EU."],
    ],
  },
  pricing: {
    kicker: "Packages",
    title: "Three packages, one way of working",
    lead: "Every package works the same way: we search, investigate and enforce, you approve. The difference is the number of brands, the frequency and the depth.",
    afterScan: "We discuss pricing after the free brand scan, once we know what is happening around your brand.",
    brands: "Brands",
    frequency: "Monitoring",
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
