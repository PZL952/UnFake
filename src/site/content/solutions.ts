import type { Locale, SolutionKey } from "../i18n";
import type { Faq } from "./faq";

/**
 * Solution (SEO landing) pages. One shape for every page and language; the page component renders them.
 * Only describe what the service does today (sources in src/discovery, review in /ops, approval in /portal).
 */
export interface Solution {
  label: string;
  metaTitle: string;
  metaDescription: string;
  title: string;
  intro: string;
  threat: string;
  impact: [string, string][];
  discover: string[];
  handle: string[];
  receive: string[];
  faqs: Faq[];
  related: SolutionKey[];
}

export const SOLUTION_HEADINGS: Record<Locale, { kicker: string; threat: string; impact: string; discover: string; handle: string; receive: string; faq: string; related: string; cta: string; ctaLead: string; breadcrumb: string; shot: string }> = {
  nl: {
    kicker: "Oplossing",
    threat: "Wat is het probleem?",
    impact: "Wat het je bedrijf kost",
    discover: "Hoe we het opsporen",
    handle: "Hoe we het onderzoeken en aanpakken",
    receive: "Wat je krijgt",
    faq: "Veelgestelde vragen",
    related: "Lees ook",
    cta: "Ontdek wat er rond jouw merk speelt",
    ctaLead: "Een gratis merkscan laat zien wat we nu al vinden. Persoonlijk beoordeeld, zonder verplichtingen.",
    breadcrumb: "Oplossingen",
    shot: "Uit het klantportaal, met fictieve voorbeeldgegevens",
  },
  en: {
    kicker: "Solution",
    threat: "What is the problem?",
    impact: "What it costs your business",
    discover: "How we detect it",
    handle: "How we investigate and act",
    receive: "What you receive",
    faq: "Frequently asked questions",
    related: "Related solutions",
    cta: "Find out what's happening around your brand",
    ctaLead: "A free brand scan shows what we can already find. Reviewed by a person, no obligation.",
    breadcrumb: "Solutions",
    shot: "From the customer portal (in Dutch), with fictitious demo data",
  },
};

