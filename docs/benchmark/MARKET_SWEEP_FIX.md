# Marktplaats-sweep: AI-storing en proef na de fix (2026-12-10)

## 1. Oorzaak van de mislukte Bugaboo-sweep (16:44 UTC)

**De oorzaak was niet de configuratie, maar de afbeeldingen die we meestuurden.**

- **Wat er misging:**
  - De officiële Bugaboo-productfoto's zijn PNG's van 2 tot 6 MB.
  - `dataUrl()` las die via safeFetch met `maxBytes: 2_000_000` in. Die functie kapt het bestand bij die grens af, zet `truncated: true` en geeft toch `ok` terug.
  - Er ging dus een kapotte PNG naar OpenAI.
- **Gevolg:** elke aanroep van de sweep bevat een referentiefoto. Daardoor faalden alle 3 de zoekzin-aanroepen en alle 120 vergelijkingen: 123 van de 123.
- **Gereproduceerd vanuit de container:**
  - Ik gebruikte dezelfde foto (`…/PV008158/bugaboo-kangaroo-1.png`), dezelfde code, `AI_PROVIDER=openai` en `AI_MODEL=gpt-6-luna`.
  - Het antwoord was: `HTTP 400: image_parse_error You uploaded an unsupported image. Please make sure your image is valid.`
- **Gecontroleerd en in orde:**
  - het model-ID, het endpoint (`/v1/chat/completions`) en het requestformaat (`image_url` met data-URL);
  - de structured output (`json_schema` strict);
  - de sleutel: in de container werkt dezelfde aanroep met een geldige afbeelding;
  - rate limits: er kwam geen enkele 429 voor.
- **Niet gecontroleerd:** de productiesleutel en de Vercel-logs. Die kan ik vanuit de container niet zien.
  - Foutmeldingen van vergelijkingen werden tot nu toe nergens opgeslagen.
  - Vanaf deze fix staan ze in `marketAiErrors` op de scan en op de merkpagina.
- **Waarom Secrid eerder wel werkte:** de Secrid-foto's zijn kleiner dan 2 MB.

## 2. Wat er is veranderd

| Punt uit de opdracht | Oplossing |
|---|---|
| Kapotte afbeeldingen | `prepareImage()` doet het volgende: <ul><li>leest maximaal 10 MB in, en nooit afgekapt;</li><li>decodeert met sharp;</li><li>zet om naar een JPEG van maximaal 768 px.</li></ul> Als dat niet lukt, geeft het een reden terug ("image larger than 10 MB", "could not be decoded", "HTTP 403"). |
| Preflight | Vóór de eerste AI-aanroep vergelijkt één judge-aanroep de eerste leesbare officiële foto met zichzelf. Daarbij gelden dezelfde provider, hetzelfde model, dezelfde sleutel, dezelfde afbeeldingsinvoer en hetzelfde schema. <ul><li>Mislukt die aanroep, dan volgt er geen enkele AI-aanroep meer.</li><li>Na 3 fouten op rij stopt het AI-deel ook.</li><li>In ops ziet u `marketAiStatus`: `ok` / `DEGRADED` / `FAILED` plus de foutmeldingen, op de merkpagina ("Last sweep") en op de scan.</li></ul> |
| Mislukt oordeel ≠ negatief | Een listing zonder oordeel krijgt `designCheckError`. <ul><li>Die listing wordt `insufficient_evidence` (≤ 15), niet meer "unrelated".</li><li>De volgende sweep beoordeelt hem opnieuw.</li><li>In de findingweergave staat "not judged: …".</li></ul> |
| Zoekzinnen opnieuw proberen | Een familie zonder zoekzinnen krijgt `phraseError` en wordt niet gecachet. De volgende sweep schrijft de zoekzinnen opnieuw. |
| Zoekfouten | DataForSEO beantwoordt de HTTP-aanvraag (dus geen request-fout), maar de taak zelf kan mislukken of niet op tijd klaar zijn. De fouten zijn nu gesplitst in: <ul><li>`not ready in time`: de betaalde taak-ID wordt bewaard en de volgende sweep haalt hem op zonder opnieuw te betalen;</li><li>`task error`;</li><li>`task refused`;</li><li>`transport error`.</li></ul> In de proef waren beide fouten per merk "not ready in time" na 8 minuten wachten. Dat is waarschijnlijk ook wat de 3 fouten in productie waren. Bewijs daarvoor heb ik niet: de productie bewaarde geen foutsoort. |
| Geen echte listings | Alleen URL's met een product-ID van het platform tellen als listing (`listingKey`, nu ook voor SHEIN en TikTok Shop). <ul><li>Categorie-, zoek-, winkel- en gidspagina's en TikTok-video's tellen apart (`marketNotListings`).</li><li>We bewaren de exacte listing-URL, de titel, de Google-thumbnail en de eigen afbeeldings-URL van de listing (`listing.sourceImage`).</li><li>Verkopersinformatie staat niet in Google Images-data, dus die blijft onbekend.</li></ul> |

