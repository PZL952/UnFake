# Visuele zoektechniek: benchmark en fase 1 (2026-12-08, herzien)

Dit document vervangt de eerste versie van vandaag. Die had fouten en te sterke conclusies; hoofdstuk 2 zegt precies wat er veranderd is. Alle cijfers komen uit echte API-antwoorden en echte scans. Waar ik iets met de hand heb beoordeeld, staat dat erbij. Handlabels zijn van mij (Claude), niet van een merkhouder: dat is geen grondwaarheid over namaak, alleen over "zelfde foto of niet".

## 1. Kort

- **Grootste winst was gratis.** DataForSEO stuurt bij elke zoekopdracht op foto al ~60 beeldtreffers mee (het blok `images`). De engine gooide die weg. Met dat blok erbij vindt DataForSEO 61 in plaats van 12 nieuwe domeinen met de merknaam, zonder extra kosten. Dat is nu ingebouwd.
- **Het verschil tussen Lens en DataForSEO was vooral diepte.** Bij gelijke diepte (top 8 per foto) vonden ze evenveel: DataForSEO 9, Lens 10, Vision 3. Lens geeft tot ~400 treffers per foto, Vision ~41, DataForSEO 8 organische plus ~60 beeldtreffers.
- **Lens voegt nog steeds het meeste toe.** Na het gratis herstel vindt Lens nog 86 nieuwe domeinen die DataForSEO en Vision samen niet hadden (72 zonder de twee nepshop-foto's van air up).
- **Fotocontrole is beter geworden.** Een kleurcheck en een tweede stap met SSCD (kopie-detectiemodel van Meta, op de CPU) halen op de holdout-set 83,8% van de kopieën in plaats van 79,8%, met 0 valse treffers.
- **Wat bewezen is en wat niet.** Een domein met de merknaam dat de officiële foto toont, is een sterk signaal van imitatie. Het is geen bewijs van namaak. Dat blijft mensenwerk. Geen van deze diensten beslist iets automatisch.

## 2. Correcties op de eerste versie

| Wat er stond | Wat klopt | Hoe gecontroleerd |
|---|---|---|
| 172 nieuwe domeinen: 111 alleen Lens, 32 alleen Vision, 27 beide | De verdeling telde DataForSEO niet mee. Juist: alleen Lens 103, alleen Vision 32, Lens+Vision 25, Lens+DataForSEO 8, alle drie 2, alleen DataForSEO 2 (= 172). Met het beeldblok van DataForSEO erbij: 190. | `scripts/visual-bench/overlap.cjs` |
| "158 zijn live" | 158 hebben een DNS-record. Dat is niet hetzelfde als een werkende shop. Op HTTPS: 12× 200, 11× 301, 3× 403, 131× 406 (Cloudflare weigert onze eerlijke user-agent), 1 geen antwoord. Voor 131 domeinen weten we dus niet wat er op de pagina staat. | `live.cjs`, één GET per domein, geen omzeiling |
| "25 van 32 zijn nepshops" | 25 van 32 hebben een **titel** die op een nepshop lijkt (95%-betrouwbaarheidsinterval 61–89%). Een titel is een aanwijzing, geen vastgestelde fraude. | handmatig, steekproef elk 5e domein |
| "Lens 138 nieuw, Vision 59, DataForSEO 12" | Klopt als telling, maar de maat zelf is scheef: hij telt alleen domeinen **met de merknaam erin**. Nepshops zonder merknaam (zoals babyglunder.com en kleinestad.com voor Little Dutch) vallen erbuiten. En het verschil komt grotendeels door diepte (zie 3). | `compare.cjs` |
| "~86% van de Lens-top-10 is dezelfde foto" | 410 van 482 = 85% (95%-BI 82–88%). Hasher-treffers met de hand nagekeken: 46 van 48 echt dezelfde foto (2 kleurvarianten), 95%-BI 86–99%. | 244 handlabels in `docs/benchmark/visual-labels/` |
| air up-referenties | 2 van de 10 air up-foto's kwamen van de verdachte shop airup-sale.de. Dat mag niet: referenties horen officieel te zijn. Zonder die 2 foto's: DataForSEO 10, Lens 112, Vision 40 nieuwe domeinen. Voor air up kwamen 39 van de 71 nieuwe domeinen alleen via die 2 foto's. Vanaf nu: alleen officiële foto's of foto's van bekende verkopers (prijsvergelijkers), met bron en reden. | `overlap.cjs 30,31` |
| "SSCD en OpenCV: al gedekt door onze hashing" | Niet waar. Getest in hoofdstuk 4: SSCD vindt kopieën die de hashes missen. SIFT/ORB (OpenCV) scoren slechter dan de hashes. | `sscdeval.ts`, `route.ts`, `score_pairs.py` |

## 3. Diepte per dienst

| Per foto (gemiddeld) | DataForSEO organisch | DataForSEO beeldblok | Google Lens (SerpApi) | Cloud Vision |
|---|---|---|---|---|
| Treffers | 7,9 | 58,8 | 320 | 41,4 |
| Nieuwe merknaam-domeinen bij top 8 | 9 | | 10 | 3 |
| Nieuwe merknaam-domeinen bij top 50 | 10 | | 41 | 40 |
| Nieuwe merknaam-domeinen, alles | 12 | 55 (samen 61) | 138 | 59 |

- **Beeldblok van DataForSEO.** Met de hand nagekeken: 20 treffers uit het blok die de hasher afwees. 7 waren toch dezelfde foto (ingezoomd of op een andere achtergrond), 10 hetzelfde product op een andere foto, 3 een verwant product. Op de top 10 per foto matchte de hasher 162 van 490 miniaturen. Geschat is ~57% van de top 10 dezelfde foto (ruwe schatting, kleine steekproef). Lens zit op 85%: Lens is preciezer en dieper, DataForSEO is goedkoper.
- **Meer diepte bij DataForSEO kopen gaat niet.** `depth=100` en `max_crawl_pages=10` gaven in een test precies hetzelfde antwoord (10 items, waarvan 1 beeldblok met 60 treffers) tegen dezelfde prijs ($0,0006).

## 4. Fotocontrole (is dit echt dezelfde foto?)

Set van 1.572 paren referentie ↔ kandidaat. Positief: hasher-match of met de hand "zelfde foto". Negatief: met de hand "ander foto" of "verwant", kleurvarianten, en andere referenties van hetzelfde merk. De oude hasher had op de holdout geen valse treffers, maar op de afstelset 14: kleurvarianten van dezelfde foto. Gesplitst op referentienummer: even = afstellen, oneven = holdout (alleen gebruikt om te meten).

| Methode (holdout) | Recall kopieën | Valse treffers |
|---|---|---|
| Oude hasher (dHash + pHash, uitsnedes) | 81,0% | 0 (afstellen: 14 kleurvarianten als kopie) |
| + kleurcheck | 79,8% | 0 (afstellen: 14 → 4) |
| + SSCD als tweede stap, drempel 0,80 (productie, int8) | **83,8%** | **0** |
| SSCD drempel 0,75 | hoger | 5 |
| SIFT / ORB (OpenCV) met geometrische check | lager dan de hasher | |
| DINOv3 | scheidt "zelfde foto" niet van "zelfde product" | |

- **Eerlijk over de drempel.** De afstelset kon 0,75 en 0,80 niet van elkaar scheiden. De holdout liet zien dat 0,75 valse treffers geeft; daarom 0,80. De holdout is dus voor één keuze gebruikt.
- **Kosten.** SSCD kost ~0,63 s per foto op de CPU. Maximaal 60 per scan (`MAX_SSCD_CHECKS`), alleen waar de hashes niets vonden en alleen bij de 3 meest gelijkende foto's per pagina die de kleurcheck halen.
- **Model.** `models/sscd-int8.onnx` (24,8 MB), omgezet uit `sscd_disc_mixup`. De code van SSCD is MIT. Voor de gewichten staat er geen aparte licentie; dat is een open punt voor de oprichter.

## 5. Wat er in fase 1 gebouwd is

Alles staat achter een eigen schakelaar en limiet. Zonder sleutel draait de engine zoals voorheen.

- **Cloud Vision WEB_DETECTION** (`GOOGLE_VISION_API_KEY`, uit met `VISION_SEARCH=0`). De soorten treffers blijven gescheiden: pagina met volledige match, pagina met gedeeltelijke match, volledige afbeelding, gedeeltelijke afbeelding, gelijkende afbeelding. Een treffer is een ontdekking, geen bewijs.
- **Google Lens exact matches via SerpApi** (`SERPAPI_KEY`, uit met `LENS_SEARCH=0`). Alleen `type=exact_matches`; het stopgezette `type=products` wordt niet gebruikt. Geen paginering bij deze API; treffers worden ontdubbeld en per foto begrensd (`LENS_HITS_PER_IMAGE`, 60).
- **DataForSEO beeldblok** (gratis, `DFS_IMAGE_HITS_PER_PHOTO`, 40); de miniaturen worden net zo gecontroleerd als die van Lens en Vision. Opnieuw proberen bij 502-fouten van DataForSEO.
- **Onafhankelijke controle.** Eerst de miniatuur van de dienst tegen de officiële foto (werkt ook als de shop ons blokkeert), daarna de pagina zelf waar dat kan. Alleen een gecontroleerde kopie telt mee in de score. Geblokkeerde pagina's blijven "niet gecontroleerd".
- **Reverse IP, begrensd.** Alleen vanaf kandidaten met een eerdere score van 45 of hoger, één stap diep, maximaal 3 IP's per scan, een IP pas na 14 dagen opnieuw. Gedeelde netwerken (Cloudflare, Shopify, grote hosts, of meer dan 60 domeinen op het IP) worden overgeslagen. Een gedeeld IP bewijst geen eigenaarschap of fraude; de score zegt dat ook. Bron: HackerTarget (gratis ~20 per dag, `HACKERTARGET_API_KEY` optioneel).
- **Referentiefoto's.** Tot 30 per merk (`VISUAL_REFERENCE_MAX`): eerst wat de operator invoert, dan onderscheidende foto's van de officiële site (geen herhalingen, geen banners, niet op 3+ producten). Elke foto heeft een bron en een reden in `metrics.referencePhotos`. Handmatig goedkeuren gebeurt nu via het invoeren van productfoto's in ops; een aparte goedkeurknop is niet gebouwd (eenvoud).
- **Kostenbeheer.** Per dienst een limiet per scan (`VISION_IMAGES_PER_SCAN`, `LENS_IMAGES_PER_SCAN`, 12) en per maand (`VISION_MONTHLY_MAX` 1000, `LENS_MONTHLY_MAX` 250, telt alle scans van de maand). Een foto die in de laatste 14 dagen al gezocht is, wordt overgeslagen. Overgeslagen onderdelen staan met reden in de scanmetrics. Elk rapport noemt engineversie en git-commit. Een tijdslimiet per scan slaat optionele stappen over als de 800 s van de cronfunctie in zicht komen.

## 6. Voor en na op 5 merken (echte scans)

Elk merk één echte scan met de nieuwe engine (`.cache/benchmark/visual-after`), vergeleken met de laatste scan ervoor (Bugaboo: baseline van 2026-12-04, met een oudere engine; de rest: `after-recheck` van vandaag). Beide kanten zijn opnieuw beoordeeld met dezelfde, nieuwste scoreregels (`pnpm benchmark reassess`), zodat alleen de ontdekking en de fotocontrole verschillen. Eén scan per kant: zoekresultaten wisselen per dag, dus kleine verschillen zijn ruis.

| Merk | Kandidaten | Reviewqueue | Nieuw in queue, via foto-zoeken | Gecontroleerde fotokopieën | Kosten per scan | Looptijd |
|---|---|---|---|---|---|---|
| Bugaboo | 342 → 1.980 | 15 → 24 | 6 | 0 → 92 | $0,07 → $0,41 | 699 → 995 s |
| Little Dutch | 395 → 2.099 | 5 → 6 | 4 | 23 → 125 | $0,04 → $0,41 | 360 → 929 s |
| Loop | 402 → 1.920 | 23 → 27 | 4 | 13 → 75 | $0,04 → $0,41 | 440 → 994 s |
| air up (8 foto's) | 549 → 1.340 | 22 → 20 | 0 | 0 → 50 | $0,05 → $0,28 | 445 → 796 s |
| Secrid (4 foto's) | 393 → 657 | 7 → 6 | 0 | 3 → 70 | $0,05 → $0,18 | 360 → 877 s |
| **Totaal** | 2.081 → 7.996 | 72 → 83 | 14 | 39 → 412 | $0,25 → $1,69 | |

- **Valse treffers volgens de labels:** 2 → 2 (alleen Bugaboo heeft genoeg labels). Bekende externe nepdomeinen gevonden: Little Dutch 1 → 3 (kleinestad.com via Lens, zonder merknaam in het domein; littledutch-eshop.cz via Vision), air up 10 → 10, Loop 3 → 3, Secrid 1 → 1.
- **De 14 nieuwe queue-items via foto-zoeken, met de hand bekeken** (mijn lezing, geen grondwaarheid):
  - Het bekijken waard (4 sites): een pest-control-domein dat een "NEW Bugaboo Giraffe" verkoopt, loopearplugsglobal.com ("Loop United States", 2 pagina's), bugabooarabia.ae (3 pagina's) en bugaboo.pl. Of die laatste twee officiële distributeurs zijn, weet ik niet.
  - Onduidelijk: een Amazon-listing van Le Toy Van met de Little Dutch-foto.
  - Gewone verkopers of posts (6): een Canadese babywinkel, een Nederlandse outletwinkel, 2 Instagram-posts, een TikTok Shop- en een Amazon-listing van Loop.
- **Nieuwe domeinen met de merknaam:** 90 (Loop 47, air up 33, Bugaboo 8). 63 daarvan zijn in die ene scan **niet bekeken**: de scan bekijkt maximaal 60 pagina's, de rest volgt in de volgende dagelijkse scans. 23 staan op de watchlist (meestal geblokkeerd), 3 in de queue.
- **Fotokopieën ×10.** Vooral via de miniatuur van de dienst (Lens, Vision, DataForSEO). Dat is bewijs dat de officiële foto op die pagina staat, ook als de pagina ons blokkeert. SSCD vond er 8 extra (7 bij air up).

**Problemen die de benchmark vond en die nu opgelost zijn:**
- Verkopers (bol.com, Amazon) met de officiële foto kwamen in de queue als "gekopieerde inhoud", omdat de titel ontbrak of de merknaam anders geschreven stond ("Loop Switch oordopjes" voor "Loop Earplugs"). Nu: de woorden uit de URL tellen als de titel onbekend is, een onbekende titel is geen "noemt het merk niet", en een merknaam die eindigt op een productwoord matcht ook op de rest plus een productwoord. Bestsellerlijsten, Amazon-merkwinkels, bol-categoriepagina's, TikTok Shop-zoekpagina's en prijsvergelijkers tellen niet als listing.
- Foto-zoeken voegt honderden pagina's toe met de merknaam in de titel. Die duwden domeinen **met de merknaam erin** voorbij de limiet van 60 pagina's. Nu gaan domeinen met de merknaam altijd eerst. Een herhaalde Loop-scan met deze fix liet 29 in plaats van 33 merknaam-domeinen liggen: een kleine verbetering, en die scan had ook een andere fixture, dus niet hard.
- **Looptijd.** Lokaal duurden de scans 800 tot 995 s; de cronfunctie heeft 800 s. Nu is er een tijdslimiet (720 s): foto-zoeken, fotocontrole en SSCD worden overgeslagen als de tijd op raakt, met de reden in de scanmetrics. Elke scan noteert nu ook seconden per stap. **Dit moet in productie gecontroleerd worden** voor het op alle klanten aangaat.
- DataForSEO gaf vanavond in golven 502-fouten (13 van 38 aanroepen in één scan). Nu twee keer opnieuw proberen.

## 7. Kosten

Gemeten per scan (12 foto's per dienst): DataForSEO ~$0,06–0,07 (was $0,04–0,07), Cloud Vision 12 × $0,0035 = $0,042, Lens 12 × $0,025 = $0,30 (Starter-plan; nu gratis plan). Wat deze ronde echt kostte: ~$0,50 DataForSEO, Vision binnen de gratis 1.000, Lens 114 van de 250 gratis zoekopdrachten deze maand. Ruim binnen de $25.

Aanname per klant: 1 merk, dagelijkse scan, 30 referentiefoto's, elke foto elke 14 dagen opnieuw ≈ 64 zoekopdrachten per dienst per maand.

| Klanten | Lens-zoekopdrachten/maand | SerpApi-plan | Vision (na 1.000 gratis) | Extra per klant per maand |
|---|---|---|---|---|
| 10 | 640 | Starter $25 | $0 | ~$2,50 |
| 100 | 6.400 | Production $150 | ~$19 | ~$1,70 |
| 500 | 32.000 | Big Data $275 is 30.000: herzoeken naar 30 dagen, dan 15.000 = Production $150 | ~$108 (bij 14 dagen) | ~$0,50–0,80 |

Prijzen gecontroleerd op 2026-12-08: [SerpApi](https://serpapi.com/pricing), Cloud Vision $3,50 per 1.000 na 1.000 gratis per maand. HackerTarget betaald: prijs niet te zien (pagina achter Cloudflare). SSCD: alleen CPU-tijd binnen de bestaande Vercel-functie (~40 s per scan in het slechtste geval).

## 8. Aanbeveling (fase 3): de kleinste combinatie die werkt

1. **Altijd aan, gratis:** het DataForSEO-beeldblok, de kleurcheck en SSCD. Geen extra kosten, meer kopieën, geen extra valse treffers in de holdout.
2. **Aan: Cloud Vision.** Officiële Google-API, ~$0,04 per scan, "volledige match" is in 97% dezelfde foto. Vond 59 nieuwe merknaam-domeinen en littledutch-eshop.cz.
3. **Jouw keuze: Google Lens via SerpApi.** Voegt het meeste toe (86 domeinen die de rest niet had, kleinestad.com zonder merknaam), maar met het juridische risico hierboven en $0,30 per scan. Voorstel: aan met de maandlimiet; het gratis plan (250/maand) is genoeg voor ~20 scans. Een betaald plan alleen na jouw akkoord.
4. **Aan, klein: reverse IP.** Gratis quotum; nauwelijks getest op schaal.
5. **Niet:** DINOv3 als bewijs, TinEye, Apify-actoren, een eigen model of GPU's.
6. **Eerst controleren in productie:** de looptijd per scan (seconden per stap staan nu in de scanmetrics).

## 9. Risico's en grenzen

- **SerpApi.** Google heeft SerpApi in december 2025 aangeklaagd voor het omzeilen van botbescherming. Delen van die zaak zijn afgewezen op bevoegdheid. Het blijft een afhankelijkheid die kan wegvallen of juridisch gevoelig kan worden. Hetzelfde geldt in principe voor de Google-resultaten van DataForSEO. Cloud Vision is de officiële Google-API.
- **Blokkades.** Veel shops weigeren ons (406 achter Cloudflare). We omzeilen dat niet; die kandidaten blijven "niet gecontroleerd". De miniatuur van de dienst laat wel zien dat de dienst de officiële foto op die pagina zag.
- **Maat.** "Nieuw domein met merknaam" mist nepshops zonder merknaam. Reverse IP en de fotocontrole op pagina's dekken een deel daarvan.
- **Reverse IP is nauwelijks getest.** Het gratis quotum van HackerTarget was de hele dag op; de drie clusters (45.14.225.5, 196.244.72.107, 165.231.26.239) zijn niet opnieuw nagelopen. In de benchmark draait reverse IP niet: het start vanaf sites die een **eerdere** scan 45 of hoger gaf, en een benchmarkscan begint zonder geschiedenis. Alleen de unit-tests dekken het.
- **Eén scan per kant.** De voor- en na-scans liepen op verschillende momenten (en Bugaboo met een oudere engine). Zoekresultaten wisselen; kleine verschillen zijn ruis.
- **air up-referenties in de engine** komen nu van prijsvergelijkers (Klarna, beslist), niet van verdachte shops, omdat air-up.com ons blokkeert.

## 10. Reproduceren

```
pnpm tsx scripts/visual-bench.ts fetch --provider dataforseo|serpapi_exact|gcv   # sleutels via env
pnpm tsx scripts/visual-bench.ts normalize
pnpm tsx scripts/visual-bench/verify.ts                       # top 10 tegen photoMatch (VB_PROVIDER/VB_OUT voor één dienst)
node scripts/visual-bench/compare.cjs && node scripts/visual-bench/overlap.cjs [30,31]
pnpm tsx scripts/visual-bench/sscdeval.ts                     # SSCD op de 1.572 paren
pnpm benchmark run --brands <merk> --out <map>                # echte scan, voor/na
```

Bronnen: [Google over SerpApi](https://blog.google/technology/safety-security/serpapi-lawsuit/), [Bloomberg Law: zaak afgewezen op bevoegdheid](https://news.bloomberglaw.com/ip-law/google-lawsuit-against-data-scraper-tossed-over-authority-issue).
