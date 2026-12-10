# Certificate Transparency monitor

Eigen, incrementele monitor op **publieke CT-logs**, zonder betaalde CT-leverancier (besluit 2026-12-10: geen
Merklemap). Hij ziet een nieuw nepdomein meestal binnen enkele minuten na de uitgifte van het certificaat, en dat is
vaak de registratiedag (4 van 4 recente gevallen, zie ADVANCED_DISCOVERY_PLAN.md §3.1).

## Hoe het werkt

```
Vercel Cron elke minuut → /api/cron/ct (≤50 s werk, maxDuration 120)
  1. ct_claim_logs: lease op elke ingeschakelde log (overlappende runs lezen nooit dezelfde log)
  2. per log: checkpoint lezen → alleen nieuwe volle tiles (256 certificaten) vanaf ct_logs.next_index
     · eerste run start aan het einde van de log: nooit historie downloaden
     · max CT_MAX_TILES_PER_TICK tiles per run; batches van 8 parallel, in volgorde
     · fout of kapotte tile → stoppen; checkpoint gaat alleen over aaneengesloten, verwerkte tiles
  3. SAN-hostnamen → centrale Aho-Corasick-matcher over ALLE klantmerken tegelijk
     (merktokens + typovarianten van tokens ≥6 tekens, grens-/achtervoegselregels, IDN/homoglyfen, eigen domeinen uit)
  4. ct_record_matches: eerst matches opslaan (dedupe per merk + registreerbaar domein, over certificaten en logs heen),
     daarna pas het checkpoint → na een onderbreking wordt hooguit één batch opnieuw gelezen (at-least-once, idempotent)
  5. ct_add_daily: entries, bytes, tiles, CPU, matches, overgeslagen, fouten per log per dag
  6. merken met nieuwe matches (max 5 per run) → CT-scan in de bestaande jobs-tabel:
     runDiscovery met alleen deze domeinen (geen zoekopdrachten, permutaties of pivots) → DNS/RDAP → inspectie →
     beoordeling → findings (bron ct_log) → bestaande operatormail bij hoge score
```

Elke gewone scan van het merk neemt openstaande CT-matches ook mee. Na de scan krijgen ze status `forwarded`.

Code: `src/discovery/ct/` (tiles, matcher, processLog; geen database), `src/ops/ctWatch.ts` (checkpoints, dedupe,
doorsturen, status), `app/api/cron/ct/route.ts`, `app/(app)/ops/ct/page.tsx`, CLI `pnpm ct:watch`.
Alleen open standaarden: [C2SP static-ct-api](https://c2sp.org/static-ct-api) (tiled logs), lijst van logs uit
Chrome/Apple. Geen code van of afhankelijkheid op een commerciële CT-dienst.

## Herstel na onderbreking

- Lease verloopt na deadline + 60 s; de volgende run neemt de log over.
- Na een storing haalt de monitor de achterstand in (400 tiles ≈ 100k certificaten per minuut per log).
- Is de achterstand groter dan `CT_MAX_BACKLOG_ENTRIES` (standaard 3 miljoen ≈ 4–8 uur), dan springt hij vooruit en
  telt het gat in `skipped_total` / `ct_log_daily.skipped`. Zo groeit het verkeer nooit onbegrensd.
- Achterstand > `CT_ALERT_LAG_MINUTES` (30) of steeds een fout → mail aan `OPS_NOTIFY_EMAIL`, hoogstens elk uur.

## Gemeten (2026-12-10, vanuit de container)

| Log | Certificaten/dag | GB/dag (wire) | CPU-min/dag | Dekking nepshopdomeinen* |
|---|---|---|---|---|
| Google ParcelYard 2027h1 | 14–19 mln | 23–28 | 8–14 | 79,2% |
| Sectigo Statue 2027h1 | 9–15 mln | 14–23 | 6–9 | 60,7% |
| Let's Encrypt Sycamore 2027h1 (uit) | ~15 mln | ~10 (gzip) | ~10 | 69,3% |

\* Aandeel van de registreerbare domeinen dat een log bevatte in een venster van 10 minuten over 14 logs.
ParcelYard + Statue samen: 89,2%; + Sycamore 92,2%; + Tiger 94,6%. 51 echte certificaten van bekende nepshops
stonden verspreid over ~10 logs, dus geen enkele log is volledig.

CPU: ~40–50 ms per 1.000 certificaten (13 merken, 593 patronen). 17,5 uur ParcelYard gaf 16 nieuwe lookalikes
(zoals loopearplugs-loop.com, geregistreerd op dezelfde dag).

**Kosten** (Vercel Pro fluid compute, fra1): 2 logs ≈ 20–25 CPU-minuten/dag ≈ $1,5–2/mnd actieve CPU, plus ~$2–3/mnd
geheugen tijdens het wachten op downloads, plus ~43k aanroepen/mnd ($0,03). Inkomend verkeer (~35–50 GB/dag) wordt
volgens Vercels documentatie niet als Fast Origin Transfer gerekend; **na dag 1 controleren op de usage-pagina**.
Opslag: alleen matches (enkele per dag) en één rij per log per dag.

## Logs uitbreiden

Start: ParcelYard + Statue aan, Sycamore uit. Uitbreiden alleen op meetbare waarde:
- `/ops/ct` toont per log hoeveel matches alleen in die log zaten (30 dagen). Zet een extra log aan
  (`update ct_logs set enabled = true where id = '…'`) als die meer unieke relevante domeinen oplevert dan hij kost.
- Nieuwe log: rij in `ct_logs` met de monitoring-URL (eindigend op `/`). Alleen static-ct-api-logs; RFC6962
  `get-entries` kost 4–5× zoveel verkeer.
- Halfjaarlijkse shards (2027h2) toevoegen vóór 2027h1 dichtgaat.
- Geomys Tuscolo/Trastevere en TrustAsia gaven 429 bij snelle reeksen: eerst langzaam proberen.

## Instellingen (env, alle optioneel)

| Variabele | Standaard | Betekenis |
|---|---|---|
| `CT_MONITOR` | aan | `off` zet de cron stil |
| `CT_MAX_TILES_PER_TICK` | 400 | bovengrens per log per run |
| `CT_MAX_BACKLOG_ENTRIES` | 3000000 | groter gat wordt overgeslagen en geteld |
| `CT_ALERT_LAG_MINUTES` | 30 | drempel voor de achterstandsmail |
| `CT_USER_AGENT` | generiek | nooit project- of klantnamen |

## Ingebruikname

1. **Vóór de merge**: `supabase/migrations/20261210120000_ct_monitor.sql` in de Supabase SQL Editor draaien (additief).
   Zonder migratie doet de cron niets en meldt "ct tables missing".
2. Merge → Vercel maakt de cron `* * * * *` aan. Merken van organisaties met stage `customer` en `prospect` worden
   gevolgd; zonder zulke merken wordt niets gedownload. Treffers van klanten worden automatisch geïnspecteerd; die van
   prospects worden alleen bewaard en door de eerstvolgende (handmatige) scan van dat merk geïnspecteerd.
3. Na een uur: `/ops/ct` (latency, achterstand), na een dag: Vercel usage (bandbreedte, CPU).

Lokaal: `pnpm ct:watch --bench --tiles 150` (geen database, testmerken), `pnpm ct:watch --status`, `pnpm ct:watch`.