Testen:
- Er zijn 6 nieuwe unittests: preflight mislukt, stoppen na 3 fouten, niet-klare taak later ophalen, listing-filter en twee afbeeldingstests.
- In totaal slagen er 365 tests. De 2 integratietests die een lokale database nodig hebben, falen zoals altijd.

## 3. Proef na de fix (container, zelfde code, geen productiedata)

**Opzet van de proef**
- Referentiefoto's: de officiële foto's van de laatste volledige scan (`referencePhotos`). Dat is dezelfde bron als in productie.
- Stap 1 deed alleen de preflight en de zoekzinnen. Stap 2 was een kleine sweep:
  - 10 merkzoekopdrachten;
  - 8 ontwerpzoekopdrachten;
  - de top 8 resultaten per zoekopdracht.
- Script: `scripts/market-bench/sweep-trial.ts`. Ruwe data: `market-sweep-2026-12-10/{bugaboo,secrid}.json`.

### Stap 1: preflight en zoekzinnen

| | Bugaboo | Secrid |
|---|---|---|
| Preflight (officiële foto tegen zichzelf) | ok: same photo, confidence 0.99 | ok: same photo, confidence 0.99 |
| Families | kangaroo, dragonfly, donkey (2 foto's elk) | miniwallet, slimwallet, cardprotector (2 foto's elk) |
| Voorbeelden van zoekzinnen | "large wheel all terrain stroller", "modular double stroller with bassinets", "side-by-side twin stroller frame" | "compact card holder with ejector", "slim leather wallet with metal card case", "black card holder with magnetic loop" |
| AI-aanroepen / fouten | 3 / 0 | 3 / 0 |

