# Marktplaatsen en productherkenning: benchmark (fase 2, 2026-12-09)

Losstaande test, niets in de engine veranderd. Alle cijfers komen uit echte zoekresultaten en echte modelantwoorden. Handlabels zijn van mij (Claude), gemaakt op miniaturen naast de officiële foto's. Ze zeggen "zelfde ontwerp of niet", **niet** "echt of namaak": dat is op een plaatje niet te zien.

## 1. Kort

- **Vinden op marktplaatsen lukt, zonder ze te bezoeken.** Google Afbeeldingen via DataForSEO met `site:`-zoekopdrachten gaf 9.307 resultaten op 12 marktplaatsen voor 5 merken, met miniatuur, voor $0,29. We hebben geen enkele marktplaatspagina opgehaald, geen login gebruikt en niets omzeild.
- **Kopieën van de officiële foto zijn daar zeldzaam.** 63 van de 7.716 miniaturen (0,8%) leken op een officiële foto, bijna allemaal op Amazon, bol, eBay en TikTok. Op AliExpress, Alibaba, SHEIN en Etsy: 0. Namaakverkopers gebruiken hun eigen foto's. Fotovergelijking (capability A) helpt dus weinig op die marktplaatsen.
- **Hetzelfde ontwerp herkennen (B en C) kan met een goedkoop AI-model, niet met DINO.**
  - OpenAI vision (`gpt-6-luna`) zei "zelfde ontwerp" met 93,5% precisie en 73,5% recall. Kosten: $0,10 voor 465 beoordelingen.
  - DINOv2 en DINOv3 scheiden het nauwelijks (AUC 0,64). SSCD is daar niet voor gemaakt (AUC 0,60).
- **Zonder merknaam is het ontwerp overal.** Een zoekopdracht zonder merk ("ring earplugs", "scent pod bottle", "pop up card holder") gaf in 87% van de resultaten het ontwerp van het merk. Volgens Cloud Vision is op 96% daarvan geen logo of merknaam te zien (volgens OpenAI 83%). Of dat inbreuk is, hangt af van geregistreerde ontwerprechten. Dat kan geen model zeggen.
- **Logo-herkenning (Cloud Vision) kent deze merken niet**, op Bugaboo na (5 treffers). Lezen van tekst (OCR) vond de merknaam op 56 van 222 merkresultaten.

## 2. Opzet

- **Merken.** Bugaboo, Little Dutch, Loop, air up, Secrid (dezelfde als de visuele benchmark; geen klanten).
- **Marktplaatsen.** Alibaba, AliExpress, 1688, Taobao, DHgate, Temu, SHEIN, Amazon (.com), eBay, Etsy, TikTok, bol.
- **Zoekopdrachten.** Per merk en marktplaats een zoekopdracht mét merknaam (bijvoorbeeld "secrid wallet"). Voor de drie merken met een herkenbaar ontwerp ook een zonder merknaam (capability C): "ring earplugs noise reduction silicone", "scent pod flavour water bottle", "aluminium pop up card holder wallet". 96 zoekopdrachten, top 100 per zoekopdracht.
- **Testset.** Per zoekopdracht de top 6. Dat zijn 474 miniaturen. 17 zoekopdrachten kwamen pas later terug van DataForSEO en zitten niet in de testset.
- **Labels.**
  - S: dezelfde foto als een officiële foto.
  - P: hetzelfde ontwerp als het product van het merk (echt of kopie).
  - A: accessoire voor het product.
  - O: ander product.
  - X: onbruikbaar.
  - Uitkomst: 349 P, 100 O, 19 A, 2 S, 4 X. Little Dutch is onzeker gelabeld: het merk heeft heel veel speelgoed dat lijkt op ander pastel houtspeelgoed.
- **Referenties.** 8 tot 10 officiële foto's per merk. De 2 air up-foto's van een verdachte shop zijn eruit gelaten.

