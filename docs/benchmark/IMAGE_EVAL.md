# Reverse image search: evaluation (2026-12-08)

Research brands only (`fixtures/brands`, not customers). Google image search (DataForSEO `search_by_image`) is a
**discovery** tool: it returns pages with the same photo and pages with merely similar pictures. Since this change a
page only counts as showing the brand's photo after a deterministic comparison (`src/discovery/photoMatch.ts`).

## Root causes found

1. **No photos were searched for half the brands.** The photo reader only followed `/products/…`-style links.
   Lightspeed (`/eettafel-napoli.html`), Next.js/headless shops (`/en-us/secrid-brooch-silver/`) and others gave 0 photos:
   MountainsFlame, Secrid, Little Dutch, Bugaboo and air up ran **0** photo searches in the 2026-12-07 baselines.
2. **Similarity was scored as evidence.** Only fetched web shops (max 30) were checked; marketplace listings and social
   posts found by image search got points without any check, with the signal text "shows the official photo".
   Examples that reached the review queue: an Instagram post and a reel (Pink Gellac), a Pinterest pin and a Facebook
   post about the weather in a Pakistani town (Rains).
3. **The old check (dHash ≤ 10 on the whole picture) missed most edited copies**: mirrored 5/50, cropped 1–7/50,
   padded 1/50 on the synthetic holdout below.
4. **A brand name typo silently costs findings.** The MountainsFlame ops scan used "MauntainsFlame" for every search
   and the Meta ad search (0 Meta ads vs 8 with the right name).

## What changed

- Product pages are recognised by their markup (`og:type` product, JSON-LD Product with an offer), found via the home
  page, category pages and the sitemap; the reader learns the shop's URL shape. Gift cards, size charts, banners
  (a photo on 3+ products) and repeats of one photo are left out. Up to 12 photos; image queries take at most 30 % of
  a scan's search queries (7 with the default limit of 30 paid requests, ~$0.004).
- Comparison: SHA-256 (identical file), then difference hash **and** DCT perceptual hash (both must be close) on the
  whole picture, mirrored, without a plain border, and on ~200 crop windows of the official photo (4 scales × 25
  positions, plain and mirrored). Crop/border matches use stricter limits (8/10 bits) than whole-picture matches
  (12/14 bits); pictures that are mostly plain background use 6/8 bits.
- Verdicts stored per finding (`facts.photoCheck.verdict`): `exact_file`, `near_duplicate`, `modified_copy`,
  `no_copy` (similar or unrelated picture), `unverifiable` (page or images unreadable). Distances are bits of 64,
  never shown as a probability.
- Every image-search hit is checked: inspected pages use their images, listings/social/uninspected pages get one light
  fetch (blocked or login wall = `unverifiable`, never bypassed). At most 60 per scan, free requests only.
- Only verified copies add points. A listing that does not name the brand but shows its photo becomes
  `suspected_copied_content` (35; 40 on cross-border marketplaces). A listing that names the brand and uses its photo
  gets no extra points (resellers do that). Unverified hits get an explicit signal and no points.
- Scan metrics: `officialPhotosRead`, `photoChecks` (counts per verdict), `sitesShowingOfficialPhotos` (distinct
  official photos per site; resized copies of one photo count once), `brandNameWarning`.
- Ops finding page: official photo and the closest page image side by side, fetched and re-encoded by the server
  (the suspect site never sees the analyst's browser), with the verdict and both distances.

## Offline evaluation (no paid calls) — `scripts/image-eval.ts`

85 reference photos (MountainsFlame 24, Little Dutch 19, Loop 13 from the official sites; air up 30 and Secrid 6 from
reseller pages because air-up.com blocks us; 10 repeats removed). For each: 13 local edits (exact, JPEG q35, resize
50 %, resize 25 % + JPEG, centre crop 10 %, offset crop 25 %, mirror, watermark, text banner, colour shift, padding,
mirror + crop + JPEG, WebP). Negatives: every other photo of the same brand (same studio, background and product line:
the hardest case) and a sample of other brands' photos. Split by photo into calibration (817 pairs) and holdout (1,481
pairs); limits chosen on calibration only (zero false positives, then the strictest limits within 1 point of the best
recall).

| Holdout (1,481 pairs) | Precision | Recall | False positives |
|---|---|---|---|
| Before: dHash ≤ 10, whole picture | 98.4 % | 58.7 % | 6 |
| After: production limits | **99.3 %** | **87.1 %** | 4 |

