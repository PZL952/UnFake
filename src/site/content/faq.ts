import type { Locale } from "../i18n";

/** Home-page FAQ. Answers describe the service as it runs today; keep them in step with docs/WEBSITE.md. */
export type Faq = [question: string, answer: string];

const nl: Faq[] = [
  [
    "Wat is online merkbescherming?",
    "Online merkbescherming is het opsporen en aanpakken van misbruik van je merk op internet: nep-webshops, namaakproducten op marketplaces, accounts die zich als jouw merk voordoen, misleidende advertenties en lookalike-domeinen. Unfake combineert software die zoekt met mensen die onderzoeken en handhaven.",
  ],
  [
    "Wat monitort Unfake?",
    "Lookalike- en nieuw geregistreerde domeinen, Google en Google Shopping, Amazon en andere marketplaces zoals bol, AliExpress, Alibaba, DHgate, eBay en Temu, openbare pagina's op Instagram, Facebook en TikTok, en advertenties in de openbare bibliotheken van Meta en Google. Ook zoeken we op je eigen productfoto's. We kijken alleen naar openbaar toegankelijke informatie.",
  ],
  [
    "Wat zit er in een gratis merkscan?",
    "We scannen je merk eenmalig op lookalike-domeinen, nep-webshops, verdachte zoekresultaten, marketplaces en social media. Een analist bekijkt de resultaten en je krijgt een overzicht van wat we vonden, ook als er niets verdachts tussen zit. Meestal hoor je binnen een paar werkdagen van ons.",
  ],
  [
    "Hoe worden verdachte vondsten gecontroleerd?",
    "Regels en AI geven elke vondst een score met uitleg. Die beoordeling is advies. Een analist bekijkt de vondst zelf, haalt echte resellers en je eigen kanalen eruit en legt bewijs vast. Pas daarna wordt een vondst een zaak.",
  ],
  [
    "Kan Unfake nep-webshops offline laten halen?",
    "We dienen verwijderverzoeken in bij de hostingpartij, de registrar, het platform of de betaalpartij, met bewijs en op basis van jouw machtiging. Die partijen beslissen zelf of ze de inhoud verwijderen, dus een garantie kan niemand geven. We controleren dagelijks of gemelde inhoud nog online staat en zetten een zaak pas op 'verwijderd' als we dat zelf hebben vastgesteld.",
  ],
  [
    "Kan Unfake namaak op marketplaces onderzoeken?",
    "Ja. We zoeken listings van je merk op marketplaces en vergelijken onder meer prijs, verkoper en productfoto's. We beoordelen wat openbaar zichtbaar is; we doen geen testaankopen. Een listing die we verdacht vinden, melden we na jouw akkoord via de meldprocedure van het platform.",
  ],
  [
    "Welke machtiging is nodig?",
    "Om namens je merk op te treden heb je een schriftelijke machtiging nodig, die je in het portaal tekent, en de gegevens van je merkregistratie. Zonder geldige machtiging dienen we niets in.",
  ],
  [
    "Wat gebeurt er als een verkoper legitiem is?",
    "Dan nemen we die verkoper niet mee in de zaken. Je kunt je geautoriseerde verkopers en eigen kanalen aan ons doorgeven, zodat ze niet opnieuw als verdacht opduiken.",
  ],
  [
    "Heb ik een geregistreerd merk nodig?",
    "Voor de meeste meldingen op basis van merkenrecht wel. Zonder geregistreerd merk zijn soms andere routes mogelijk, zoals een melding van fraude of van auteursrecht op je eigen foto's en teksten. We bespreken per zaak welke route past.",
  ],
  [
    "Kan Unfake internationale markten monitoren?",
    "Domeinen, marketplaces en social media bekijken we wereldwijd. Zoekresultaten bekijken we standaard voor Nederland en België, in het Nederlands en Engels. Andere landen, zoals Duitsland, Frankrijk en het Verenigd Koninkrijk, kunnen per merk worden ingesteld. Voor meer landen is er Enterprise.",
  ],
  [
    "Hoe werkt doorlopende monitoring?",
    "Je merk wordt automatisch opnieuw gescand: wekelijks bij Protect, dagelijks bij Growth. Nieuwe vondsten worden beoordeeld, je ziet zaken in je portaal en je krijgt een maandrapport. Gemelde zaken controleren we dagelijks opnieuw.",
  ],
  [
    "Hoe worden mijn gegevens beschermd?",
    "Je gegevens staan in een database in de EU. Elke klant ziet alleen de eigen merken en zaken; dat wordt op de server en in de database afgedwongen. Persoonsgegevens uit WHOIS- en RDAP-registraties slaan we niet op. Meer staat in de privacyverklaring.",
  ],
];

