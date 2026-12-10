# Application design (customer portal + operations)

Binding rules for `app/(app)/portal`, `app/(app)/ops` and `src/components/app`. The public site follows `DESIGN.md`;
the app shares its family (Inter, ink, green accent) but is denser and calmer. Styles live in `app/(app)/app.css`,
scoped to `.app` so the site is never affected.

## Information architecture

**Customer portal** (`/portal`, NL/EN via the `unfake_lang` cookie, organization switcher via `unfake_org`)

| Page | Purpose |
|---|---|
| Overview | Monitoring status, metrics with definitions (7/30/90 days), what needs attention, charts, breakdowns, recent enforcement, team updates |
| Threats (`/portal/threats`, `/portal/threats/[id]`) | Only reviewed, explicitly published cases. Detail: stepper, approval, summary, observed facts vs assessment vs uncertainty, screenshot (re-encoded, never the live page), photo comparison, evidence downloads (signed), timeline, messages |
| Approvals | Pending approvals, single and bulk (bulk only for explicitly ticked items, each with its evidence version) |
| Takedowns | Requests per case, outcome, removal basis (recipient confirmed / independently verified / inaccessible / already inactive / not attributable) |
| Brand & products | Official domains, authorized sellers, countries, products; customers propose changes (message to ops) |
| Reports | Monthly report from real data, printable to PDF, with coverage and limitations |
| Protection team | Account manager and specialists from real staff profiles; nothing invented |
| Settings | Email preferences per user, invites and roles (admins), authorization (mandate) |

Roles: **admin** (decide + manage team), **approver** (decide), **viewer** (read). Approval of one case is a business
decision, not a legal authorization; the signed mandate (`/portal/machtiging`) stays required.

**Operations** (`/ops`, English, dense)

- Workspace: Overview (command center), Review queue (filters, groups per domain or per marketplace seller/listing,
  keyboard j/k/Enter/Esc/w/d, split view, bulk watch/dismiss with reason), Cases (views open/mine/customer/enforcement/done),
  Takedowns (today: draft, submit, follow up), Customer messages.
- Customers: Customers, Prospects, Scan requests. Intelligence: Scans, Meta ads, Google ads.
- System: API usage & costs (estimates, not invoices), Audit log (customer decisions + finding decisions), Settings
  (staff profile shown to customers).

## Visual rules

- White page, `canvas` sidebar, hairline panels (`Panel`), no shadows or gradients. Metrics in one strip divided by
  hairlines (`MetricStrip`), never a grid of cards.
- Status is a dot + text (`StatusDot`); risk is a 3-bar meter + word (`Level`). Colour is never the only signal.
- Green (`brand`) is an accent for success and focus only; alert red for "needs you"; amber for waiting.
- Charts: single series per chart (`DayColumns`, `Bars`), caption says what is counted, a table view is available.
  Two series in one chart failed colour-vision checks, so removals and new threats are separate charts.
- Suspect URLs are always defanged (`DefangedUrl`); external pages are never embedded or opened from the app origin.
- Empty states say what will appear and when; loading uses `PageSkeleton`.
- Mobile: sidebar becomes a menu; tables hide secondary columns and fold status/risk under the title.

## Metric definitions (customer)

Counted per case, never per URL. "Active" = published and open. "Removed" = status removed with basis recipient
confirmed or independently verified (already inactive / inaccessible / not attributable are reported separately, not as
success). Median removal time is shown only with 3 or more removals. See `src/lib/threats.ts`.
