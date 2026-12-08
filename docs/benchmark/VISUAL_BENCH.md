# Visuele zoektechniek: onafhankelijke benchmark (2026-12-08)

Losstaande test. Er is niets in de engine veranderd en er zijn geen vaste afhankelijkheden toegevoegd. Alle cijfers hieronder komen uit echte API-antwoorden op dezelfde 50 foto's, die op schijf bewaard zijn (`.cache/vb/raw/`, niet in git). Waar ik iets met de hand heb beoordeeld, staat dat erbij.

## Opzet

- **Foto's.** 10 kernproducten per merk, met de hand gekozen en gecontroleerd. Merken: Bugaboo, Little Dutch, Loop, air up en Secrid. Het overzicht staat in `.cache/vb/refs-sheet.png`.
  - air-up.com blokkeert ons (429). Voor air up komen 8 foto's daarom van prijsvergelijkers en 2 van de verdachte shop airup-sale.de.
- **Zoekdiensten.** Dezelfde 50 foto's gingen naar:
  - DataForSEO `search_by_image`: dit is de huidige engine.
  - Google Lens via SerpApi, met `type=exact_matches`.
  - Google Cloud Vision, met `WEB_DETECTION`.
  - SerpApi `type=products` is door SerpApi stopgezet ("discontinued") en kon dus niet getest worden.
- **Controle van foto's.** Per foto heb ik de top 10 van elke dienst automatisch vergeleken met onze eigen fotovergelijking (`photoMatch.ts`, dezelfde drempels als in productie). De afgewezen treffers heb ik daarna met de hand nagekeken aan de hand van naast-elkaar-bladen.
- **Nieuwe domeinen.** Een domein telt als "nieuw" als het geen officieel domein is, de merknaam in de domeinnaam heeft, en in de laatste benchmarkscans van de engine voor hetzelfde merk nergens als kandidaat voorkwam.
- **Bereikbaarheid.** Gecontroleerd met DNS. Van 32 domeinen (elk 5e) heb ik de homepage opgehaald.

## Resultaten

| | DataForSEO (nu) | Google Lens (SerpApi) | Cloud Vision |
|---|---|---|---|
| Treffers totaal / unieke sites | 395 / 182 | 16.001 / 3.502 | 2.071 / 609 |
| Geeft beeld-URL per treffer | nee | ja | ja (full/partial) |
| Top 10: zelfde foto volgens onze hasher | n.v.t. | 313/482 (65%) | full 131/135 (97%), partial 98/169 (58%) |
| Domeinen met merknaam, niet officieel | 16 | 178 | 67 |
| Daarvan nieuw voor de engine | 12 | 138 | 59 |
| Mediane looptijd per foto | 128 s (wachtrij), max 714 s, 1 van 50 kwam niet terug | 5,6 s | 1,2 s |
| Kosten in deze test | $0,029 | $0 (gratis plan, 50 van 250/maand) | $0 (gratis 1.000/maand) |
| Prijs daarna | ~$0,0006 per foto (gemeten) | Starter $25 per 1.000 = $0,025 per foto | $3,50 per 1.000 = $0,0035 per foto |

- **Lens.** Ik heb 16 Lens-treffers met de hand bekeken die onze hasher afwees. Daarvan waren er 10 toch dezelfde foto, ingezoomd of op een andere achtergrond. De andere 6 waren hetzelfde product op een andere foto of in een andere kleur. Er zat geen ongerelateerd plaatje tussen. Geschat is ongeveer 86% van de Lens-top-10 dezelfde foto en bijna 100% hetzelfde product.
- **Vision "partial".** Hier heb ik 12 afgewezen treffers met de hand bekeken. Vooral andere foto's van dezelfde productlijn; 2 waren de foto in een collage. "Partial" betekent bij Vision dus "lijkt erop", niet "kopie".
- **Unie van nieuwe domeinen.** Samen gaat het om 172 domeinen: 93 voor Loop, 71 voor air up, 4 voor Secrid, 3 voor Bugaboo en 1 voor Little Dutch.
  - Bereikbaarheid: 158 zijn live en 14 geven NXDOMAIN.
  - Per dienst: 111 alleen via Lens, 32 alleen via Vision, 27 via allebei.
- **Steekproef van 32 live nieuwe domeinen.**
  - 25 hebben een titel als die van een nepshop: "Outlet", "Billige", "Clearance Sale", "Goedkoop Prijs", nep-artikelcodes zoals "KDQT-78406".
  - 4 zijn mogelijk legitiem: loopearplugs.jp, loopearplugs.in en bugabooarabia.ae (alle drie op Shopify), en bugaboo.cn.
  - 1 is een marktplaats in Oekraïne.
  - Bij 2 is de titel onduidelijk.
  - Bijna alle shops geven ons 406 achter Cloudflare. De pagina zelf kon ik dus niet controleren; we omzeilen geen blokkades. Wat ik weet komt uit de titel en de foto die Lens of Vision liet zien.
- **IP-clusters.** Meerdere nieuwe domeinen delen een IP: 45.14.225.5 (7 air up-shops), 196.244.72.107 (4 air up), 165.231.26.239 (2 Loop). Dat wijst op dezelfde netwerken.

**Let op.** "Nieuw voor de engine" bewijst nog geen inbreuk. Een domein met de merknaam dat de officiële productfoto toont, is een sterk signaal van imitatie en gekopieerde content. Het bewijst geen namaak. De merkrechtelijke beoordeling blijft mensenwerk.