## 3. Wat de marktplaatsen opleveren

| Marktplaats | Resultaten | Waarvan losse listing (URL) | Merk-zoekopdracht: zelfde ontwerp | Zonder merk: zelfde ontwerp |
|---|---|---|---|---|
| Alibaba | 793 | 672 | 14/30 | 14/18 |
| AliExpress | 800 | 464 | 16/30 | 11/12 |
| 1688 | 639 | 52 | 2/24 | 12/12 |
| Taobao | 796 | 0 | 16/18 | 6/6 |
| DHgate | 798 | 749 | 17/30 | 11/12 |
| Temu | 798 | 491 | 27/30 | 10/12 |
| SHEIN | 800 | 651 | 13/30 | 11/12 |
| Amazon | 795 | 524 | 22/24 | 13/18 |
| eBay | 790 | 607 | 24/24 | 12/12 |
| Etsy | 799 | 350 | 17/24 | 10/12 |
| TikTok | 699 | 406 | 25/28 | 8/10 |
| bol | 800 | 658 | 29/30 | 11/12 |

- Taobao en 1688 geven via Google bijna geen losse listings: vooral zoek- en winkelpagina's. Voor die twee is dit pad zwak.
- "Zelfde ontwerp" zegt niets over echt of namaak. Op Amazon, eBay en bol zijn het vaak gewone verkopers.

## 4. Drie vermogens, apart gemeten

### A. Is dit de officiële foto? (kopie)

- **Hoe vaak.** De productie-hasher met kleurcheck vond 63 treffers op 7.716 miniaturen. SSCD vond er op de testset geen extra.
- **Met de hand nagekeken:**
  - Ongeveer 10 waren exact dezelfde foto.
  - Ongeveer 47 waren dezelfde officiële studiofoto van het merk, maar in een andere kleur. Dat is echt beeld van het merk, alleen niet in onze referenties.
  - 6 waren fout. Ze kwamen allemaal van één beschadigde Bugaboo-referentie (strepen in het beeld).
- **Les.** Op kleine Google-miniaturen houdt de kleurcheck kleurvarianten van dezelfde fotoshoot niet tegen, en een slechte referentie geeft valse treffers. Referenties dus controleren bij het invoeren.

### B en C. Is dit hetzelfde ontwerp? (productherkenning)

| Methode | Merk-zoekopdracht (n=322) | Zonder merk (n=148) | Kosten |
|---|---|---|---|
| Aandeel "zelfde ontwerp" (basis) | 69% | 87% | |
| DINOv2-small, AUC | 0,68 | 0,59 | CPU |
| DINOv3 ViT-S/16, AUC | 0,68 | 0,60 | CPU |
| SSCD, AUC | 0,62 | 0,53 | CPU |
| OpenAI vision, precisie / recall | 94% / 75% | 92% / 71% | $0,0002 per beoordeling |

- **DINO bij 95% precisie.** Dat haalt DINOv2 maar bij 6% recall, DINOv3 bij 7%. Niet bruikbaar.
- **OpenAI vision per merk:**

  | Merk | Precisie | Recall | Juist afgewezen (specificiteit) |
  |---|---|---|---|
  | air up | 96% | 68% | 75% |
  | Bugaboo | 93% | 76% | 92% |
  | Loop | 90% | 92% | 73% |
  | Secrid | 94% | 81% | 77% |
  | Little Dutch | 100% | 8% | 100% |

  Little Dutch faalt: het model kreeg 2 referentiefoto's, maar het merk heeft honderden producten. Productherkenning werkt alleen per product met een eigen referentie.
- **Merknaam of logo zichtbaar** (een aanwijzing voor merkinbreuk als de verkoper niet geautoriseerd is):

  | Zichtbaar op "zelfde ontwerp" | Met merk-zoekopdracht | Zonder merk |
  |---|---|---|
  | Cloud Vision (logo + OCR) | 56 van 222 | 5 van 129 |
  | Volgens OpenAI | 94 van 222 | 22 van 129 |

  Cloud Vision-logoherkenning kende alleen Bugaboo.