const nl: Record<SolutionKey, Solution> = {
  fakeWebsites: {
    label: "Nep-webshops",
    metaTitle: "Nep-webshops met jouw merk opsporen en laten verwijderen",
    metaDescription: "Unfake spoort nep-webshops op die jouw merk, producten en foto's misbruiken, onderzoekt ze met bewijs en dient na jouw akkoord verwijderverzoeken in bij host, registrar en betaalpartij.",
    title: "Nep-webshops die jouw merk misbruiken, opsporen en aanpakken",
    intro: "Nep-webshops gebruiken je naam, je productfoto's en je reputatie om klanten op te lichten. Wij vinden ze, leggen het bewijs vast en dienen het verwijderverzoek in.",
    threat: "Een nep-webshop biedt jouw producten aan met grote kortingen, maar levert niets of namaak. De domeinnaam bevat je merk vaak niet eens, en dezelfde shop duikt onder een nieuwe naam weer op. Klanten merken het verschil pas als het te laat is.",
    impact: [
      ["Gemiste omzet", "Elke bestelling bij een nepshop is een bestelling die niet bij jou binnenkomt."],
      ["Boze klanten", "Opgelichte klanten zoeken contact met jou, niet met de oplichter."],
      ["Schade aan je naam", "Negatieve reviews en klachten komen bij jouw merk terecht."],
    ],
    discover: [
      "Google-zoekopdrachten op je merk met woorden als sale, outlet en 'officiële webshop', in meerdere talen",
      "Dagelijkse lijsten met nieuw geregistreerde domeinen en varianten van je merknaam",
      "Openbare website-scans (urlscan.io) van sites met je merk in titel of domein",
      "Shop-kenmerken: gedeelde shop-kits, ontbrekende bedrijfsgegevens en prijzen ver onder jouw prijslijst",
    ],
    handle: [
      "Een analist bekijkt de shop en onderscheidt echte resellers van nep",
      "We leggen de pagina's vast als bewijs, met SHA-256-vingerafdruk",
      "We zoeken de hostingpartij, registrar en betaalmogelijkheden van de shop op",
      "Na jouw akkoord dienen we het verwijderverzoek in en controleren we dagelijks of de shop nog online is",
    ],
    receive: ["Een zaak per shop met bewijs en de klacht die we willen sturen", "Updates over de status, van melding tot gecontroleerde verwijdering", "De shop in je maandrapport"],
    faqs: [
      ["Hoe snel is een nep-webshop offline?", "Dat beslist de hostingpartij of registrar en verschilt per partij. Wij dienen het verzoek in zodra je akkoord geeft en controleren daarna dagelijks of de shop nog online staat."],
      ["Wat als de shop een nieuwe domeinnaam neemt?", "Shops uit dezelfde shop-kit herkennen we aan gedeelde kenmerken. Nieuwe domeinen met je merknaam komen via de dagelijkse registratielijsten in beeld."],
      ["Melden jullie ook bij de betaalpartij?", "Waar dat past, ja. Naast host en registrar kan een melding bij een betaalpartij of een fraudemeldpunt de juiste route zijn."],
    ],
    related: ["domains", "counterfeits", "advertising"],
  },
  counterfeits: {
    label: "Namaakproducten",
    metaTitle: "Bescherming tegen namaak van je producten online",
    metaDescription: "Unfake zoekt online naar verdachte aanbiedingen van je producten op marketplaces en webshops, onderscheidt resellers van namaak en meldt verdachte listings na jouw akkoord.",
    title: "Namaak opsporen voordat je klanten het kopen",
    intro: "Namaak ondermijnt je prijzen, je kwaliteit en het vertrouwen in je merk. Wij zoeken verdachte aanbiedingen en melden ze via de juiste kanalen.",
    threat: "Namaak wordt online verkocht via marketplaces, social media en losse webshops, vaak met jouw officiële productfoto's. Voor een klant is een nagemaakt product op het scherm niet te onderscheiden van het echte.",
    impact: [
      ["Prijsdruk", "Verdacht goedkope aanbiedingen maken je echte prijs moeilijk uit te leggen."],
      ["Klachten over kwaliteit", "Klanten die namaak ontvangen, wijten slechte kwaliteit aan jouw merk."],
      ["Veiligheidsrisico's", "Namaak voldoet niet aan jouw normen, wat bij kinderproducten en cosmetica gevaarlijk kan zijn."],
    ],
    discover: [
      "Zoekopdrachten per marketplace, zoals AliExpress, Alibaba, DHgate, Temu, eBay en bol",
      "Google Shopping en Amazon-resultaten voor je merk",
      "Prijsvergelijking met jouw prijslijst en met andere aanbiedingen",
      "Zoeken op je officiële productfoto's om gekopieerde beelden te vinden",
    ],
    handle: [
      "Een analist beoordeelt prijs, verkoper, beschrijving en foto's van elke listing",
      "Geautoriseerde resellers en je eigen kanalen blijven buiten de zaken",
      "We leggen de listing vast als bewijs",
      "Na jouw akkoord melden we via de meldprocedure voor intellectueel eigendom van het platform",
    ],
    receive: ["Beoordeelde listings in plaats van ruwe zoekresultaten", "Een zaak per verkoper of listing met bewijs", "Overzicht van gemelde en verwijderde aanbiedingen"],
    faqs: [
      ["Kunnen jullie bewijzen dat een product nep is?", "We beoordelen wat openbaar zichtbaar is, zoals prijs, verkoper en gebruik van je foto's. We doen geen testaankopen. Of een product namaak is, beslist uiteindelijk het platform op basis van jouw rechten en ons bewijs."],
      ["Welke marketplaces bekijken jullie?", "Onder meer Amazon, bol, AliExpress, Alibaba, DHgate, eBay, Temu, Etsy, Marktplaats, 2dehands, Vinted, Shein en Wish."],
      ["Heb ik een merkregistratie nodig?", "Voor meldingen op basis van merkenrecht wel. Marketplaces vragen daar bijna altijd om."],
    ],
    related: ["marketplaces", "fakeWebsites", "impersonation"],
  },
  impersonation: {
    label: "Merkimitatie",
    metaTitle: "Merkimitatie en nepaccounts op social media aanpakken",
    metaDescription: "Unfake spoort accounts, pagina's en websites op die zich voordoen als jouw merk of je officiële content gebruiken, en meldt ze na jouw akkoord via de kanalen van het platform.",
    title: "Accounts en sites die zich voordoen als jouw merk",
    intro: "Nepaccounts en gekopieerde content lijken van jou, maar verdienen geld voor een ander. Wij vinden ze en melden ze waar ze staan.",
    threat: "Merkimitatie is elke poging om je klanten te laten denken dat ze met jou te maken hebben: een Instagram-account met 'outlet' in de naam, een Facebook-pagina met je logo, of een site die je productfoto's en teksten overneemt.",
    impact: [
      ["Verlies van vertrouwen", "Klanten kunnen niet meer zien welk account echt van jou is."],
      ["Misbruik van je marketing", "Je content en je volgers worden gebruikt om klanten weg te lokken."],
      ["Werk voor je team", "Klanten vragen je klantenservice om uitleg over acties die niet van jou zijn."],
    ],
    discover: [
      "Openbare resultaten van Instagram, Facebook en TikTok met je merk en woorden als sale en korting",
      "Kenmerken van accounts, zoals een naam die op jouw merk lijkt en je eigen officiële accounts als vergelijking",
      "Zoeken op je officiële productfoto's om gekopieerde beelden te vinden",
      "Advertenties die je merknaam of beelden gebruiken",
    ],
    handle: [
      "Je eigen accounts en die van partners worden herkend en uitgesloten",
      "Een analist beoordeelt elk account of elke pagina en legt het vast",
      "We kiezen de meldroute: merkinbreuk, imitatie of auteursrecht op je foto's",
      "Na jouw akkoord melden we via het meldformulier van het platform",
    ],
    receive: ["Een overzicht van verdachte accounts en pagina's", "Bewijs per zaak, ook van gekopieerde foto's", "Opvolging tot het platform heeft beslist"],
    faqs: [
      ["Kijken jullie ook in besloten groepen of berichten?", "Nee. We bekijken alleen openbaar toegankelijke pagina's en loggen nooit in bij een platform."],
      ["Wat als een fan-account mijn merk gebruikt?", "Niet elk gebruik van je merk is misbruik. Een analist kijkt of er wordt verkocht of misleid, en we melden niets zonder jouw akkoord."],
      ["Welke platforms bekijken jullie?", "Instagram, Facebook en TikTok, via openbare zoekresultaten. Advertenties op Facebook en Instagram via de Meta-advertentiebibliotheek."],
    ],
    related: ["advertising", "fakeWebsites", "counterfeits"],
  },
  advertising: {
    label: "Frauduleuze advertenties",
    metaTitle: "Frauduleuze advertenties met jouw merk opsporen",
    metaDescription: "Unfake controleert de openbare advertentiebibliotheken van Meta en Google op advertenties die je merknaam of beelden misbruiken en legt adverteerder en bestemming vast als bewijs.",
    title: "Advertenties die jouw merk gebruiken om klanten weg te lokken",
    intro: "Oplichters betalen voor advertenties met jouw naam en beelden. Wij zoeken ze in de openbare advertentiebibliotheken en zorgen dat ze gemeld worden.",
    threat: "Een frauduleuze advertentie belooft jouw product met hoge korting en stuurt klanten naar een nep-webshop. Omdat de advertentie betaald is, staat hij vaak boven je eigen kanalen.",
    impact: [
      ["Hogere advertentiekosten", "Je concurreert met oplichters om dezelfde klanten en zoektermen."],
      ["Klanten bij de verkeerde shop", "Elke klik op een nepadvertentie is een klant die bij jou had kunnen kopen."],
      ["Verwarring over je acties", "Klanten weten niet meer welke aanbieding echt is."],
    ],
    discover: [
      "De Meta-advertentiebibliotheek (Facebook en Instagram), via de officiële API",
      "De openbare advertentiegegevens van Google (Google Ads Transparency Center)",
      "Vergelijking van adverteerder en bestemming met je eigen bedrijf en domeinen",
      "Signalen zoals kortingsteksten en adverteerders die op jouw merk lijken",
    ],
    handle: [
      "Advertenties van jou, je bureau of je tools worden herkend en niet gemeld",
      "Een analist beoordeelt de advertentie, de adverteerder en de bestemming",
      "We leggen de advertentie en de bestemmingspagina vast",
      "Na jouw akkoord melden we de advertentie en, waar nodig, de shop erachter",
    ],
    receive: ["De advertentie met link naar de openbare bibliotheek", "Adverteerder en bestemming in één zaak", "Opvolging van de melding"],
    faqs: [
      ["Zien jullie alle advertenties?", "We zien wat Meta en Google openbaar maken in hun advertentiebibliotheken. Wat daar niet staat, zien wij ook niet."],
      ["Worden mijn eigen advertenties gemeld?", "Nee. Je eigen adverteerders en die van je bureau worden herkend en uitgesloten."],
      ["Hebben jullie een partnerschap met Meta of Google?", "Nee. We gebruiken hun openbare advertentiegegevens en melden via hun openbare kanalen."],
    ],
    related: ["impersonation", "fakeWebsites", "domains"],
  },
  domains: {
    label: "Domeinmonitoring",
    metaTitle: "Domeinmonitoring: lookalike- en tikfoutdomeinen bewaken",
    metaDescription: "Unfake bewaakt varianten van je merknaam en nieuw geregistreerde domeinen, beoordeelt wat er op staat en houdt lege of onbereikbare lookalikes op een volglijst.",
    title: "Lookalike-domeinen in beeld voordat ze schade aanrichten",
    intro: "Een domein dat op het jouwe lijkt, is vaak de eerste stap naar een nep-webshop of phishing. Wij houden nieuwe registraties en varianten van je naam in de gaten.",
    threat: "Oplichters registreren domeinen met tikfouten, andere extensies of toevoegingen als -outlet en -sale. Soms staat er direct een shop op, soms ligt het domein eerst stil.",
    impact: [
      ["Misleide klanten", "Een domein dat op het jouwe lijkt, wekt vertrouwen dat het niet verdient."],
      ["Phishing en fraude", "Lookalike-domeinen worden ook gebruikt voor e-mail uit naam van je merk."],
      ["Terugkerende shops", "Nieuwe domeinen maken het makkelijk om na een verwijdering opnieuw te beginnen."],
    ],
    discover: [
      "Varianten van je merknaam: tikfouten, extensies en toevoegingen per land en product",
      "Dagelijkse lijsten met nieuw geregistreerde domeinen",
      "DNS- en registratiegegevens (RDAP) van elk domein",
      "Openbare website-scans van sites met je merk in titel of domein",
    ],
    handle: [
      "We bekijken wat er op het domein staat: shop, doorverwijzing, te koop of leeg",
      "Een analist beoordeelt actieve sites; lege of onbereikbare lookalikes gaan op een volglijst",
      "We zoeken de registrar en hostingpartij op voor een eventuele melding",
      "Na jouw akkoord melden we misbruik bij de registrar of host",
    ],
    receive: ["Een beoordeling per relevant domein", "Een volglijst van domeinen die we blijven controleren", "Meldingen bij registrar of host wanneer er misbruik is"],
    faqs: [
      ["Melden jullie elk domein dat op mijn merk lijkt?", "Nee. Een domein registreren is niet altijd misbruik. We melden pas als er iets op staat dat je merk misbruikt, en alleen na jouw akkoord."],
      ["Kunnen jullie een domein voor mij terughalen?", "Een domeinclaim via een geschillenprocedure is iets anders dan een misbruikmelding. Dat doen we niet zelf; we kunnen je wel het bewijs leveren."],
      ["Welke extensies bekijken jullie?", "Varianten op gangbare en nieuwe extensies, en alle nieuwe registraties in de dagelijkse lijsten die we gebruiken."],
    ],
    related: ["fakeWebsites", "impersonation", "advertising"],
  },
  marketplaces: {
    label: "Marketplace-bescherming",
    metaTitle: "Marketplace-bescherming tegen namaak en onbevoegde verkopers",
    metaDescription: "Unfake zoekt verdachte listings van je merk op Amazon, bol, AliExpress, Alibaba, DHgate, eBay, Temu en meer, onderscheidt resellers van namaak en meldt na jouw akkoord.",
    title: "Jouw merk op marketplaces, zonder namaak ertussen",
    intro: "Marketplaces maken verkopen makkelijk, ook voor wie jouw producten namaakt. Wij zoeken verdachte listings en melden ze via de procedures van het platform.",
    threat: "Op grote marketplaces verschijnen dagelijks nieuwe verkopers. Tussen echte resellers staan aanbiedingen die verdacht goedkoop zijn, je foto's gebruiken of zonder toestemming je merknaam voeren.",
    impact: [
      ["Oneerlijke concurrentie", "Je echte resellers verliezen omzet aan aanbiedingen die niet kloppen."],
      ["Merkbeleving", "Een marketplace vol twijfelachtige listings maakt je merk goedkoper in de ogen van klanten."],
      ["Lastig te overzien", "Zelf alle platforms afzoeken kost elke week uren."],
    ],
    discover: [
      "Amazon-resultaten via onze dataleverancier",
      "Openbare zoekresultaten per marketplace: bol, AliExpress, Alibaba, DHgate, eBay, Temu, Etsy, Marktplaats, 2dehands, Vinted, Shein en Wish",
      "Google Shopping-aanbiedingen en prijsvergelijking",
      "Zoeken op je productfoto's",
    ],
    handle: [
      "Dezelfde aanbieding in meerdere landen of talen telt maar één keer",
      "Een analist beoordeelt prijs, verkoper en foto's en haalt geautoriseerde resellers eruit",
      "We leggen de listing vast als bewijs",
      "Na jouw akkoord melden we via de IE-meldprocedure van het platform",
    ],
    receive: ["Een overzicht van verdachte listings per platform", "Een zaak per verkoper of listing", "Opvolging tot het platform heeft beslist"],
    faqs: [
      ["Hebben jullie een officiële koppeling met deze marketplaces?", "Nee. Behalve Amazon, waarvoor we productdata van een dataleverancier gebruiken, vinden we listings via openbare zoekresultaten. We hebben geen partnerschap met de platforms."],
      ["Wat gebeurt er met mijn geautoriseerde resellers?", "Die geef je aan ons door, zodat ze buiten de zaken blijven."],
      ["Kunnen jullie verkopers ook in China aanpakken?", "We melden listings op platforms als AliExpress, Alibaba en DHgate via hun eigen meldprocedures. Juridische stappen in China vallen buiten onze dienst."],
    ],
    related: ["counterfeits", "fakeWebsites", "impersonation"],
  },
};

