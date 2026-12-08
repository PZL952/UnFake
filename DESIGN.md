# Unfake public website: design rules

Binding for every change to the public site (`app/(site)`, `app/(en)`, `src/site/**`, `app/globals.css` site
section, OG images, `app/global-not-found.tsx`). The app (`/ops`, `/portal`, login) keeps its own utilitarian UI and
is out of scope.

Sources (2026-12-08): Dembrandt extractions in `design-references/` (BUSTEM.md, REDPOINTS.md, UNFAKE.md) plus
browser inspection of bustem.com and redpoints.com at 1440 and 390 px.

- **Bustem** is the visual reference: white page, one sans-serif family with tight negative tracking, medium
  (not bold) headings, muted grey body copy, product imagery inside soft grey panels, dark buttons, generous
  vertical rhythm, varied section compositions.
- **Red Points** is the commercial and structural reference: solutions menu, coverage section, "why us",
  packages, FAQ, closing call to action.
- **Unfake** keeps its own identity: the `unfake.` wordmark with the green dot, green as the brand accent, Dutch
  first, and its own illustrated product visuals (section 8).

Never copy proprietary assets, illustrations, logos, layouts pixel-for-pixel or marketing text from the references.

## 1. Measurements taken from the references

| Property | Bustem (measured) | Red Points (measured) | Unfake rule |
|---|---|---|---|
| Page background | `#FFFFFF` | `#F5F5F5` | `#FFFFFF` |
| Ink | `#0B0C0E` / `#1D1E21` | `#1A1926` | `--ink #0E0F0F` |
| Body text | `rgba(11,12,14,.62)` 17px/1.55 | `#5C5B66` 16px/1.5 | `--muted #5D605F` (≈ ink at 64%), 17px/1.55 |
| Hairline | `#E4E4E7` 1px | `#A7A7A7` | `--line #E6E7E6` |
| Panel fills | `#F4F5F6`, `#ECEEF1`, `#F3F6FB`, radius 14–28px | radius 4–16px | `--panel #F4F5F4`, `--panel-2 #EEF0EE`, `--tint #EEF6F1` (green tint, used once per page at most) |
| Font | Inter (variable: 440/460/520/600) | PP Neue Montreal (proprietary) | Inter variable (OFL, `next/font`) |
| H1 | 63–64px / 1.08, 600, −0.036em, centred | 64px / 1.03, 500 | 64px / 1.06, 600, −0.036em (mobile min(40px, 11.5vw)) |
| H2 | 49px / 1.1, 460, −0.0275em | 36px / 1.17, 500 | 48px / 1.1, 480, −0.028em (mobile min(32px, 9.5vw)) |
| H3 | 23px / 1.15, 520, −0.024em; 30px/460 in comparisons | 24px / 1.33, 400 | 22px / 1.2, 540, −0.02em |
| Lead | 17–18px / 1.5, 400–440, muted | 20px / 1.4 | 18px / 1.55, 440, muted |
| Small label | 13.5–15px, 500–600 | 14px, 500 | 14px, 520, ink; never uppercase |
| Container | 1200px (content x=120 at 1440) | 1280px (x=80) | 1200px max, 20px side padding mobile, 32px tablet |
| Primary button | `#0B0C0E`, white, 15px radius, 52px high, 15.5px/600 | gradient pill (not used) | ink fill, white, 12px radius, 48px (hero 52px), 15px/580 |
| Nav button | ink pill, 40px, 14.5px/600 | pill | ink pill, 40px, 14px/580 |
| Secondary button | white pill, 1px ring | outline pill | white, 1px `--line` ring, 12px radius |
| Hero input | white bar r16 holding input + button, ring + soft shadow | — | white bar r16, 1px ring `rgba(14,15,15,.10)`, shadow `0 18px 40px -28px rgba(14,15,15,.35)` |
| Shadows | 1px rings + one soft drop | heavy drops | only: ring `0 0 0 1px rgba(14,15,15,.08)`; visual surfaces may add `0 24px 48px -32px rgba(14,15,15,.35)` |
| Section spacing | ~140–180px | ~120px | 128px desktop, 96px tablet, 72px mobile |