const en: Faq[] = [
  [
    "What is online brand protection?",
    "Online brand protection means finding and acting on misuse of your brand online: fake web shops, counterfeit products on marketplaces, accounts posing as your brand, misleading ads and lookalike domains. Unfake combines software that searches with people who investigate and enforce.",
  ],
  [
    "What does Unfake monitor?",
    "Lookalike and newly registered domains, Google and Google Shopping, Amazon and other marketplaces such as bol, AliExpress, Alibaba, DHgate, eBay and Temu, public pages on Instagram, Facebook and TikTok, and ads in the public libraries of Meta and Google. We also search on your own product photos. We only look at publicly accessible information.",
  ],
  [
    "What is included in a free brand scan?",
    "We run a one-off scan of your brand for lookalike domains, fake web shops, suspicious search results, marketplaces and social media. An analyst reviews the results and you receive an overview of what we found, including when nothing looks suspicious. You'll usually hear from us within a few working days.",
  ],
  [
    "How are suspicious findings verified?",
    "Rules and AI give every finding a score with an explanation. That assessment is advisory. An analyst reviews the finding, removes genuine resellers and your own channels, and captures evidence. Only then does a finding become a case.",
  ],
  [
    "Can Unfake remove fake websites?",
    "We submit takedown requests to the hosting provider, registrar, platform or payment provider, with evidence and under your authorisation. Those parties decide whether to remove the content, so nobody can guarantee removal. We check daily whether reported content is still online and only mark a case 'removed' once we have verified it ourselves.",
  ],
  [
    "Can Unfake investigate counterfeit marketplace listings?",
    "Yes. We search marketplaces for listings of your brand and compare price, seller and product photos, among other signals. We assess what is publicly visible; we don't make test purchases. Listings we consider suspicious are reported, with your approval, through the platform's own reporting procedure.",
  ],
  [
    "What authorisation is required?",
    "To act on behalf of your brand we need a written authorisation, which you sign in the portal, and your trademark registration details. Without a valid authorisation we don't submit anything.",
  ],
  [
    "What happens when a reseller is legitimate?",
    "They are left out of the cases. You can share your authorised sellers and own channels with us so they don't come up as suspicious again.",
  ],
  [
    "Do I need a registered trademark?",
    "For most trademark-based reports, yes. Without a registered trademark other routes are sometimes possible, such as a fraud report or a copyright claim on your own photos and copy. We discuss the right route for each case.",
  ],
  [
    "Can Unfake monitor international markets?",
    "Domains, marketplaces and social media are checked worldwide. Search results are checked for the Netherlands and Belgium by default, in Dutch and English. Other countries, such as Germany, France and the United Kingdom, can be set up per brand. For more countries there is Enterprise.",
  ],
  [
    "How does ongoing monitoring work?",
    "Your brand is rescanned automatically: weekly on Protect, daily on Growth. New findings are reviewed, you see cases in your portal and you receive a monthly report. Reported cases are rechecked daily.",
  ],
  [
    "How is customer data protected?",
    "Your data is stored in a database in the EU. Each customer only sees their own brands and cases, enforced on the server and in the database. We don't store personal data from WHOIS or RDAP records. See the privacy policy for details.",
  ],
];

export const FAQ: Record<Locale, Faq[]> = { nl, en };
