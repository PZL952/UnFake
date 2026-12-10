# Advanced discovery plan: nepwebshops en marktplaatsen (2026-12-10)

Onderzoek en plan ter goedkeuring. Niets in de engine, de dashboards of productie is veranderd. Alle cijfers hieronder
komen uit echte metingen van vandaag of uit eerdere benchmarks in deze repo (bron staat erbij). Waar iets niet gemeten
is, staat dat er expliciet bij. Ruwe data: `docs/benchmark/advanced-discovery-2026-12-10.json`, scripts:
`scripts/advanced-discovery/`.

Betaalde onderzoekskosten van deze ronde: **$0,12 DataForSEO** (budget $5, goedgekeurd 2026-12-10). Geen
abonnementen afgesloten.

---

## 0. Samenvatting en besluiten

**Nepwebshops**

| # | Wat | Advies | Waarom (gemeten) | Kosten |
|---|---|---|---|---|
| W1 | **Certificate Transparency (CT) op merknaam**, los van de volledige scan | **GO** | 25 van de 29 nog bereikbare bekende nepshops hebben een CT-certificaat, ook op .de/.at/.cz waar geen NRD-lijst bestaat. Certificaat op de registratiedag (4 van 4 recente gevallen). 17,5 uur van één CT-log: 16 lookalikes die de scans van 12-07 niet hadden. | ~€4–5/mnd Vercel-rekentijd (gemeten), geen leverancier. **Besluit 2026-12-10: geen Merklemap; eigen monitor op publieke logs, zie [CT_MONITOR.md](CT_MONITOR.md)** |
| W2 | **Gerelateerde shops via vingerafdrukken en netwerk** (urlscan-zoekopdrachten, gedeelde template-id's, eigen register over klanten heen) | **GO** | Eén IP van een bekende air up-nepshop host 24 nepshops van andere merken; de drie Little Dutch-nepshops zonder merknaam in het domein delen één gelekte template-id. | Gratis |
| W3 | **Gerenderde inspectie via urlscan/Cloudflare URL Scanner** voor onleesbare sites + herhaalde controle | **GO** | 13 van 25 bereikbare nepshops gaven onze gewone fetch een 403/406/522/time-out. | Gratis tier |
| W4 | Meta Ad Library in productie valideren (bestaat al) | **GO (eerst)** | Nooit in productie gedraaid (token alleen in Vercel). | Gratis |
| W5 | Google Ads Transparency uitbreiden naar elk verdacht domein (PLAN 16) | **NO-GO** | 0 van 28 bekende nepshops had Google-advertenties (NL/BE/DE); controle: air-up.com en loopearplugs.com 40 elk. | — |
| W6 | Betaalde NRD-feeds (WhoisFreaks, WhoisXML, dns0 NOD) en ICANN CZDS | **NO-GO** | CT dekt live shops incl. ccTLD's; NRD voegt vooral domeinen zonder website toe. €200–700/mnd. | — |
| W7 | TikTok Commercial Content API | **CONDITIONAL GO** (alleen aanvragen + testen) | Gratis, EU-data; of de landingspagina erin zit is niet gedocumenteerd. | Gratis |
| W8 | Fraudefeeds (ScamAdviser, phishing-feeds, Watchlist Internet) | **NO-GO** (betaald) / later kijken (gratis lijsten) | Phishing-feeds gaan over inloggegevens; eerdere test phishdestroy gaf 2 nieuwe domeinen op 34. ScamAdviser verkoopt zelf brand-protection-diensten. | — |
| W9 | Eigen browser-sandbox, categoriewoorden in CT, internetbrede crawl | **NO-GO** | Veiligheidslast; "baby" alleen al ~8.000 CT-namen per dag. | — |

**Marktplaatsen**

| # | Wat | Advies | Waarom | Kosten |
|---|---|---|---|---|
| M1 | **Wekelijkse marktplaatsronde via Google Afbeeldingen `site:`** + AI-oordeel "zelfde ontwerp" (advies) | **GO** | Gemeten in MARKET_BENCH: 12 marktplaatsen, 93,5% precisie / 73,5% recall op "zelfde ontwerp". | ~$0,74 per merk per maand |
| M2 | **eBay Browse API** (officieel): trefwoord + zoeken op foto + verkopersmonitoring | **GO** (na gratis developer-account) | Officiële API met verkoper, foto, `itemCreationDate`, filter op tot 250 verkopers. | Gratis (daglimiet per app, verhoogbaar via eBay's Application Growth Check) |
| M3 | Amazon via DataForSEO (bestaat al): uitbreiden met .de/.fr, ontwerp-zoekopdracht en verkopers per verdacht ASIN | **GO (klein)** | Native zoeken zonder merk (amazon.nl/.de) geeft 18–120 resultaten per query: vooral generieke concurrenten en "compatible"-accessoires; 0–12 met merknaam. Waarde zit in .de en in verkopers, niet in meer queries. | ~$0,10 per merk per maand |
| M4 | bol.com Marketing Catalog API | **CONDITIONAL GO** | Officieel, trefwoord-zoeken + aanbieder via `offers/best`; vereist affiliate-account en check van de voorwaarden. | Gratis |
| M5 | AliExpress affiliate API, Etsy Open API | **CONDITIONAL** | Officieel maar bedoeld voor affiliate/verkopers; Etsy verbiedt "analytics" zonder schriftelijke toestemming. Eerst toestemming vragen. | Gratis |
| M6 | Alibaba, 1688, Taobao, Temu, SHEIN, DHgate, TikTok Shop native | **NO-GO** (native) | Geen toegestane zoek-API voor derden; scrapen verboden. Alleen via de Google-index (M1). Taobao/1688 geven daar bijna geen losse listings. | — |
| M7 | Commerciële scrapers (Bright Data, Oxylabs, Apify-actors) | **NO-GO** | Omzeilen de voorwaarden van de marktplaatsen; juridisch en reputatierisico voor een brand-protection-dienst. | — |
| M8 | Nieuwe AI-modellen, DINO, logo-detectie, eigen model | **NO-GO** | MARKET_BENCH: DINO AUC 0,64, logo-detectie kent de merken niet. OpenAI vision volstaat. | — |

**Kleinste combinatie met de grootste winst:** W1 (CT) + W2 (pivots) + W3 (gerenderde inspectie) voor webshops,
M1 (Google Afbeeldingen-ronde) + M2 (eBay) voor marktplaatsen. Samen ~€55–65 per maand bij 10 klanten, ~€100 bij 100.
De echte kostenpost is handmatige beoordeling (sectie 11).

---

## 1. Huidige engine: wat er is en wat echt draait

Bron: `src/discovery/pipeline.ts` (main e830094), PLAN.md, scanmetrics uit eerdere productieruns (projectnotities: Loop-scan
2026-12-09 na PR #60). Ik heb vandaag geen toegang tot de productiedatabase gehad (de container kan Postgres niet
bereiken); "draait in productie" betekent hieronder: gezien in een productiescan of de metrics daarvan.

| Stap | Bron | In code | Draait in productie? |
|---|---|---|---|
| 0 | Eigen kanalen van het merk van de officiële site | ja | ja |
| 1 | Lookalike-domeinen (permutaties) → DNS-delegatie | ja | ja |
| 2 | WhoisDS gratis NRD-lijst | ja | onbekend in prod. Gemeten vandaag: **vaste 70.000 namen per dag (steekproef)**, alleen de laatste ~3 dagen downloadbaar (11-26, 11-27, 10-30 gaven 0 bytes). Geen ccTLD's als .nl/.be. |
| 2b | urlscan.io publieke zoekopdracht (titel/host) | ja | ja, zonder API-sleutel (PLAN 8: sleutel nog niet gezet) |
| 3 | DataForSEO Google organic (+ `site:` per 11 marktplaatsen + 3 social), Shopping, Amazon (.nl) | ja | ja |
| 3a | Foto-zoeken: DataForSEO search-by-image (+ image-blok), Cloud Vision, Lens; SSCD-check | ja | ja sinds PR #60 (Vision+Lens 12 elk, SSCD 60/60 in de Loop-scan) |
| 3a' | Reverse IP (hackertarget) vanaf sterke vondsten van eerdere scans | ja | **nooit gezien**: vereist een eerdere vondst ≥45 en de gratis quota (50/dag) was in tests op |
| 3b | Meta Ad Library | ja | **nooit gevalideerd** in productie (PLAN "Now" 1) |
| 3c/5 | Google Ads Transparency (max 3 domeinen) | ja | ja |
| 4 | Inspectie: `safeFetch`, geen JavaScript, max 40 pagina's per scan, urlscan-screenshot voor listings | ja | ja |
| — | Monitoring = **volledige scan** elke N uur (`scheduleMonitoring`) | ja | niet uitgevoerd: geen betalende klant met monitoring aan |

**Hoe afhankelijk zijn we van Google?** Op de 9 baseline-scans van 2026-12-07 (200 items in de reviewrij,
`/mnt/project-files/engine-quality-2026-12-07/baseline/`): Google organic 87 (43%), DNS-permutaties 79 (40%),
Google search-by-image 26 (13%), WhoisDS 8 (4%), Google Ads 1. **57% van de rij komt via Google**, 40% via onze eigen
permutaties. Vrijwel alles is "eenmalig zoeken bij een volledige scan": er is geen lichte, doorlopende bron.

**Tussen code en productie zitten drie gaten:** Meta nooit gedraaid, reverse IP nooit gedraaid, monitoring nooit
gedraaid. Die eerst sluiten kost niets.

---

## 2. Gaten in de detectie

Grondwaarheid: de `external`-labels in `docs/benchmark/labels.json` (38 echte domeinen na het weglaten van de 13
versleutelde NotOurShop-namen) plus de `knownActive`-domeinen. Beperking: deze lijst komt grotendeels uit het eigen
onderzoek van de gebruiker (reverse IP, securityrapporten), dus methodes die daarop lijken scoren automatisch goed.

Gemeten vandaag per domein (DNS, CT via SSLMate Certspotter, RDAP, één gewone HTTPS-fetch):

1. **Nieuwe domeinen worden te laat of niet gezien.** 9 van de 38 resolven niet meer: zonder doorlopende bron zijn
   ze voor altijd gemist. Bij de recente gevallen viel het eerste certificaat op de registratiedag:
   loopaerplugs.com (registratie en certificaat 2026-10-30), loop-earplugs.com (2026-11-26, beide), pinkgellac-nl.shop
   (2026-10-27, beide), en vandaag loopearplugs-loop.com (2026-12-10, beide). Een CT-monitor ziet zulke domeinen dus binnen uren; de huidige engine pas bij de volgende volledige
   scan, en alleen als het een permutatie of een Google-treffer is.
2. **ccTLD's ontbreken in NRD.** air-uposterreich.at, airup-sale.de, air-upsale.de, airup.com.de, littledutch-eshop.cz
   staan in geen enkele gratis NRD-lijst; alle vijf hebben wel CT-certificaten.
3. **Shops zonder merknaam in het domein zijn onzichtbaar voor Google.** babyglunder.com, kleinestad.com en
   wehkampoutlet.com (Little Dutch) hebben `<meta name='robots' content='noindex, follow'>`. Google indexeert ze nooit,
   dus geen enkele Google-bron (organic, Shopping, Lens, Vision) kan ze vinden. Ze zitten achter Cloudflare, dus reverse
   IP werkt ook niet. Hun titel begint met "Little Dutch". Dit verklaart PLAN 4c ("Little Dutch fake shops not found by
   search").
4. **Onze fetch is te kaal.** Van de 25 bereikbare nepshops met een certificaat gaven er 13 geen leesbare pagina (406 van
   Cloudflare/bot-check, 403, 522, time-out). Die belanden nu op de watchlist zonder bewijs.
5. **Netwerken worden niet benut.** Twee voorbeelden uit urlscan (gratis zoekopdracht `page.ip:`):
   - airup-sale.de staat op 45.14.225.5. Daar zijn in de laatste maand 24 andere nepshop-domeinen gescand, van andere
     merken: o.a. crocs-nederland.com, birkenstock-sale.at, burberryoutlet.at, balenciaga.co.at, billabong.com.de,
     jimmy-choo.com.de, calzedoniaoutlet.cz, converse-soldes.fr.
   - getpinkgellac.shop (195.96.130.218) en airup.com.de (195.96.131.66) zitten in hetzelfde /23-netblok; op
     195.96.130.218 nog drie .shop-domeinen.
   Dat is precies PLAN 10 ("shared infrastructure across brands"): één nepshop van klant A wijst naar nepshops van klant B.
6. **Advertenties.** 0 van de 28 nog bereikbare nepshops adverteert op Google (Ads Transparency, NL/BE/DE, 84 checks).
   Meta is waarschijnlijk het echte kanaal, maar onze Meta-integratie is nooit in productie gedraaid. Niet gemeten.
7. **Marktplaatsen:** we zien alleen wat Google over de marktplaats weet. Native zoeken gebeurt alleen op amazon.nl.
   Er is geen verkopersniveau en geen "nieuw geüpload".

---

## 3. Beschikbare onafhankelijke technologieën (beoordeeld)

### 3.1 Certificate Transparency

| Optie | Zoeken op deel van de naam? | Latency | Kosten | Getest vandaag |
|---|---|---|---|---|
| crt.sh (gratis) | in theorie | — | gratis | **502/429**: onbruikbaar als productiebron (PLAN-blocker al bekend) |
| SSLMate Certspotter API | nee, alleen exact domein | — | gratis tier | werkt; gebruikt voor de metingen hierboven (alleen niet-verlopen certificaten) |
| Merklemap API | ja (`wildcard` en `distance`/Levenshtein), filter `first_seen_after`, plus "Live tail" | volgens hen near-real-time (niet gemeten) | €49/mnd, 100k requests, daarna pay-as-you-grow (tarief niet vermeld) | **niet getest**: API vraagt een sleutel, website achter bot-check (niet omzeild) |
| Zelf CT-logs volgen (static-ct/tiled logs) | ja, eigen filter | minuten | VPS ~€5–15/mnd | **gemeten**, zie onder |
| certstream (publiek) | ja | seconden | gratis | geen SLA; kan niet in Vercel (websocket) |

**Gemeten volume (2026-12-10, 5 minuten tussen twee checkpoints):** de logs die nieuwe certificaten krijgen (shards
"2027h1") groeien elk met **~13,9 miljoen entries per dag** (Let's Encrypt Sycamore en Willow, Geomys Tuscolo); Google
ParcelYard 2027h1 levert data-tiles van ~1,5 kB per entry, dus **~20 GB per dag per log**. Parsen kost ~0,06 s per
2.560 entries in Python, dus CPU is geen probleem; bandbreedte en een draaiend proces wel. Dat past niet in Vercel
(serverless, 800 s), wel op een kleine VPS.

**24-uurs proef met eigen CT-filter:** ik heb één log (Google ParcelYard 2027h1) 17,5 uur terug doorzocht (2026-12-09 17:30 tot 2026-12-10 10:57 UTC;
14,08 miljoen entries, 20,5 GB, 50 minuten met 16 threads vanuit de container) op de merktokens van 11 benchmarkmerken.
Resultaat: 79 hostnamen, 49 registreerbare domeinen. Daarvan:
- **16 domeinen die eruitzien als merk-lookalikes en niet in de baseline-scans van 2026-12-07 zitten**, o.a. 7 voor Loop
  (loop-earplugs-no.com, loopearplugchile.com, loopearplugpolska.com, loopearplugs-in.com, loopearplugs-za.com,
  nz-loopearplug.com, loopearplugs-loop.com), 4 voor air up (air-up-fr.fr, airupaustria.com, airupeesti.com,
  airupsuomis.com), 2 voor Little Dutch (littledutchbeberemise.com, littledutchkind.com). Bijna alle zitten achter
  Cloudflare en geven onze fetch een 406/403, precies zoals de bekende nepshops; 14 van de 15 gecontroleerde stonden nog
  niet in urlscan. **loopearplugs-loop.com is vandaag (2026-12-10) geregistreerd en dezelfde dag in CT gezien.**
- 3 bekende (loopearplugs-nl.com, littledutchkids.com, air-up.store) en 3 officiële (littledutch.nl, bugaboo.com,
  arte-antwerp.com).
- ~20 ruis door substring-matches (chairupholstery.ae, pairup.social, hairup.ca, `…airup…memorydb.amazonaws.com`);
  de bestaande woordgrens-matching (`matchesBrandToken`) en de eigen-domeinenlijst filteren het grootste deel.

Niet bevestigd als nepshop: de meeste zijn niet leesbaar zonder browser (zie W3). Eén log dekt niet alle certificaten,
dus dit is een ondergrens. Veel treffers zijn vernieuwde certificaten van al bestaande lookalikes: CT vindt dus ook
oudere domeinen die onze zoekbronnen nooit zagen, niet alleen nieuwe.

### 3.2 Domeininformatie

- **WhoisDS gratis** (in gebruik): 70.000 namen per dag, alleen gTLD-steekproef, alleen de laatste ~3 dagen. Houden
  (gratis), maar het is geen dekking.
- **Betaalde NRD:** WhoisFreaks $200/mnd (alleen namen) tot $600; dns0.eu NOD €699/mnd (WebSocket, met .de/.es/.eu);
  WhoisXML vergelijkbaar. **NO-GO:** CT ziet elke live shop met HTTPS, ook op ccTLD's, voor een fractie van de prijs.
  NRD voegt vooral geregistreerde maar lege domeinen toe; die zijn niet handhaafbaar.
- **ICANN CZDS** (gratis zone-files, alleen gTLD's): dagelijks de zones van .com (~5 GB gecomprimeerd), .shop, .top
  enz. downloaden en vergelijken. Veel infrastructuur voor wat CT al levert. **NO-GO** nu.
- **Passive DNS** (DNSDB, Validin, SecurityTrails): enterprise-prijzen of community-tier met zakelijk e-mailadres.
  Waarde vooral voor historische IP's van shops achter Cloudflare. **Niet nodig** voor de eerste stap; urlscan levert
  voor live shops dezelfde pivot gratis.
- **Hergebruikte oude domeinen:** CT ziet ook die (nieuw certificaat op een oud domein); de bestaande regel "oude
  domeinen lager scoren" moet dan niet gelden als het domein net een nieuw certificaat én shopinhoud heeft.
  Voorbeeld: airupschweiz.com is geregistreerd in 2024, maar het eerste huidige certificaat is van 2026-11-02.

**Eerst de bestaande domeinbron verbeteren (gratis):** `.com.de` toevoegen aan permutaties, land+merk op lokale ccTLD
(`air-uposterreich.at`), en NXDOMAIN-namen van de sterkste permutaties via RDAP (PLAN 3). Dat was al gepland; CT
maakt het minder kritisch maar niet overbodig.

### 3.3 Advertenties

| Bron | Toegang | Landingspagina | Merkloze advertenties | Meting |
|---|---|---|---|---|
| Meta Ad Library API | gratis, token (al aanwezig in Vercel); EU: alle advertenties (DSA) | alleen het getoonde linkdomein (`link_captions`), geen redirectketen | alleen als de tekst de merknaam, een productnaam of een bekend lookalike-domein noemt | **niet gemeten** (token niet in de container; de website laadt zonder login geen resultaten) |
| Google Ads Transparency (DataForSEO) | ~$0,0006 per check | ja | zoeken per adverteerder of domein | **0/28 nepshops**, controles 40/40 |
| TikTok Commercial Content API | gratis aanvraag (publiek + onderzoekers), EU-data | niet gedocumenteerd | zoeken op trefwoord en adverteerder | niet getest (aanvraag nodig) |

Merkloze advertenties vinden kan alleen door van de advertentie naar de shop te gaan of omgekeerd: (1) zoeken op
productnamen en op al gevonden lookalike-domeinen (PLAN 16), (2) foto's uit advertenties (`ad_snapshot_url`)
vergelijken met de officiële foto's, met de bestaande foto-check. Volgorde: eerst Meta in productie laten draaien
en meten wat het vindt, pas dan uitbreiden.

### 3.4 Gerelateerde webshops

Gemeten op de bekende nepshops, gerangschikt van sterk naar zwak:

| Relatie | Sterkte | Gratis bron | Voorbeeld van vandaag |
|---|---|---|---|
| Zelfde unieke template- of site-id in de HTML (gelekte origin-site in JSON-LD, Shopify-winkelhandle, GA4/GTM/pixel-id) | **sterk** | eigen fetch | babyglunder.com, kleinestad.com en wehkampoutlet.com hebben alle drie `"isPartOf":{"@id":"http://cupshebikinis.com/#website"}` en een vervalste `generator: Wix` op een WordPress-site |
| Officiële winkel-id's van het merk op een andere site | **sterk** (kopie van de site) | eigen fetch | loopearplugs.site bevat de Shopify-handles `loopearplugs`, `loop-united-states`, `loop-korea` van Loop zelf |
| Zelfde dedicated IP met meerdere merk-lookalikes | **sterk als** het IP geen shared hosting/CDN is | urlscan `page.ip:` (gratis), hackertarget | 45.14.225.5: 24 nepshops van andere merken |
| Zelfde /23-netblok bij dezelfde kleine hoster | middel | RDAP/ASN | 195.96.130.0/23 (Pink Gellac + air up) |
| Zelfde favicon/asset-hash | middel (templates worden verkocht) | urlscan | niet gemeten |
| Zelfde shop-kit-mappen (bestaat al) | middel | eigen fetch | wehkampoutlet + babyglunder (2026-12-01) |
| Zelfde hoster, Cloudflare, Shopify, WooCommerce-thema | **zwak/toeval** | — | Cloudflare-IP's 104.21.x / 172.67.x bij 15 van de 25 |

Regel: alleen een sterke relatie maakt een nieuwe kandidaat "gerelateerd"; een middelzware relatie geeft alleen een
hint; zwakke relaties worden nooit gebruikt. Elke gerelateerde kandidaat wordt zelfstandig geïnspecteerd en beoordeeld
(zoals reverse IP nu al doet).

Het belangrijkste ontbrekende stuk is **een eigen register** van vingerafdrukken (IP, template-id, tracking-id's,
shop-kit) van alle geïnspecteerde nepshops, over alle merken en klanten heen. Elke nieuwe inspectie wordt ertegen
gematcht. Kost niets extra (we halen de pagina's toch al op) en wordt sterker met elke klant. Ruwe vingerafdrukken
mogen klantoverschrijdend gebruikt worden; vondsten blijven per klant gescheiden (RLS).

Zoeken in broncode van andere sites (PublicWWW, BuiltWith) zou de template-id direct uitbuiten; PublicWWW gaf vandaag
een JavaScript-check (niet omzeild) en is betaald. **Later**, alleen als het register te weinig oplevert.

### 3.5 Fraude-intelligence

- Phishing-feeds (OpenPhish, PhishTank, URLhaus): gericht op inlogphishing en malware, niet op nepshops. Eerdere test
  (2026-12-07, phishdestroy): 2 nieuwe domeinen op 34. **NO-GO.**
- ScamAdviser data feed / API: prijs op aanvraag; ScamAdviser verkoopt zelf "Brand Alerts" en een Domain Analyzer
  voor brand-protection-bureaus. Dat botst met "geen concurrenten integreren". **NO-GO.**
- Watchlist Internet (Oostenrijk) publiceert nepshop-lijsten; licentie voor hergebruik niet vermeld. **Later**, alleen
  als gratis lijst met toegestaan hergebruik, als extra signaal.
- Google Web Risk / Safe Browsing: alleen een check van een bekende URL, geen ontdekking. Niet nodig.

---

## 4. Websiteinspectie en bewijs

**Is de huidige inspectie genoeg?** Voor leesbare sites wel (producten, prijzen, shopgegevens, foto's, shop-kit). Voor
de helft van de bereikbare nepshops niet: 13 van 25 gaven geen pagina, en alle 13 nieuwe CT-lookalikes van air up, Loop en Little Dutch ook niet.

**Aanbevolen: renderen bij een derde, nooit zelf een browser draaien.**
- **urlscan.io** (al geïntegreerd voor screenshots van listings; PLAN 8): gerenderde pagina, screenshot, redirectketen,
  IP's, asset-hashes, in hun sandbox. Gratis met API-sleutel; volgens hun FAQ is gebruik in de dagelijkse workflow
  toegestaan en grote volumes eerst afstemmen. Scans zijn standaard **publiek**: gebruik `unlisted` waar het kan, nooit
  klantnamen in de URL.
- **Cloudflare URL Scanner** (Radar): gratis tier 5.000 publieke scans per maand, 1 per 10 s. Als tweede bron of
  fallback.
- **Herhaalcontrole** van onleesbare sites: na 1, 3 en 7 dagen (watchlist), daarna wekelijks tot 30 dagen.
- **Bewijs bewaren** (bestaat deels): eigen HTML-capture met SHA-256, urlscan-UUID + screenshot, redirectketen,
  certificaatdata (CT-id, `not_before`), DNS/IP op dat moment. Zo blijft bewijs bestaan als de shop verdwijnt.
- **Productfoto's uit de pagina** (bestaat): ook uit de urlscan-DOM halen voor sites die wij niet kunnen lezen.

**Niet doen:** inloggen, captcha's oplossen, bestellingen of betalingen starten, formulieren invullen, bot-checks
omzeilen. Geblokkeerd = "unavailable" vastleggen.

**Veiligheidseisen** (als we ooit zelf renderen, nu NO-GO): wegwerpcontainer per pagina, geen credentials of
productiesleutels in de omgeving, alleen uitgaand verkeer via de SSRF-guard (geen privé-adressen), geen downloads,
geen extensies, tijd- en bytelimiet, geen cookies tussen sites, resultaat alleen als data (screenshot, DOM-tekst,
hashes) terug, paginatekst nooit in een prompt met tools.

---

## 5. Proactieve monitoring zonder volledige scans

Ontwerp dat de bestaande engine, database en cron hergebruikt:

```
Vercel Cron (elke 15 min, bestaat)
 └─ job "watch" (nieuw jobtype in de bestaande jobs-tabel, korte lease)
     1. CT: eigen monitor leest elke minuut de nieuwe tiles van publieke logs en zet matches in ct_matches
        (gebouwd, zie docs/CT_MONITOR.md); nieuwe matches gaan als CT-scan naar de bestaande inspectie
     2. Pivot-poll: nieuwe urlscan-scans op bekende sterke IP's / template-id's (1 zoekopdracht per seed per dag)
     3. Elke nieuwe kandidaat: bestaande upsert → DNS/RDAP → inspectie → beoordeling (zelfde code als stap 1-4)
     4. Hoge score → bestaande operatormail (newHighScore)
Volledige scan (wekelijks/dagelijks, bestaat): zoekmachines, foto's, marktplaatsen
Marktplaatsronde (wekelijks, nieuw jobtype, eigen tijdslimiet)
```

- Een watch-tick inspecteert hoogstens ~10 nieuwe domeinen (begrensd werk, past in de cronlimiet).
- `runDiscovery` met `search: false` bestaat al; de watch-job is in feite een mini-scan met alleen nieuwe kandidaten.
- Geen nieuwe queues, geen microservices, geen VPS: de CT-monitor draait als tweede Vercel-cron (gemeten: past ruim).

---

## 6. Marktplaatsen

### 6.1 Wat er per marktplaats echt beschikbaar is

| Marktplaats | Native zoeken (toegestaan) | Zoeken op foto | Verkoper | Via Google-index (gemeten, MARKET_BENCH) | Advies |
|---|---|---|---|---|---|
| eBay | **Browse API** (officieel, gratis, 200 per pagina, max 10.000 per zoekopdracht, daglimiet verhoogbaar via Growth Check) | **ja** (`search_by_image`) | ja (naam, feedback, zakelijk/particulier), filter op tot 250 verkopers, `itemCreationDate` | 607 losse listings | **GO** native |
| Amazon | via DataForSEO Merchant (in gebruik, alleen .nl); PA-API vereist affiliate-omzet | nee | DataForSEO `sellers` per ASIN | 524 | **GO** uitbreiden |
| bol.com | Marketing Catalog API (affiliate) met `/products/search` | nee | via `offers/best` | 658 | **CONDITIONAL** |
| Etsy | Open API v3 trefwoord | nee | ja | 350 | **CONDITIONAL** (Etsy verbiedt "analytics" zonder schriftelijke toestemming) |
| AliExpress | affiliate API `product.query` | geen officiële foto-zoek-API gevonden | beperkt | 464 | **CONDITIONAL** |
| Alibaba | geen API voor derden | — | — | 672 | Google-index |
| 1688, Taobao | alleen voor Chinese partners | — | — | 52 resp. 0 losse listings | **NO-GO** |
| Temu, SHEIN, DHgate | geen zoek-API voor derden; voorwaarden verbieden scrapen | — | — | 491 / 651 / 749 | Google-index |
| TikTok Shop | affiliate-API voor creators, niet voor monitoring | — | — | 406 (TikTok algemeen) | Google-index |
| Marktplaats / 2dehands | geen publieke API | — | — | niet gemeten in MARKET_BENCH; `site:`-zoekopdracht in de engine | Google-index |

Kosten en betrouwbaarheid van de officiële API's zijn niet gemeten: daarvoor is een developer- of affiliate-account
nodig dat jij moet aanmaken (gratis). Ik heb geen accounts aangemaakt.

**Kleine merken.** MountainsFlame (nieuw in deze ronde, 12 marktplaatsen via Google Afbeeldingen, $0,036): **0
relevante listings**. Alle treffers waren woordtoevalligheden ("Great Smoky Mountains Flame Azalea"-ansichtkaarten,
een sjabloon "Mountains Flame Clouds" op SHEIN) of het eigen TikTok-account van het merk. Voor zulke merken is het
risico gekopieerde productfoto's op andere webshops (IMAGE_EVAL: 6 kopieën op 3 meubelshops), niet marktplaatsen.
Marktplaatsmonitoring moet dus per merk aan of uit kunnen.

### 6.2 Zonder merknaam

Uit MARKET_BENCH (niet opnieuw gedaan): ontwerp-zoekopdrachten zonder merk geven 87% "zelfde ontwerp"; 96% zonder
zichtbaar logo; OpenAI vision (`gpt-6-luna`) 93,5% precisie / 73,5% recall op "zelfde ontwerp" voor $0,0002 per
oordeel; werkt alleen per product met een eigen referentiefoto (Little Dutch: recall 8% met 2 foto's voor honderden
producten).

Nieuw gemeten vandaag:
- **Google Shopping NL zonder merknaam** ("scent pod water bottle"): 40 resultaten van 9 verkopers, 1 met de merknaam.
  Bovenaan concurrerende merken met hetzelfde concept (It'sgood, Pitt&Co) op bol.com: dat zijn **generieke concurrenten,
  geen inbreuk**. Wel één treffer "Airupwater 600ml Bottle" op GoSupps.com (naamvariant): dat is wél een kandidaat.
  "aluminium pop up card holder" gaf in NL alleen handtassen: Shopping is per taal onbetrouwbaar voor ontwerpqueries.
- **Amazon zonder merknaam** (DataForSEO, amazon.nl en .de): "aluminium pop up card holder" 106–120 resultaten,
  0 met "Secrid": een hele categorie pop-up-kaarthouders; zonder geregistreerd ontwerprecht is dat concurrentie.
  "ring earplugs noise reduction": 100–105 resultaten, 8–12 met "Loop", rest generieke oordoppen. "scent pod water
  bottle" (.de): 18 resultaten, 7 met "air up", waaronder compatibele pods "für air up Flasche" (meestal toegestaan
  verwijzend gebruik). Conclusie: native zoeken zonder merk levert vooral concurrenten; alleen met het AI-ontwerpoordeel
  en de foto-check wordt het bruikbaar.

**Indeling per vondst** (velden apart, zoals voorgesteld in MARKET_BENCH):

| Klasse | Hoe bepaald | Wat het betekent |
|---|---|---|
| Identieke foto | hasher + SSCD (gemeten 99,3% precisie) | officieel beeld gebruikt; sterk bewijs bij een niet-geautoriseerde verkoper |
| Bewerkte kopie | crop/spiegel/kleur in de hasher | idem |
| Zelfde product, eigen foto | AI "zelfde ontwerp" (advies) | kan echt (reseller) of namaak zijn |
| Gelijkend ontwerp | AI, lage zekerheid | alleen relevant met geregistreerd ontwerprecht |
| Generiek concurrerend product | AI "ander product" of geen merk/logo + ander ontwerp | geen zaak |
| Mogelijk inbreukmakend | **alleen mens**: merk/logo zichtbaar, niet-geautoriseerd, prijs, ontwerprecht | case-kandidaat |
| Legitieme reseller | lijst geautoriseerde verkopers van de klant | geen zaak |
| Gedeelde leveranciersfoto | dezelfde foto bij meerdere onafhankelijke shops, geen merk | geen zaak voor deze klant |

Visuele gelijkenis bepaalt nooit zelf namaak of inbreuk.

### 6.3 Verkopers

- **eBay:** native. Verkopersnaam per listing, dan `filter=sellers:{...}` (tot 250 per call) om alle listings van
  verdachte verkopers op te halen, met `itemCreationDate` voor "nieuw geüpload". Dit is de enige marktplaats waar
  verkopersmonitoring toegestaan en goedkoop kan.
- **Amazon:** DataForSEO `merchant/amazon/sellers` per ASIN (wie verkoopt dit product). Geen "alle producten van
  verkoper X" via een toegestane API.
- **Overige (via Google):** verkoper meestal onbekend; wel listing-id per platform (dedupe bestaat).
- **Terugkerende producten:** listing-foto-hash + platform-productid opslaan bij elke zaak; een nieuwe listing met
  dezelfde foto-hash of dezelfde verkoper na "removed" → automatisch heropend als "mogelijk terug", ter controle.
- **Gerelateerde verkopersaccounts:** alleen bij sterk bewijs (identieke foto-set, zelfde externe shop-URL, zelfde
  contactgegevens in de listing). Nooit op naamgelijkenis.

Elke listing blijft een eigen vondst; een marktplaats is nooit één "threat".

---

## 7. Benchmarkresultaten van deze ronde

| Test | Data | Resultaat |
|---|---|---|
| CT-dekking bekende nepshops | 38 domeinen, Certspotter | 29 met certificaat; 25 van de 29 nu bereikbare; de 4 zonder zijn één HTTP-only cluster (196.196.13.226) |
| CT-latency | RDAP vs. eerste certificaat | 4 van 4 recente (incl. loopearplugs-loop.com van vandaag): zelfde dag. Oudere: niet meetbaar (Certspotter toont alleen niet-verlopen certificaten) |
| WhoisDS dekking | 3 dagen, 210.000 namen | vaste steekproef van 70.000/dag; 0 bekende nepshops; alleen `bugaboos.es` en `clairup.fr` als merkmatch (niet onderzocht) |
| CT 24 uur, eigen filter | 1 log, 17,5 uur, 14,1 mln entries | 16 lookalike-domeinen die niet in de baseline zaten (7 Loop, 4 air up, 2 Little Dutch, 3 overig), ~20 ruis, 1 domein van vandaag |
| Google Ads op nepshops | 28 domeinen × NL/BE/DE | 0 treffers; controles 2/2 |
| Gewone fetch | 25 bereikbare nepshops met certificaat | 11 leesbaar, 1 alleen redirect, 13 niet (403/406/522/time-out) |
| Netwerk-pivot (urlscan) | 5 IP's van nepshops | 2 IP's met andere nepshops: 24 domeinen (45.14.225.5), 3 domeinen (195.96.130.218) |
| Template-id | 3 Little Dutch-shops zonder merk in domein | 3/3 delen `cupshebikinis.com` in JSON-LD |
| Marktplaatsen MountainsFlame | 12 × Google Afbeeldingen | 0 relevante listings |
| Shopping zonder merk | 3 ontwerpqueries NL | concurrenten domineren; 1 naamvariant-kandidaat |
| Amazon zonder merk | 3 ontwerpqueries × amazon.nl/.de | vooral generieke concurrenten en accessoires; 0–12 met merknaam |

**Grenzen:** geen echte grondwaarheid over echtheid; labels komen deels uit dezelfde soort bronnen (reverse IP); één
dag CT-data uit één log; Meta en de officiële marktplaats-API's niet getest (accounts/token nodig).

---

## 8. Concrete voorbeelden van extra vondsten

Alleen dingen die vandaag echt gezien zijn. Geen van deze is als nepshop bevestigd voor het betreffende merk; ze zijn
kandidaten voor de reviewrij.

- **Via netwerk-pivot (W2), andere merken:** crocs-nederland.com, birkenstock-sale.at, burberryoutlet.at,
  balenciaga.co.at, billabong.com.de, jimmy-choo.com.de, calzedoniaoutlet.cz, converse-soldes.fr (allemaal op
  45.14.225.5, hetzelfde IP als airup-sale.de; urlscan-scans 2026-11-11 t/m 2026-12-09). Relevant voor elke toekomstige
  klant met een van die merken, en een sterke aanwijzing dat airup-sale.de onderdeel is van een netwerk.
- **Via template-id (W2):** de drie Little Dutch-shops zijn één operator (`cupshebikinis.com`). Een register had de
  tweede en derde direct gekoppeld na de eerste.
- **Via CT (W1):** loopearplugs-loop.com (geregistreerd en gezien op 2026-12-10), loop-earplugs-no.com, loopearplugs-za.com,
  loopearplugs-in.com (alle drie geregistreerd 2026-06-16, zelfde naampatroon), nz-loopearplug.com, airupaustria.com,
  air-up-fr.fr, littledutchbeberemise.com. Geen van deze zat in de baseline-scans van 2026-12-07 (de huidige engine is
  sindsdien verbeterd; niet opnieuw gescand, dus de winst ten opzichte van vandaag is een schatting).
- **Via kopie van de officiële site:** loopearplugs.site bevat de Shopify-handles van Loop zelf: sterk bewijs van een
  gekloonde site, nu niet als signaal gebruikt.

---

## 9. Aanbevolen stack

**Webshops (in deze volgorde):**
1. Bestaande gaten dichten (gratis): Meta in productie, urlscan-sleutel, `.com.de`/land-ccTLD-permutaties.
2. **CT-monitor** (W1): eigen incrementele monitor op publieke static-ct-api-logs (besluit 2026-12-10, gebouwd).
3. **Vingerafdrukregister + pivots** (W2): IP (niet-CDN), template-id's, tracking-id's, officiële winkel-id's van het
   merk op vreemde sites; urlscan `page.ip:`-zoekopdracht vanaf sterke seeds.
4. **Gerenderde inspectie** (W3) voor onleesbare kandidaten, met herhaalcontrole.

**Marktplaatsen:**
1. **Wekelijkse marktplaatsronde** (M1): Google Afbeeldingen `site:` op 12 marktplaatsen, merk-query + door de operator
   ingevulde ontwerp-query, AI-oordeel als advies, foto-check voor kopieën.
2. **eBay Browse API** (M2): trefwoord + foto per referentieproduct, verkopers volgen.
3. **Amazon** (M3): bestaande DataForSEO-integratie naar .de/.fr en verkopers per verdacht ASIN.
4. bol.com, AliExpress, Etsy alleen na toestemming/voorwaardencheck.

Geen nieuwe AI-modellen: OpenAI blijft.

---

## 10. Implementatiefasen en complexiteit

Elke fase eindigt met een meting op de benchmarkmerken; pas na jouw akkoord naar de volgende.

| Fase | Inhoud | Complexiteit | Duur (schatting) | Lat om door te gaan |
|---|---|---|---|---|
| 0 | Meta valideren in prod, urlscan-sleutel, `.com.de` + land-ccTLD-permutaties, watchlist-herhaalcontrole | laag | 1–2 dagen | Meta levert ≥1 relevante advertentie op 6 merken, of we weten waarom niet |
| 1 | Eigen CT-monitor op publieke logs (gebouwd 2026-12-10) | middel | gedaan | Na 2 weken: ≥1 nieuw relevant domein per 2 weken over de klantmerken; <50% ruis in de rij; latency <30 min |
| 2 | Vingerafdrukregister + pivots + gerenderde inspectie | middel | 3–4 dagen | De drie Little Dutch-shops worden aan elkaar gekoppeld; airup-sale.de levert het netwerk; geen koppelingen op alleen Cloudflare/Shopify |
| 3 | Marktplaatsronde (Google Afbeeldingen + AI-advies) als eigen job | middel | 2–3 dagen | Precisie "zelfde ontwerp" ≥90% op een nieuwe handgelabelde steekproef |
| 4 | eBay Browse (na jouw developer-account) + Amazon .de/.fr + verkopers | middel | 2–3 dagen | Unieke relevante verkopers/listings die M1 niet vond |
| 5 | bol/AliExpress/Etsy alleen na toestemming | laag–middel | per bron 1 dag | — |

Totaal fasen 0–4: ~10–15 ontwikkeldagen. Elke fase: tests, typecheck, lint, benchmark, en waar nodig een migratie die
jij vóór de merge in de SQL Editor draait.

---

## 11. Maandelijkse kosten

**Aannames per klant:** 1 merk, 3 merktokens, 10 referentieproducten met foto, landen NL/BE/DE; volledige scan zoals
nu (niet in deze tabel; ~$0,41 per scan sinds PR #59); CT-poll elk uur; marktplaatsronde wekelijks; eBay dagelijks per
product (trefwoord + foto); Amazon wekelijks 2 domeinen × 3 queries; AI-oordeel $0,0002 per beeld (gemeten) en
~$0,002 per websitebeoordeling (budgetschatting). Wisselkoers ~€0,92 per $.

| Post | 10 klanten | 50 | 100 | 500 |
|---|---|---|---|---|
| CT (eigen monitor, 2 logs) | ~€5 | ~€5 | ~€6 | ~€8 (matcher groeit mee, download niet) |
| CT-vondsten inspecteren + AI | €1 | €3 | €6 | €30 |
| Pivots (urlscan/Cloudflare, gratis tiers) | €0 | €0 | €0 (afstemmen met urlscan) | urlscan betaald nodig ($5.000/jaar) of Cloudflare |
| Marktplaatsronde (12 × 2 queries + 480 AI-oordelen per week) | €7 | €34 | €68 | €340 |
| eBay Browse | €0 | €0 | €0 (na Growth Check) | €0 (na Growth Check) |
| Amazon .nl/.de + verkopers | €1 | €5 | €10 | €50 |
| **Totaal techniek** | **~€15** | **~€45** | **~€85–100** | **~€400–420** + urlscan |

Ter vergelijking: 10 klanten op Protect = €3.990 per maand omzet.

**Handmatige beoordeling is de echte kostenpost** (schatting, niet gemeten): per merk per maand ~2–5 nieuwe
CT-kandidaten, ~10–30 marktplaatslistings na het AI-filter, ~3–10 pivot-kandidaten. Bij ~1,5 minuut per item: ~0,5–1
uur per klant per maand bovenop de huidige scans. 10 klanten: 5–10 uur; 50: 25–50 uur; 100: 50–100 uur; 500: 250–500
uur (2–3 fte). Vanaf ~50 klanten moeten drempels en groepering (per verkoper, per netwerk) de rij klein houden; de
rij-omvang moet per fase gemeten worden.

---

## 12. Risico's en blijvende beperkingen

- **CT-logs wisselen** elk half jaar (2027h2-shards) en logs kunnen stoppen; de monitor meldt achterstand, en nieuwe
  shards moeten in `ct_logs` worden gezet. Inkomend verkeer (~35–45 GB/dag) lijkt volgens Vercel niet gefactureerd;
  na dag 1 controleren op de usage-pagina.
- **CT ziet geen HTTP-only sites** (het 196.196.13.226-cluster) en geen shops zonder merknaam in het domein. Die blijven
  afhankelijk van pivots, advertenties en meldingen.
- **urlscan-scans zijn publiek** tenzij `unlisted`; nooit klantnamen meesturen. Gratis gebruik op schaal eerst afstemmen.
- **Officiële marktplaats-API's** kunnen voorwaarden hebben die monitoring voor derden beperken (Etsy expliciet). Eerst
  schriftelijk vragen.
- **Google-index** blijft voor Temu/SHEIN/Alibaba/DHgate de enige toegestane weg: alleen wat Google kent, met vertraging.
- **Zonder geregistreerd ontwerprecht** zijn merkloze klonen meestal niet aan te pakken; de klant moet dat aanleveren.
- **Reviewtijd** schaalt lineair met klanten; zonder groepering wordt het onbeheersbaar boven ~50 klanten.
- **Grondwaarheid** is klein en deels bevooroordeeld (labels uit reverse-IP-onderzoek). Elke fase moet op de 6
  benchmarkmerken handmatig gelabeld worden.

---

## 13. GO / CONDITIONAL GO / NO-GO

**Nepwebshops**
- GO: fase 0 (Meta in productie, urlscan-sleutel, permutaties, herhaalcontrole).
- GO en gebouwd: eigen CT-monitor op publieke logs (fase 1). Geen Merklemap of andere betaalde CT-leverancier (jouw besluit 2026-12-10).
- GO: vingerafdrukregister + pivots + gerenderde inspectie via urlscan/Cloudflare (fase 2).
- CONDITIONAL GO: TikTok Commercial Content API (gratis aanvraag, eerst kijken of landingspagina's erin zitten).
- NO-GO: betaalde NRD-feeds, CZDS, passive DNS, ScamAdviser en phishing-feeds, uitbreiding Google Ads-checks,
  eigen browser-sandbox, categoriewoorden in CT.

**Marktplaatsen**
- GO: wekelijkse marktplaatsronde via Google Afbeeldingen + AI-advies (fase 3).
- GO: eBay Browse API (fase 4); **jij maakt een gratis eBay developer-account**.
- GO (klein): Amazon .de/.fr + verkopers via de bestaande DataForSEO-integratie.
- CONDITIONAL GO: bol.com Catalog API, AliExpress affiliate API, Etsy Open API, alleen na toestemming/voorwaardencheck.
- NO-GO: native toegang tot Temu, SHEIN, Alibaba, 1688, Taobao, DHgate, TikTok Shop; commerciële scrapers; nieuwe
  AI-modellen of eigen beeldmodellen.

---

## Bronnen

Merklemap prijzen en zoek-API: https://www.merklemap.com/pricing, https://www.merklemap.com/documentation/search ·
SSLMate Certspotter: https://sslmate.com/ct_search_api/ · Chrome CT-loglijst:
https://www.gstatic.com/ct/log_list/v3/log_list.json · dns0 NOD: https://docs.dns0.eu/data-feeds/newly-observed-domains-nod ·
WhoisFreaks NRD: https://www.whoisfreaks.com/products/newly-registered-domains · eBay Browse API:
https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search · bol.com Marketing Catalog API:
https://api.bol.com/marketing/docs/api-reference/catalog-api-v1.html · Etsy API-voorwaarden:
https://www.etsy.com/legal/api · TikTok Commercial Content API: https://developers.tiktok.com/products/commercial-content-api ·
ScamAdviser API: https://www.scamadviser.com/scamadviser-api · urlscan FAQ: https://docs.urlscan.io/pages/faq ·
urlscan prijzen: https://urlscan.io/pricing/ · Cloudflare URL Scanner limieten:
https://developers.cloudflare.com/security-center/investigate/scan-limits/ · Watchlist Internet / Fake-Shop Detector:
https://fakeshop.at/en/about-us/data-sources/