## 2. Colour

- White page. Panels in `--panel` hold imagery or grouped content; never nest a panel in a panel.
- Green is Unfake's accent, never decoration: the wordmark dot, the slogan "Protect what's real." under the hero
  title, a focus ring, a status mark inside product imagery, and at most one green-tinted panel per page.
  `--brand #0F7A4D` on light, `--mint #7EE2AA` only on the dark footer strip if any.
- One signal colour, only inside product visuals: `--alert #C8553D` (soft fill `--alert-soft #FBEEE9`) marks what
  is suspicious (markers, a flagged row, a fake URL). A neutral amber dot `#C9A227` marks "in progress". Never in
  headings, buttons or body copy.
- Primary actions are ink, not green (follows Bustem; keeps green rare enough to mean something).
- No gradients, no glow, no glassmorphism, no coloured words inside headings. Two functional exceptions: the scan
  beam in visuals and the edge fade of the logo rows.

## 3. Typography

- One family: Inter (variable). Weights 440 (lead), 480 (H2), 540 (H3), 600 (H1, buttons 580). Tabular figures
  for numbers (`font-variant-numeric: tabular-nums`).
- Headings are sentence case with a full stop where it reads as a statement (as in the source copy). No
  uppercase eyebrows, no kickers above every heading. A small grey label is allowed only where it carries
  information (step number, source, caption).
- Max line length: lead 36rem, body 40rem. `text-wrap: balance` on headings; no automatic hyphenation (it split "ver-dient" in the hero); small phones scale headings with vw instead.

## 4. Layout and section compositions

Grid: 12 columns, 32px gutter, 1200px container. Every page alternates compositions; two consecutive sections
must not share the same composition.

| Composition | Use | Rules |
|---|---|---|
| **Centred hero** | Home, final CTA | H1 centred (max 15ch), slogan, lead centred (max 36rem), input bar, three short assurance points, then a full-width product panel. |
| **Split** | Evidence, about, FAQ | Text column 5/12, visual 6/12 offset 1; reverse on the next split. Visual = an illustrated product visual (section 8) in a panel (r24, 32–40px padding desktop, 16px mobile). |
| **Story** | Home "what we find" | Kicker in green (the threat name), 28–32px title, lead, text link; visual 8/12 beside it, alternating sides. The first story may run full width with its own signal list. Max four stories per page. |
| **Lifecycle** | Home "how it works" | Seven steps as a hairline list (number, title, who; active step expands) left 5/12, sticky visual panel right 7/12 showing that step. |
| **Logo rows** | Home sources | Two slow rows of monochrome marks ("where we look", "where we report"), edge-faded, paused on hover, wrapped and static for reduced motion. Disclaimer line below. |
| **Head row** | Impact, coverage | H2 left (6/12), short intro right, top-aligned (5/12). Content full-width below. |
| **Index list** | All solutions, related | Hairline rows or a 3-column hairline grid: title, one-line threat, arrow. Whole row is the link. Not cards. |
| **Bento of figures** | Impact | One large panel + two stacked panels; each holds one sourced number (64–80px, 600), a sentence, the source link. Only real, sourced numbers. |
| **Columns in one panel** | Packages | One panel, three columns divided by 1px lines. No prices. Middle column CTA is the ink button, others secondary. No "popular" badge. |
| **FAQ split** | FAQ | Heading + lead + link left (4/12), accordion right (7/12) with hairlines and a circular +/− control. |
| **Footer** | All pages | `--panel` background, wordmark + tagline left, link columns, legal row, then the oversized `unfake.` wordmark cropped at the bottom in `#E3E6E3` (our own asset, decorative, `aria-hidden`). |

## 5. Components

- **Header**: white, 64px, bottom hairline, sticky. Wordmark left, menu (Oplossingen ▾, Dekking, Werkwijze,
  Pakketten, Over Unfake), right: Inloggen, NL / EN text switch, ink pill CTA. Solutions menu = white panel r16
  with ring, two columns of label + one-line description (Red Points pattern), no icons.