Referentiefoto's: Bugaboo
[kangaroo](https://www.bugaboo.com/on/demandware.static/-/Sites-bugaboo-master/default/dw8e892d7d/images/PV008158/bugaboo-kangaroo-1.png),
[dragonfly](https://www.bugaboo.com/on/demandware.static/-/Sites-bugaboo-master/default/dwae328c09/images/PV007997/Bugaboo-Dragonfly-plus-2-in-1-stroller-black-base-desert-taupe-fabrics-desert-taupe-sun-canopy-x-PV007997-01.png),
[donkey](https://www.bugaboo.com/on/demandware.static/-/Sites-bugaboo-master/default/dw27838934/images/PV007828/Bugaboo-Donkey-6-2-in-1-stroller-black-base-heritage-black-fabrics-heritage-black-sun-canopy-x-PV007828-01.png);
Secrid
[miniwallet](https://a.storyblok.com/f/132418/380x720/bf4d78d232/mv-oak-1-front.png),
[slimwallet](https://cdn.shopify.com/s/files/1/2658/9686/products/sm-black_front.png?v=1533286120),
[cardprotector](https://a.storyblok.com/f/132418/344x720/c19e9b0f3c/cfm-black-1-front.png).

### Stap 2: kleine sweep

| | Bugaboo | Secrid |
|---|---|---|
| Zoekopdrachten / niet op tijd klaar | 18 / 2 (bewaard voor de volgende sweep) | 18 / 2 (idem) |
| Listings (product-ID) | 76 | 103 |
| Geen listing, niet geteld | 36 categorie-, zoek- of gidspagina's | 120 categorie-, zoek- of gidspagina's, 56 TikTok-video's |
| Visueel beoordeeld / AI-fouten | 76 / 0 | 103 / 0 |
| "Same design" via ontwerpzoekopdracht (zonder merknaam) | 1 van 23 | 1 van 39 |
| "Same design" via merkzoekopdracht | 10 van 53 | 51 van 64 |
| Reviewqueue (≥ 30) / watchlist (20–29) | 5 / 19 | 0 / 55 |
| Al gevonden door de volledige scan | 2 van 76 | 2 van 103 |
| Kosten (geschat via Budget) | DataForSEO $0,054 + AI ≈ $0,019 | DataForSEO $0,054 + AI ≈ $0,024 |
| Duur | 524 s | 535 s |

Over de AI-kosten:
- De AI-kosten zijn een schatting ($0,0002 per vergelijking en $0,001 per zoekzin-aanroep).
- Het werkelijke verbruik staat op het OpenAI-dashboard. Dat heb ik niet bekeken.

### Voorbeelden (echte resultaten, niet nagekeken door een mens)

| Listing | Gevonden via | Kandidaatfoto | Referentie | AI (advies) | Classificatie |
|---|---|---|---|---|---|
| [AliExpress 1005006358654499](https://www.aliexpress.com/item/1005006358654499.html) "Bugaboo Bee3 Seat Liner … 1:1 Material" | merk | [img](https://ae-pic-a1.aliexpress-media.com/kf/Sfd7de5a7804e4bc08084da07bf74d6c6T.jpg) | kangaroo, dragonfly | ander ontwerp, 0.98 | suspected_counterfeit_listing 75. **Fout-positief:** "1:1" slaat hier op het materiaal van een compatibel stoelkussen. |
| [AliExpress 1005004847398665](https://nl.aliexpress.com/i/1005004847398665.html) "Kinderwagen Wiel Compatibel Bugaboo Cameleon 3" | merk | [img](https://ae-pic-a1.aliexpress-media.com/kf/Sf55652e32b204346a434df247f8cb6b87.jpg_960x960.jpg) | kangaroo, dragonfly | same design, 0.88 | insufficient_evidence 45 (compatibel onderdeel). De AI zegt hier ten onrechte "same design". |
| [DHgate 980506105](https://www.dhgate.com/product/baby-strollers-bumper-bar-armrest-handle/980506105.html) "Bugaboo Bee Stroller Bumper Bar" | merk | [img](https://img4.dhresource.com/webp/m/0x0/f3/albu/jc/s/03/f88d59b0-ad98-4975-8f3a-37de4a5cce5a.jpg) | kangaroo, dragonfly | ander ontwerp, logo zichtbaar | insufficient_evidence 45 |
| [AliExpress 1005007268703124](https://www.aliexpress.com/i/1005007268703124.html) "Canopy Cover … Compatible YOYO2" | ontwerp (kangaroo) | [img](https://ae-pic-a1.aliexpress-media.com/kf/S316039c82e0348159fb755390eb9c223m.jpg) | kangaroo ×2 | same design, 0.95 | suspected_copied_content 28 (watchlist). Een accessoire voor een ander merk. |
| [AliExpress 1005011992108714](https://www.aliexpress.com/item/1005011992108714.html) "Luxurious Reversible Baby Stroller" | ontwerp (kangaroo) | [img](https://ae-pic-a1.aliexpress-media.com/kf/S63dbd20c65194f518052c90042e5f73cP.jpg) | kangaroo ×2 | ander ontwerp, 0.96 | unrelated 5 |
| [Temu 601100474740031](https://www.temu.com/mu/-womens-vintage-tri-fold-wallet-with-wrist-strap-zippered--pocket-large-capacity-compact-billfold-snap-closure-card-holder-suitable-for-cash-cards-ids-g-601100474740031.html) "tri fold wallet wrist strap" | ontwerp (miniwallet) | [img](https://img.kwcdn.com/product/fancy/86a34144-0c13-4194-9616-cad88c79412e.jpg) | miniwallet ×2 | same design, logo zichtbaar, 0.88 | suspected_copied_content 28. Waarschijnlijk fout-positief. |
| [AliExpress 1005007245137491](https://www.aliexpress.com/item/1005007245137491.html) "Automatic Pop-up Card Clamp, Double Aluminum" | merk | [img](https://ae-pic-a1.aliexpress-media.com/kf/Sd8252f25d2fd4887bdad8a12b9164c99o.jpg) | miniwallet, slimwallet | same design, 0.92 | suspected_copied_content 28. Generieke pop-up kaarthouder. |
| [AliExpress 1005007737238443](https://www.aliexpress.com/item/1005007737238443.html) "Retro Genuine Leather Travel Wallet" | ontwerp (miniwallet) | [img](https://ae-pic-a1.aliexpress-media.com/kf/Scb0a9dd761a44c63a81628e54107cd64y.jpg) | miniwallet ×2 | ander ontwerp, 0.97 | unrelated 5 |

## 4. Conclusie

**Technisch werkt het nu:**
- de preflight slaagt;
- er zijn zoekzinnen zonder merknaam voor elke familie;
- er zijn 179 visuele vergelijkingen gedaan, zonder één AI-fout.

**Als detectie van ontwerpnamaak is er in deze proef nog niets aangetoond:**
- **Ontwerpzoekopdrachten:** van de 62 resultaten waren er 2 "same design", en beide zijn waarschijnlijk fout-positief.
  - Zoekzinnen als "large wheel all terrain stroller" vinden vooral gewone kinderwagens en accessoires van andere merken.
  - Een duidelijke kopie van een Bugaboo- of Secrid-ontwerp zat er niet tussen.
- **Merkzoekopdrachten:** die vinden vooral compatibele onderdelen (Bugaboo) en generieke pop-up kaarthouders (Secrid).
  - Het AI-oordeel "same design" is te ruim. Bij Secrid zei de AI dat bij 51 van de 64 merkresultaten.
  - Dat blijft daarom advies en watchlist, nooit reviewqueue.
- **Tegenover de bestaande engine:**
  - 175 van de 179 listings waren nieuw ten opzichte van de volledige scan.
  - Maar geen van de nieuwe listings is een aannemelijke namaak. De 5 Bugaboo-items in de reviewqueue zijn compatibele onderdelen, waaronder 1 fout-positief op "1:1".
  - De meerwaarde is dus vooral zicht op het aanbod (welke onderdelen, wie gebruikt de merknaam), nog geen extra namaakvondsten.
- **Bekende fout-positief, nog niet opgelost:** "1:1" in "1:1 Material" telt als replica-woord. Dat zit in de bestaande scoring en valt buiten deze fix.

**Voorstel:** eerst één echte sweep in productie na de deploy, om `marketAiStatus` en de foutsoorten te bevestigen. Pas daarna aan de kwaliteit werken. Voor dat kwaliteitswerk zijn twee richtingen:
- een strengere ontwerpvraag aan dezelfde AI;
- zoekzinnen per productvariant.

Een volledige sweep heb ik niet gedraaid.