### Inbreukrisico

Niet uit beelden te halen. Het hangt af van:
- of de merknaam of het logo gebruikt wordt;
- of de verkoper geautoriseerd is;
- de prijs;
- of er geregistreerde ontwerprechten zijn.

Voorstel voor de velden per vondst, apart van elkaar:
1. **Kopie-zekerheid:** hasher/SSCD, gemeten.
2. **Productgelijkenis:** AI-oordeel, adviserend.
3. **Merk zichtbaar:** OCR/AI, gemeten.
4. **Inbreukrisico:** alleen een mens, met de juridische basis erbij.

## 5. Kosten van een marktplaatsmodule (schatting)

Per merk per scan:
- 12 marktplaatsen × 2 zoekopdrachten × $0,003 = $0,07;
- AI-beoordeling van de top 20 per zoekopdracht: 480 × $0,0002 = $0,10;
- samen ~$0,17.

| Klanten | Wekelijks | Dagelijks |
|---|---|---|
| 10 | ~$7 per maand | ~$51 per maand |
| 100 | ~$73 per maand | ~$510 per maand |
| 500 | ~$365 per maand | ~$2.550 per maand |

Tijd: 480 AI-beoordelingen duren met 6 tegelijk ~4 minuten. Dat moet een eigen taak worden, niet binnen de gewone scan van 800 s.

## 6. Aanbeveling

1. **Niet integreren:** DINOv2/v3, logo-detectie van Cloud Vision, een eigen model of GPU's. Ze presteren slechter dan een goedkoop AI-model, of kennen de merken niet.
2. **Na jouw akkoord, klein:** een wekelijkse marktplaatsronde met Google Afbeeldingen per marktplaats. Per merk een ontwerpzoekopdracht die de operator invult (dus niets merkspecifiek in de code). Een AI-oordeel "zelfde ontwerp" als **advies**: nooit automatisch bevestigen. Kosten ~$0,7 per merk per maand.
3. **Taobao en 1688 niet via dit pad.** Google heeft daar bijna geen losse listings.
4. **Vooraf nodig:** per product een referentiefoto (werkt niet met 2 foto's voor een merk met honderden producten), en per merk de vraag of er geregistreerde ontwerprechten zijn. Zonder die rechten zijn klonen zonder merknaam vaak niet aan te pakken.

## 7. Beperkingen

- Mijn labels zijn op miniaturen gemaakt: geen grondwaarheid over echtheid. Little Dutch is onzeker gelabeld.
- Eén taal en locatie (Engels, Nederland), alleen amazon.com. Zoekresultaten wisselen per dag.
- Geen Gemini getest: geen sleutel. Geen segmentatie getest: dat voegt op miniaturen weinig toe.
- De resultaten zijn wat Google over de marktplaatsen weet, niet wat er op de marktplaatsen staat.

## 8. Reproduceren

```
pnpm tsx scripts/market-bench/collect.ts post|get|thumbs   # Google Images per marktplaats (DataForSEO)
python3 scripts/market-bench/sheets.py                      # contactbladen voor handlabels
python3 scripts/market-bench/labels.py                      # docs/benchmark/market-labels/labels.txt -> labels.json
pnpm tsx scripts/market-bench/copies.ts                     # hasher (+ SSCD op de testset)
python3 scripts/market-bench/dino.py                        # DINOv2 + DINOv3
pnpm tsx scripts/market-bench/aivision.ts                   # OpenAI vision (AI_MODEL)
pnpm tsx scripts/market-bench/gcvlogo.ts                    # Cloud Vision logo + tekst
python3 scripts/market-bench/evaluate.py
```

Kosten van deze ronde: DataForSEO $0,29, OpenAI $0,10, Cloud Vision binnen de gratis laag.