- **Buttons**: see table. Arrow icon only on the primary hero/CTA button. Focus ring 2px `--brand`, offset 2px.
- **Inputs**: 48px, r12, 1px `--line`, white; focus border ink + 3px ring `rgba(15,122,77,.18)`.
- **Panels**: r24 (desktop), r20 (mobile); fill `--panel`; no border; ring allowed on white panels only.
- **Product visuals**: built as components in `src/site/components/visuals/`, never as screenshots (the owner
  found portal screenshots amateurish, 2026-12-08). See section 8.
- **Icons**: none decorative. Allowed: chevron, arrow, plus/minus, check in assurance points and visuals.
- **Brand marks**: monochrome marks from Simple Icons (CC0) in `visuals/marks.ts`, set as text where no mark exists
  (Amazon, bol, Temu, Marktplaats). Ink at 70%, never in colour, never presented as partners or customers.

## 6. Content rules

- Copy lives in `src/site/content/*` (nl + en, same shape). Dutch is written natively, not translated; informal
  "je". English mirrors meaning, not word order.
- No invented numbers, customer logos, testimonials, team size or "24/7". Figures need a public source link.
- Sales-led and confident. Sources are described big and vague ("duizenden bronnen", "elke week meer"), never as
  method lists or per-platform coverage tables (owner's decision 2026-12-08).
- Every visual section answers one commercial question (what do you monitor, how do you spot it, how do you
  investigate, how does enforcement work, why a managed service).
- Packages are shown without prices (owner's decision 2026-12-08); prices stay in `src/lib/site.ts`.
- Hero copy is fixed: "Jouw merk verdient bescherming." / "Your brand is worth protecting." + "Protect what's real."

## 7. Responsive and QA

- Check 1440, 1280, 768 and 390 px (plus 320 px with 130% text for overflow) before every merge.
- No horizontal overflow; grid and flex children have `min-width: 0`.
- Contrast: body text ≥ 4.5:1 on white and on `--panel`.
- Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.

## 8. Visual storytelling, illustration and motion

The site shows what the service does instead of describing it. Components live in `src/site/components/visuals/`:
`HeroMonitor` (channels → engine → findings moving through statuses), `SourceWall` (logo rows), `Lifecycle`
(Monitor → Detect → Investigate → Approve → Enforce → Verify → Keep watching), `Compare` (official vs suspicious:
`shop`, `social`, `ad`), `CounterfeitScan`, `DomainNetwork`, `EvidenceFile`, `PartnerFlow`.

**Illustration style**
- Interface fragments, not dashboards: one idea per visual, at most ~8 elements. White surfaces (r14, 1px ring,
  soft drop) on a grey panel; text 11–14px Inter; status = coloured dot + text (no pills, no badges).
- Placeholder brand only: "Jouwmerk"/"Yourbrand", `jouwmerk-*.shop` domains, the illustrated tote bag
  (`ProductArt`). Every visual carries a small "Voorbeeld"/"Example" label or caption. No real cases, no real
  customers, no invented metrics or percentages.
- No robots, shields, orbs, globes, 3D or stock imagery. No charts without meaning.

**Motion**
- Motion explains a state change: data flowing in, a scan passing, a marker appearing, a status advancing.
  Never decorative loops on text.
- Only `transform` and `opacity`; 0.3–0.5s entrances (`uf-in`), loops ≥ 2.4s, easing `cubic-bezier(.2,.7,.2,1)`.
- Runs only while on screen (`useInView` sets `.uf-on`), and all keyframes sit inside
  `@media (prefers-reduced-motion: no-preference)`: with reduced motion every visual shows its complete, static
  end state and timers do not advance.
- At most one moving thing per area of attention; nothing flashes or moves faster than once per second.

**Interaction**
- Auto-advancing visuals (Lifecycle, Compare) stop as soon as the visitor hovers, focuses or clicks a step; the
  list items are real buttons with focus rings, so everything is reachable by keyboard.
- Visuals have an accessible name (`role="img"` + label) or real text; decorative parts are `aria-hidden`.
- On phones, visuals collapse to a single column or a list (e.g. `DomainNetwork` becomes a tree); never shrink a
  desktop composition below 11px text.