## DINOv3 (offline, ViT-S/16, als vergelijker, niet als zoekmachine)

Cosinus-gelijkenis tussen de referentiefoto en de kandidaat. Klassen met de hand of door de hasher gelabeld:

| Klasse | n | min | mediaan | max |
|---|---|---|---|---|
| Zelfde foto (hasher) | 60 | 0,87 | 0,95 | 1,00 |
| Zelfde foto (hand, hasher miste) | 10 | 0,61 | 0,88 | 0,96 |
| Zelfde product, andere foto | 15 | 0,57 | 0,85 | 0,95 |
| Ander product, zelfde merk | 225 | 0,12 | 0,44 | 0,93 |
| Ander merk | 1000 | −0,06 | 0,13 | 0,55 |

- **Wat DINOv3 wel kan.** Het scheidt goed "dit gaat over hetzelfde soort product" van "iets heel anders".
- **Wat DINOv3 niet kan.** Het kan "dezelfde foto" niet onderscheiden van "andere foto van hetzelfde product". Ook producten van hetzelfde merk overlappen tot 0,93. Daarmee is het geen bewijs van kopiëren.
- **Licentie.** De licentie staat commercieel gebruik toe.

## Reverse IP

- Eén gratis zoekopdracht via hackertarget op het IP van air-up-belgium.com leverde 8 air up-nepdomeinen op. Daarvan vond Lens er 2 en Vision en DataForSEO samen ook die 2. De **andere 6 vond geen enkele beelddienst**.
- Het gratis quotum (ongeveer 20 per dag) was daarna op. De drie IP-clusters hierboven kon ik dus niet meer naslaan.
- Kanttekening: dit startpunt kwam uit eigen eerder onderzoek van de gebruiker en is dus niet blind gekozen.
- De prijs van het betaalde abonnement van hackertarget heb ik niet kunnen controleren: de pagina zit achter Cloudflare.

## Aanbeveling

1. **Integreren: Cloud Vision Web Detection**, alleen als ontdekkingsbron, niet als bewijs.
   - Het is de officiële Google-API, snel (1,2 s) en goedkoop (~$0,04 per scan bij 12 foto's).
   - Treffers van het type "full" waren in 97% van de gevallen echt dezelfde foto.
   - Het vond 59 domeinen met de merknaam die de engine niet had.
   - Treffers blijven via onze eigen fotocontrole gaan.
2. **Keuze voor de oprichter: Google Lens via SerpApi.**
   - Het grootste bereik verreweg: 138 nieuwe domeinen, en ongeveer 86% is dezelfde foto.
   - Kosten: ~$0,30 per scan bij 12 foto's op het Starter-plan.
   - Risico: Google heeft SerpApi in december 2025 aangeklaagd voor het omzeilen van Google's botbescherming. Delen van die zaak zijn inmiddels afgewezen, maar het blijft een afhankelijkheid van een partij die door Google wordt bestreden.
   - Hetzelfde geldt in principe voor de Google-resultaten die we nu al van DataForSEO krijgen.
3. **Gratis verbeteren, ongeacht de keuze: onze eigen fotocontrole.** Die mist ingezoomde kopieën: 10 van de 16 afgewezen Lens-treffers waren toch dezelfde foto. Kandidaatfoto's ook tegen uitsnedes vergelijken is een kleine wijziging, te testen met de bestaande offline set.
4. **Integreren, klein: reverse IP vanaf bevestigde nepshops.** Het vindt netwerken die geen enkele beelddienst ziet: 6 van de 8 in deze test. Shopify- en Cloudflare-IP's overslaan. De bron en prijs moeten nog gekozen worden.
5. **Niet integreren: DINOv3**, als bewijs van kopiëren. Hooguit later als filter "zelfde soort product".
6. **Al eerder afgewezen, niet opnieuw getest:**
   - TinEye: duur (minimaal ongeveer $200), vooral het open web.
   - Apify-actoren: adverteren het omzeilen van botcontroles, dat is in strijd met onze regels.
   - SSCD en OpenCV: al gedekt door onze hashing.
   - Logodetectie.

## Reproduceren

```
pnpm tsx scripts/visual-bench.ts fetch --provider dataforseo|serpapi_exact|gcv   # sleutels via env
pnpm tsx scripts/visual-bench.ts normalize
pnpm tsx scripts/visual-bench/verify.ts            # top 10 tegen photoMatch
pnpm tsx scripts/visual-bench/pairs.ts serpapi_exact no_copy 16 out.png   # naast-elkaar-blad voor handcontrole
node scripts/visual-bench/compare.cjs && node scripts/visual-bench/live.cjs # nieuw voor de engine + DNS
node scripts/visual-bench/dinoset.cjs && python3 scripts/visual-bench/dino_embed.py .cache/vb/dinofiles.json .cache/vb/dinoemb.json
```

De samengevatte cijfers staan in `docs/benchmark/visual-bench-2026-12-08.json`.

Bronnen: [Google over SerpApi](https://blog.google/technology/safety-security/serpapi-lawsuit/), [Bloomberg Law: zaak afgewezen op bevoegdheid](https://news.bloomberglaw.com/ip-law/google-lawsuit-against-data-scraper-tossed-over-authority-issue).