const en: Record<SolutionKey, Solution> = {
  fakeWebsites: {
    label: "Fake websites",
    metaTitle: "Fake website protection: find and take down fake web shops",
    metaDescription: "Unfake detects fake web shops that misuse your brand, products and photos, investigates them with evidence and, with your approval, files takedown requests with hosts, registrars and payment providers.",
    title: "Fake web shops selling your brand, found and dealt with",
    intro: "Fake web shops use your name, your product photos and your reputation to scam customers. We find them, capture the evidence and file the takedown request.",
    threat: "A fake web shop offers your products at steep discounts but delivers nothing or a counterfeit. The domain often doesn't even contain your brand, and the same shop reappears under a new name. Customers only notice when it's too late.",
    impact: [
      ["Lost revenue", "Every order placed with a fake shop is an order you didn't get."],
      ["Angry customers", "Scammed customers contact you, not the scammer."],
      ["Damage to your name", "Negative reviews and complaints end up with your brand."],
    ],
    discover: [
      "Google searches on your brand with words like sale, outlet and 'official store', in several languages",
      "Daily lists of newly registered domains and variations of your brand name",
      "Public website scans (urlscan.io) of sites with your brand in the title or domain",
      "Shop signals: shared shop templates, missing company details and prices far below your price list",
    ],
    handle: [
      "An analyst reviews the shop and separates genuine resellers from fakes",
      "We capture the pages as evidence, with a SHA-256 fingerprint",
      "We identify the shop's host, registrar and payment options",
      "With your approval we file the takedown request and check daily whether the shop is still online",
    ],
    receive: ["A case per shop with evidence and the complaint we propose to send", "Status updates from reported to verified removal", "The shop in your monthly report"],
    faqs: [
      ["How fast is a fake web shop taken offline?", "That's up to the hosting provider or registrar and varies between them. We file the request as soon as you approve and then check daily whether the shop is still online."],
      ["What if the shop moves to a new domain?", "Shops built from the same template are recognised by shared signals. New domains containing your brand name show up in the daily registration lists."],
      ["Do you also report to payment providers?", "Where appropriate, yes. Besides the host and registrar, a report to a payment provider or a fraud reporting service can be the right route."],
    ],
    related: ["domains", "counterfeits", "advertising"],
  },
  counterfeits: {
    label: "Counterfeit products",
    metaTitle: "Counterfeit protection for your products online",
    metaDescription: "Unfake searches marketplaces and web shops for suspicious offers of your products, separates resellers from counterfeits and reports suspicious listings with your approval.",
    title: "Find counterfeits of your products before your customers buy them",
    intro: "Counterfeits undermine your prices, your quality and trust in your brand. We search for suspicious offers and report them through the right channels.",
    threat: "Counterfeits are sold online through marketplaces, social media and standalone web shops, often using your official product photos. On screen, a customer can't tell a fake from the real thing.",
    impact: [
      ["Price pressure", "Suspiciously cheap offers make your real price harder to justify."],
      ["Quality complaints", "Customers who receive a fake blame your brand for poor quality."],
      ["Safety risks", "Counterfeits don't meet your standards, which can be dangerous for children's products and cosmetics."],
    ],
    discover: [
      "Searches per marketplace, such as AliExpress, Alibaba, DHgate, Temu, eBay and bol",
      "Google Shopping and Amazon results for your brand",
      "Price comparison with your price list and with other offers",
      "Searches on your official product photos to find copied images",
    ],
    handle: [
      "An analyst assesses the price, seller, description and photos of every listing",
      "Authorised resellers and your own channels are left out of the cases",
      "We capture the listing as evidence",
      "With your approval we report through the platform's intellectual property procedure",
    ],
    receive: ["Reviewed listings instead of raw search results", "A case per seller or listing, with evidence", "An overview of reported and removed offers"],
    faqs: [
      ["Can you prove a product is fake?", "We assess what is publicly visible, such as price, seller and use of your photos. We don't make test purchases. Whether a product is counterfeit is ultimately decided by the platform, based on your rights and our evidence."],
      ["Which marketplaces do you cover?", "Among others Amazon, bol, AliExpress, Alibaba, DHgate, eBay, Temu, Etsy, Marktplaats, 2dehands, Vinted, Shein and Wish."],
      ["Do I need a registered trademark?", "For trademark-based reports, yes. Marketplaces almost always ask for one."],
    ],
    related: ["marketplaces", "fakeWebsites", "impersonation"],
  },
  impersonation: {
    label: "Brand impersonation",
    metaTitle: "Brand impersonation and fake social media accounts",
    metaDescription: "Unfake detects accounts, pages and websites posing as your brand or using your official content, and reports them through the platform's channels with your approval.",
    title: "Accounts and sites pretending to be your brand",
    intro: "Fake accounts and copied content look like you but sell for someone else. We find them and report them where they are.",
    threat: "Brand impersonation is any attempt to make your customers believe they're dealing with you: an Instagram account with 'outlet' in its name, a Facebook page with your logo, or a site copying your product photos and copy.",
    impact: [
      ["Loss of trust", "Customers can no longer tell which account is really yours."],
      ["Your marketing, misused", "Your content and your audience are used to lure customers away."],
      ["Work for your team", "Customers ask your support team about promotions that aren't yours."],
    ],
    discover: [
      "Public Instagram, Facebook and TikTok results with your brand and words like sale and discount",
      "Account signals, such as a name resembling your brand, compared with your own official accounts",
      "Searches on your official product photos to find copied images",
      "Ads that use your brand name or images",
    ],
    handle: [
      "Your own accounts and your partners' accounts are recognised and excluded",
      "An analyst reviews each account or page and captures it",
      "We choose the right route: trademark, impersonation or copyright in your photos",
      "With your approval we report through the platform's reporting form",
    ],
    receive: ["An overview of suspicious accounts and pages", "Evidence per case, including copied photos", "Follow-up until the platform has decided"],
    faqs: [
      ["Do you look inside private groups or messages?", "No. We only look at publicly accessible pages and never log in to a platform."],
      ["What if a fan account uses my brand?", "Not every use of your brand is abuse. An analyst checks whether there is selling or deception, and we never report anything without your approval."],
      ["Which platforms do you cover?", "Instagram, Facebook and TikTok, through public search results. Ads on Facebook and Instagram through the Meta Ad Library."],
    ],
    related: ["advertising", "fakeWebsites", "counterfeits"],
  },
  advertising: {
    label: "Fraudulent advertising",
    metaTitle: "Detect fraudulent ads using your brand",
    metaDescription: "Unfake checks the public ad libraries of Meta and Google for ads misusing your brand name or images, and captures the advertiser and landing page as evidence.",
    title: "Ads that use your brand to lure customers away",
    intro: "Scammers pay for ads with your name and images. We find them in the public ad libraries and make sure they get reported.",
    threat: "A fraudulent ad promises your product at a big discount and sends customers to a fake web shop. Because the ad is paid for, it often appears above your own channels.",
    impact: [
      ["Higher ad costs", "You compete with scammers for the same customers and keywords."],
      ["Customers at the wrong shop", "Every click on a fake ad is a customer who could have bought from you."],
      ["Confusion about your offers", "Customers no longer know which promotion is real."],
    ],
    discover: [
      "The Meta Ad Library (Facebook and Instagram), through the official API",
      "Google's public advertising data (Google Ads Transparency Center)",
      "Comparison of advertiser and landing page with your own company and domains",
      "Signals such as discount wording and advertisers resembling your brand",
    ],
    handle: [
      "Ads from you, your agency or your tools are recognised and not reported",
      "An analyst assesses the ad, the advertiser and the landing page",
      "We capture the ad and the landing page",
      "With your approval we report the ad and, where needed, the shop behind it",
    ],
    receive: ["The ad with a link to the public library", "Advertiser and landing page in one case", "Follow-up of the report"],
    faqs: [
      ["Do you see every ad?", "We see what Meta and Google publish in their ad libraries. What isn't there, we can't see either."],
      ["Will my own ads be reported?", "No. Your own advertisers and your agency's are recognised and excluded."],
      ["Do you have a partnership with Meta or Google?", "No. We use their public advertising data and report through their public channels."],
    ],
    related: ["impersonation", "fakeWebsites", "domains"],
  },
  domains: {
    label: "Domain monitoring",
    metaTitle: "Domain monitoring for lookalike and typo domains",
    metaDescription: "Unfake monitors variations of your brand name and newly registered domains, assesses what's on them and keeps empty or unreachable lookalikes on a watchlist.",
    title: "Lookalike domains on your radar before they cause harm",
    intro: "A domain resembling yours is often the first step towards a fake shop or phishing. We keep an eye on new registrations and variations of your name.",
    threat: "Scammers register domains with typos, other extensions or additions like -outlet and -sale. Sometimes a shop goes live right away; sometimes the domain sits idle first.",
    impact: [
      ["Misled customers", "A domain that looks like yours earns trust it doesn't deserve."],
      ["Phishing and fraud", "Lookalike domains are also used to send email in your brand's name."],
      ["Returning shops", "New domains make it easy to start again after a takedown."],
    ],
    discover: [
      "Variations of your brand name: typos, extensions and additions per country and product",
      "Daily lists of newly registered domains",
      "DNS and registration data (RDAP) for every domain",
      "Public website scans of sites with your brand in the title or domain",
    ],
    handle: [
      "We check what's on the domain: a shop, a redirect, a for-sale page or nothing",
      "An analyst reviews active sites; empty or unreachable lookalikes go on a watchlist",
      "We identify the registrar and hosting provider for any report",
      "With your approval we report abuse to the registrar or host",
    ],
    receive: ["An assessment per relevant domain", "A watchlist of domains we keep checking", "Reports to the registrar or host when there is abuse"],
    faqs: [
      ["Do you report every domain that resembles my brand?", "No. Registering a domain isn't always abuse. We only report when there's something on it that misuses your brand, and only with your approval."],
      ["Can you recover a domain for me?", "A domain dispute procedure is different from an abuse report. We don't file those ourselves, but we can supply the evidence."],
      ["Which extensions do you cover?", "Variations on common and new extensions, plus every new registration in the daily lists we use."],
    ],
    related: ["fakeWebsites", "impersonation", "advertising"],
  },
  marketplaces: {
    label: "Marketplace protection",
    metaTitle: "Marketplace protection against counterfeits and unauthorised sellers",
    metaDescription: "Unfake finds suspicious listings of your brand on Amazon, bol, AliExpress, Alibaba, DHgate, eBay, Temu and more, separates resellers from counterfeits and reports with your approval.",
    title: "Your brand on marketplaces, without the fakes next to it",
    intro: "Marketplaces make selling easy, including for those who copy your products. We find suspicious listings and report them through the platform's procedures.",
    threat: "New sellers appear on large marketplaces every day. Among genuine resellers are offers that are suspiciously cheap, use your photos or carry your brand name without permission.",
    impact: [
      ["Unfair competition", "Your genuine resellers lose sales to offers that don't add up."],
      ["Brand perception", "A marketplace full of doubtful listings cheapens your brand in customers' eyes."],
      ["Hard to keep track", "Searching every platform yourself takes hours every week."],
    ],
    discover: [
      "Amazon results through our data provider",
      "Public search results per marketplace: bol, AliExpress, Alibaba, DHgate, eBay, Temu, Etsy, Marktplaats, 2dehands, Vinted, Shein and Wish",
      "Google Shopping offers and price comparison",
      "Searches on your product photos",
    ],
    handle: [
      "The same listing in several languages or countries counts once",
      "An analyst assesses price, seller and photos and removes authorised resellers",
      "We capture the listing as evidence",
      "With your approval we report through the platform's IP procedure",
    ],
    receive: ["An overview of suspicious listings per platform", "A case per seller or listing", "Follow-up until the platform has decided"],
    faqs: [
      ["Do you have an official integration with these marketplaces?", "No. Apart from Amazon, where we use product data from a data provider, we find listings through public search results. We have no partnership with the platforms."],
      ["What happens to my authorised resellers?", "You share them with us so they stay out of the cases."],
      ["Can you act against sellers in China?", "We report listings on platforms such as AliExpress, Alibaba and DHgate through their own procedures. Legal action in China is outside our service."],
    ],
    related: ["counterfeits", "fakeWebsites", "impersonation"],
  },
};

export const SOLUTIONS: Record<Locale, Record<SolutionKey, Solution>> = { nl, en };
