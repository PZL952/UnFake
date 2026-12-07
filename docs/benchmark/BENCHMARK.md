# Detection benchmark

`pnpm benchmark` measures the engine on research brands (not customers). Hand labels and known active threats are in
`labels.json`. Benchmark domains are used only there and in tests, never in engine code.

```
pnpm benchmark run --brands merrachi,bugaboo --out .cache/benchmark/x [--ai]   # live scans (~$0.05 DataForSEO per brand)
pnpm benchmark reassess --in .cache/benchmark/x --out .cache/benchmark/y      # same candidates, current scoring (free)
pnpm benchmark score --in .cache/benchmark/y                                   # metrics against labels.json
```

Metrics (review queue = score ≥ 30, as in ops):
- **confirmed**: queue items labelled `confirmed_threat`. **falsePositives**: queue items labelled `false_positive` or
  `legit` (this includes genuine resellers that sit in the queue for a check). **unresolved**: queue items with no label.
- **missedKnownActive**: labelled live threats that did not reach the queue. **duplicateListings**: the same marketplace
  product more than once in the queue. **unassessed**: candidates without any assessment (should be 0).
- **queueLanes**: active / unverified / historical / dismissed counts within the queue.
- Cost: DataForSEO measured from the account balance before and after; AI is the budget estimate ($0.002 per call).
- Review time is not measured; queue size is the proxy.

## Results 2026-12-07 (detection quality overhaul)

Brands: Little Dutch, Pink Gellac, Secrid, Loop Earplugs, Bugaboo, Arte Antwerp, Merrachi, air up, plus Rains as the
holdout (not used while writing the fixes). "Before" = `main` (ef18248) scanned fresh; "after" = fresh scans with this
branch, rescored with the final rules. Both without AI, 40 paid requests per scan. Raw numbers:
`results-2026-12-07.json`; per-domain loss trace: `trace-2026-12-07.json`.

New in the tooling: `pnpm benchmark trace` places every `external` label (domains the user found through reverse-IP
lists, security reports and similar sources; never used by the engine) in a loss stage: 1 never discovered,
2 discovered but over a cap, 3 rejected by relevance, 4 unavailable and low score, 5 classified legit, 6 low score,
or ok (queue / watchlist). Stages 7 (persistence) and 8 (ops queue filter) need the production database and are not
measured here. New metrics: `queueEntities` (one per domain, listing, account or ad), `watchlist` (unreadable
look-alikes at 20–29, not in the queue), `officialInQueue`, `evidenceComplete`.

| Brand | Queue | Queue entities | False pos. | Confirmed | Missed known | Watchlist | Listings in queue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| air up | 30 → 25 | 28 → 25 | 3 → 0 | 0 → 0 | 0 → 0 | 0 → 80 | 9 → 9 |
| Arte Antwerp | 22 → 21 | 21 → 21 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 6 | 11 → 11 |
| Bugaboo | 25 → 16 | 25 → 16 | 2 → 2 | 0 → 0 | 0 → 0 | 0 → 17 | 13 → 12 |
| Little Dutch | 11 → 4 | 11 → 4 | 0 → 0 | 0 → 0 | 2 → 2 | 0 → 10 | 1 → 1 |
| Loop Earplugs | 29 → 23 | 28 → 23 | 0 → 0 | 5 → 5 | 0 → 0 | 0 → 69 | 10 → 6 |
| Merrachi | 20 → 16 | 18 → 11 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 7 | 10 → 7 |
| Pink Gellac | 15 → 8 | 15 → 8 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 4 | 6 → 2 |
| Rains (holdout) | 40 → 11 | 40 → 11 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 46 | 7 → 5 |
| Secrid | 8 → 5 | 8 → 5 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 7 | 2 → 2 |
| **Total** | **200 → 129** | **194 → 124** | **5 → 2** | **5 → 5** | **2 → 2** | **0 → 246** | **69 → 55** |

"Before" had no watchlist: unreadable look-alikes were either in the queue at 30 or invisible below it.

**External domains (47 labelled, 5 brands)**: discovered 15 → 19; in the queue 10 → 4; on the watchlist 1 → 11.
The drop in the queue is a policy change, not a loss: the six that left the queue (airuponline.shop, littledutchfr.com,
loop-earplugs-nl.com, getpinkgellac.shop, pinkgellacstore.shop, secrid-de.com) are sites nobody could read (blocked,
no website); before they sat in the queue at exactly 30 with no content, now they are on the watchlist for a recheck.
Of the 28 never discovered, 17 did not resolve when checked on 2026-12-07 (NXDOMAIN, including 12 of the 13 "random"
domains that look obfuscated in the source list). The other 11 (for example airup.com.de, air-uposterreich.at,
babyglunder.com) were not found by search, urlscan or permutations; reverse-IP expansion would be the next source.

