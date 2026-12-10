# Data model: findings, cases, approvals

Migration `supabase/migrations/20261210010000_premium_portals.sql`.

```
finding (raw candidate, review_status new)
  → analyst decision (finding_decisions, append-only log with reason)
  → case (findings.case_id; several findings per case; dedupe via merged_into)
  → published threat (cases.published_at + customer_title/category/risk/summary)
  → approval request (status awaiting_approval; needs publication)
  → customer decision (decide_case → case_decisions, append-only, with evidence_version)
  → takedown request (complaints, submitted by hand; outcome, follow_up_at, responses)
  → removed (removal_basis required; success only when recipient_confirmed or independently_verified)
```

Findings ≠ cases ≠ infringement. AI output stays advisory; nothing is submitted automatically.

## Customer access

Customers no longer read operational tables (`organizations`, `brands`, `findings`, `cases`, `case_events`,
`evidence`, `complaints`, `scans`). They read only `portal_*` views, which run with the owner's rights, filter on
`is_member()` and expose customer-safe columns:

| View | Shows |
|---|---|
| `portal_organizations` | name, plan, account manager contact (from staff profile) |
| `portal_members` | members of the own organization with email and notification preferences |
| `portal_brands` | brand settings, last scan, scans in 30 days |
| `portal_scans` | finished scans (date, brand) only: no costs, errors or options |
| `portal_cases` | published cases only: customer title, category, risk, summary, status, removal basis, dates, specialist |
| `portal_findings` | shared findings or findings of published cases, safe facts subset (no score, assessment, notes) |
| `portal_case_events` | progress events of published cases; `customer_note` only, never internal notes |
| `portal_evidence` | customer-visible evidence of published cases (HTML captures are never customer-visible) |
| `portal_complaints` | requests of published cases once approved |

Storage: a customer can sign a file only when it appears in `portal_evidence`.

Writes by customers: `decide_case()` (admin/approver; checks organization, publication, status and evidence version),
`set_my_notify()`, `set_member_role()` (admins; last admin protected), `case_messages` inserts (as themselves, own
published cases). `case_decisions` cannot be updated or deleted by anyone (trigger), service role included.

Staff edit only their own profile columns on `staff` (column grant); the role column stays service-role only.

Tests: `tests/integration/isolation.test.ts` (tenant isolation, roles, append-only, storage) and
`tests/integration/workflow.test.ts` (the full workflow with fixture data).
