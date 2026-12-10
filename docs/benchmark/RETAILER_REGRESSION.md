# Retailers and distributors flagged as fake webshops (2026-12-10)

Research brands only (not customers). Scans: `pnpm benchmark run --brands bugaboo,secrid --ai --prod-timing`.

## What went wrong on main (f305032 .. 823e4de)
| Site | Main | Cause |
|---|---|---|
| kindermaxx.nl / .de (Secrid: travelbags.nl / .be) | suspected fake webshop 60-85 | shared Facebook pixel between one retailer's country sites counted as a fake-shop kit (+15 and the fake-shop trigger) |
| bugaboo.pl | suspected fake webshop 65-80 | brand-named domain + the word "outlet" was enough, despite 17 years of history |
| bugaboonl.com, bugaboobe.com | 29 | registered 23 days earlier, behind a bot check: capped at the watchlist like any unseen site |
| Secrid photo references | Chipolo card, coin pocket, Ministicks, brooch | sitemap never read (text/xml dropped by safeFetch; nested sitemap index), crawler followed accessory pages |

## Model now
Each assessment carries `dimensions`: brand relevance, fraud evidence, legitimacy, authorization; the score is the
investigation urgency. A suspected fake webshop needs fraud evidence (young domain, deceptive name, prices far below
market, a related site with fraud evidence of its own, a recent look-alike wave, anonymous contact). Shared ids and
kits are relationships (`same_operator`, `shop_kit`, `sister_sites`); they count only as `related_suspect`.
A brand-named shop with legitimacy and no fraud evidence is a probable distributor (watchlist, "ask the brand").
New brand-named domains that hide their content go to the review queue (40) as unseen, not as proven.

## Results (same scan inputs, rules main -> branch)
| | Bugaboo | Secrid |
|---|---|---|
| Suspected fake webshops (all hand-checked legitimate) | 6 -> 0 | 2 -> 0 |
| Review queue | 12 -> 5 | 6 -> 1 |
| bugaboonl.com / bugaboobe.com | 29 -> 40 (queue) | |
| Photo references | 12 strollers, identical | 4 accessories -> 12 wallets; verified photo copies 12 -> 97 (live scan) |

Reassessment of the 2026-12-07 scans of 9 brands: hand-confirmed threats in the queue unchanged (Loop 5/5),
false positives 2 -> 0 (bugaboosales.com, bugabooshop.com: 2004 registrations). The queue grows by unseen
brand-named domains registered in the last 6 months (air up +4, Loop +6, Rains +3).

Regression set: `tests/fixtures/regression-2026-12-10.json` + `tests/retailerRegression.test.ts`; review notes in
`docs/benchmark/labels.json` (`reviewNotes`). Store locators of both brands load by JavaScript/API, so no static
retailer list could be read; distributors are recognized by the brand's own country list instead.