**air up's official Facebook account** (`facebook.com/airup.official`, 60 before) is no longer in the queue: the
official site sits behind a bot checkpoint, and dotted handles never matched the official list (bug fixed).

**Not measured, and why**: true recall and precision (no complete ground truth; only labels); analyst review time
(queue entities is the proxy); AI cost (runs were without AI; the 2026-12-04 measurement was about $0.03 per brand);
measured DataForSEO cost (runs ran in parallel on one balance, so the budget estimate is used: $0.538 before, $0.550
after for 9 brands); stages 7–8 (no production database in the container). Archive copies (web.archive.org) cannot be
fetched from the container, so the archive fallback for unreadable sites was exercised in tests only (0 of 15 per brand
in these runs). Runtime: 6,609 s before, 6,053 s after (9 scans, parallel).

**Remaining issues seen in these queues**: social posts and pages of other businesses whose name contains an
everyday-word brand ("It Rains Fashion"); a scam-checker page (hellojacana.com) classified as a fake shop instead of a
pointer; a gift card page matched by photo (maebe.co.uk); Bugaboo's two old domains (bugaboosales.com, bugabooshop.com)
still at 45; Little Dutch's babyglunder.com and kleinestad.com still not found by any source.

## Results 2026-12-04 (quality stabilization sprint)

Brands: Merrachi, Bugaboo, Little Dutch and Loop Earplugs (audit brands), plus Dopper and Secrid (holdouts, not used
while writing the fixes). Raw numbers: `results-2026-12-04.json`.

**Controlled comparison**: the same 2,298 candidates from one baseline scan, scored by the old code and by the new code.

| Brand | Queue | False pos. | Unassessed | Dup. listings | Confirmed | Missed known |
| --- | --- | --- | --- | --- | --- | --- |
| Merrachi | 12 → 13 | 0 → 0 | 10 → 0 | 1 → 0 | 0 → 0 | 0 → 0 |
| Bugaboo | 29 → 27 | 4 → 2 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Little Dutch | 14 → 12 | 2 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 2 → 2 |
| Loop Earplugs | 21 → 22 | 0 → 0 | 7 → 0 | 0 → 0 | 5 → 5 | 0 → 0 |
| Dopper (holdout) | 23 → 20 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| Secrid (holdout) | 17 → 17 | 1 → 1 | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| **Total** | **116 → 111** | **7 → 3** | **17 → 0** | **1 → 0** | **5 → 5** | **2 → 2** |

Queue increases: Merrachi gains two `m.alibaba.com` listings that were wrongly treated as search pages and loses one
duplicate. Loop gains one listing for the same reason. No threshold or score was raised to get these numbers.

**Fresh scans with this branch and AI on** (search results differ per run, so these do not compare one-to-one):

| Brand | Queue | Active / unverified / historical | False pos. | AI calls | DataForSEO | Runtime |
| --- | --- | --- | --- | --- | --- | --- |
| Merrachi | 14 | 2 / 10 / 2 | 0 | 14 | $0.042 | 678 s |
| Bugaboo | 30 | 3 / 27 / 0 | 2 | 20 (cap) | $0.054 | 364 s |
| Little Dutch | 8 | 0 / 8 / 0 | 2 (resellers) | 8 | $0.054 | 525 s |
| Loop Earplugs | 22 | 4 / 18 / 0 | 0 | 20 (cap) | $0.054 | 838 s |
| Dopper | 23 | 0 / 23 / 0 | 0 | 20 (cap) | $0.052 | 818 s |
| Secrid | 11 | 1 / 10 / 0 | 0 | 11 | $0.056 | 710 s |

Totals: DataForSEO $0.313 measured (baseline scans: $0.331), AI about $0.19 estimated for 93 calls, 0 AI errors.
Meta Ad Library was not part of these runs: its token exists only in production.

## Known remaining issues (from these runs)

- Little Dutch: babyglunder.com and wehkampoutlet.com (live fake shops) were not found by search in either scan. This
  is a recall problem in search, not in scoring.
- Bugaboo: bugaboosales.com and bugabooshop.com (22-year-old domains showing an old retailer's page) stay at 35–45.
- Secrid: deleye.be (long-established retailer) scores 65 because of a shop-kit match on the generic `/metrics/` path,
  shared with boozt.com; secridhk.com (likely the brand's distributor, unverified) is in the active lane.
- Merrachi: the brand's own LinkedIn page is assessed as a web page (suspected impersonation, 30). LinkedIn is not
  handled as a social platform.
- Lookalikes without DNS (NXDOMAIN, e.g. registrar hold) are still dropped before RDAP. See `PLAN.md`.
- The AI cap (20 per scan) is reached on brands with larger queues.
- Holdout queues are only partly hand-labelled, so most of their items count as unresolved.
