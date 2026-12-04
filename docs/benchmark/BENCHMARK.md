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