Recall per edit (after / before): exact 50/50 / 50/50 · JPEG q35 49 / 47 · resize 50 % 49 / 47 · resize 25 % 48 / 47
· crop 10 % 47 / 7 · offset crop 25 % 22 / 1 · mirror 48 / 5 · watermark 45 / 44 · text banner 34 / 40 · colour 45 / 44
· padding 35 / 1 · mirror+crop+JPEG 44 / 2 · WebP 49 / 46 (of 49–50 each). Same-brand other photo matched: 4/688
(before 6/688); other brands 0/144.

False positives on holdout: 4 air up product renders that are one 3D render in different colours (pink/green/beige
bottle with box). Hashes work on grey levels, so colour variants of one render look alike. Counted as errors here.

## Real scans (paid, 2026-12-08, `--paid 30`, no AI)

| Brand | Photo searches before → after | Image hits checked | Verified copies | Photo-found in queue |
|---|---|---|---|---|
| MountainsFlame | 0 → 7 | 50 | 6 on 3 sites | 6 (3 sites) |
| Loop Earplugs | 5 → 7 | 33 | 13 | 3 |
| Secrid | 0 → 4 | 29 | 3 | 0 |
| Little Dutch | 0 → 7 | 54 | 23 (after the crop-limit fix; 26 before) | 0 |
| air up | 0 → 0 (official site blocks us) | 0 | 0 | 0 |

Hand check of the verified copies (official photo next to the page image): 42 of 45 viewed. 40 are the same photo; 2
(Loop) are the same official render in another colour. The first run with the looser crop limit had 3 more matches on
Little Dutch pages that were **different photos of the same product** (another angle or arrangement); that led to the
stricter crop limits (8/10), and a re-check of all 166 image hits with the final rules removed exactly those 3 and
changed nothing else. The 12 closest non-matches per brand viewed for MountainsFlame and Secrid were all different
products (e.g. similar round ceramic tables, sofas, other wallets); for Secrid, two reseller pages that do sell the
product showed a different image as their closest one (lazy-loaded galleries), which is a recall limit, not a false
match.

**MountainsFlame**: the 3 sites showing its photos (dezwolschebazaar.nl, oazahome.nl, spiegelmeubels.nl) show the same
Valentina table renders. Other Dutch furniture shops selling the same table probably use the **supplier's** renders:
a verified photo copy is not evidence of infringement. They are in the queue as `suspected_copied_content` for a human
to decide, with "whether the seller uses supplier photos" in the missing-evidence list.

Before/after queue sizes on these brands are not a controlled comparison (different days, different search results).
Controlled: re-assessing the same 9-brand baseline candidates (2026-12-07) with the old and the new rules removes 5
queue items that were only "similar pictures" (3 Pink Gellac Instagram posts, a Rains Pinterest pin and a Facebook
post) and changes no confirmed or known-active finding.

Cost: DataForSEO $0.040–0.047 per brand per scan (estimated; image searches are 7 × $0.0006). Free requests: up to
~640 page/image fetches per scan. Runtime 6–7.5 minutes per brand (search wait dominates).

## Not done, and why

- **Google Cloud Vision Web Detection**: free for the first 1,000 images/month, then $3.50/1,000; needs a Google Cloud
  project with billing. Not activated (needs approval). Worth testing as a second source because it returns exact
  matches separately.
- **SSCD / SIFT+RANSAC**: would need PyTorch/OpenCV in a separate service. The hashes reach 99.3 % precision on the
  holdout; the weak spots are 25 % offset crops (22/50) and large text banners (34/50). Revisit only if real copies are
  missed for those reasons. SSCD code is MIT; the licence of the pretrained weights is not stated in its README.
- **Not distinguished**: "same product photographed differently" vs "similar different product" (both `no_copy`),
  colour variants of one render, supplier photos vs the brand's own photography, authorized resellers (a reseller that
  names the brand gets no photo points).
- Image recall on real pages is limited by what a plain fetch sees (lazy-loaded or JavaScript galleries, blocked
  marketplaces: 9–22 hits per brand were `unverifiable`).
- Brand profile quality matters: the Loop fixture is named "Loop Earplugs" without the alias "Loop", so two Amazon
  listings titled "Loop Experience 2 Ear Plugs" with the official photo count as "does not name the brand" (35).
