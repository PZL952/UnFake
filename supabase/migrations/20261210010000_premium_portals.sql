-- Premium customer portal + operations platform (2026-12-10). Additive and backward compatible.
--
-- Entity model (single source of truth, see docs/DATA_MODEL.md):
--   finding (raw candidate, review_status 'new')  → reviewed finding (review_status set by an analyst)
--   → case (one underlying threat; may hold several findings via findings.case_id)
--   → published threat (cases.published_at set: the only thing a customer sees as a threat)
--   → approval decision (case_decisions, append-only) → takedown request (complaints, sent by hand)
--   → removal (cases.status 'removed' + removal_basis; independently verified only with a verification check).
--
-- Customers no longer read operational tables directly. They read portal_* views that expose only published,
-- customer-safe columns (no scores, AI output, internal notes, costs or budgets), filtered by membership.

-- ---------------------------------------------------------------- roles and people
alter table public.org_members drop constraint if exists org_members_role_check;
alter table public.org_members add constraint org_members_role_check check (role in ('admin', 'approver', 'viewer'));
-- Per-user notification preferences (e-mail today; channel-agnostic so Slack/Teams can be added later).
alter table public.org_members add column if not exists notify jsonb not null
  default '{"threats": true, "approvals": true, "takedowns": true}'::jsonb;

-- Staff profile shown to customers as their protection contact (never invented: empty fields stay hidden).
alter table public.staff add column if not exists display_name text check (length(display_name) <= 120);
alter table public.staff add column if not exists title text check (length(title) <= 120);
alter table public.staff add column if not exists contact_email text check (length(contact_email) <= 320);
alter table public.staff add column if not exists phone text check (length(phone) <= 40);

alter table public.organizations add column if not exists account_manager uuid references auth.users (id) on delete set null;

-- ---------------------------------------------------------------- cases
alter table public.cases drop constraint if exists cases_status_check;
alter table public.cases add constraint cases_status_check check (
  status in ('investigating', 'awaiting_approval', 'info_requested', 'rejected', 'approved', 'submitted', 'acknowledged',
             'removed', 'not_removed', 'withdrawn', 'closed')
);
alter table public.cases add column if not exists priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent'));
alter table public.cases add column if not exists assigned_to uuid references auth.users (id) on delete set null;
alter table public.cases add column if not exists follow_up_at date;
-- Customer-facing layer: only these fields (plus status and dates) reach the customer, and only once published.
alter table public.cases add column if not exists published_at timestamptz;
alter table public.cases add column if not exists customer_title text check (length(customer_title) <= 200);
alter table public.cases add column if not exists customer_category text check (customer_category in (
  'fraudulent_webshop', 'brand_impersonation', 'suspected_counterfeit', 'unauthorized_content', 'social_impersonation',
  'suspicious_advertisement', 'design_infringement', 'unauthorized_reseller'));
alter table public.cases add column if not exists risk_level text check (risk_level in ('low', 'medium', 'high'));
alter table public.cases add column if not exists customer_summary text check (length(customer_summary) <= 4000);
alter table public.cases add column if not exists recommended_action text check (length(recommended_action) <= 1000);
alter table public.cases add column if not exists proposed_action text check (length(proposed_action) <= 1000);
-- How a removal is known. 'removed' requires recipient_confirmed or independently_verified; the others close a
-- case without claiming success.
alter table public.cases add column if not exists removal_basis text check (removal_basis in (
  'recipient_confirmed', 'independently_verified', 'inaccessible', 'already_inactive', 'not_attributable'));
alter table public.cases add column if not exists removal_verified_at timestamptz;
create index if not exists cases_published on public.cases (org_id, published_at) where published_at is not null;
create index if not exists cases_assigned on public.cases (assigned_to) where assigned_to is not null;

-- Existing cases were all visible in the old portal; keep the ones a customer was already asked about visible.
update public.cases set published_at = coalesce(published_at, created_at) where status <> 'investigating' and published_at is null;

-- ---------------------------------------------------------------- findings
-- A finding belongs to at most one case (prevents duplicate cases for the same URL).
alter table public.findings add column if not exists case_id uuid references public.cases (id) on delete set null;
-- Analyst reclassification, kept apart from the deterministic category.
alter table public.findings add column if not exists human_category text;
alter table public.findings add column if not exists merged_into uuid references public.findings (id) on delete set null;
create index if not exists findings_case on public.findings (case_id) where case_id is not null;
create index if not exists findings_queue on public.findings (review_status, score desc, last_seen desc);
update public.findings f set case_id = c.id from public.cases c where c.finding_id = f.id and f.case_id is null;

-- Append-only log of analyst decisions on findings ("previous analyst decisions").
create table if not exists public.finding_decisions (
  id bigint generated always as identity primary key,
  finding_id uuid not null references public.findings (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  decision text not null,
  from_status text,
  to_status text,
  from_category text,
  to_category text,
  reason text,
  actor uuid,
  created_at timestamptz not null default now()
);
create index if not exists finding_decisions_finding on public.finding_decisions (finding_id, created_at desc);

-- ---------------------------------------------------------------- evidence visibility
-- Evidence is internal unless an operator marks it customer-visible. Existing case evidence was visible: keep it.
alter table public.evidence add column if not exists customer_visible boolean not null default false;
update public.evidence set customer_visible = true where case_id is not null and kind <> 'html';

-- ---------------------------------------------------------------- takedown requests (complaints)
alter table public.complaints add column if not exists complaint_type text check (complaint_type in (
  'trademark', 'copyright', 'design', 'fraud', 'impersonation', 'other'));
alter table public.complaints add column if not exists submission_method text check (submission_method in (
  'email', 'web_form', 'platform_portal', 'letter', 'other'));
alter table public.complaints add column if not exists follow_up_at date;
alter table public.complaints add column if not exists outcome text not null default 'pending' check (outcome in (
  'pending', 'acknowledged', 'more_info', 'removed', 'rejected', 'no_response'));
alter table public.complaints add column if not exists last_response_at timestamptz;
create index if not exists complaints_queue on public.complaints (status, follow_up_at);

-- ---------------------------------------------------------------- customer decisions (append-only audit)
create table if not exists public.case_decisions (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete restrict,
  case_id uuid not null references public.cases (id) on delete restrict,
  user_id uuid not null, -- no FK: the record outlives the user account
  user_email text,
  user_role text not null, -- org role at the time ('admin', 'approver') or 'staff' when recorded by Unfake
  decision text not null check (decision in ('approved', 'rejected', 'info_requested', 'legitimate_seller')),
  action text not null, -- the proposed action exactly as shown
  target_url text not null,
  channel text,
  evidence_version text not null, -- sha256 over the customer-visible evidence and draft texts at decision time
  comment text check (length(comment) <= 2000),
  recorded_by_staff boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists case_decisions_case on public.case_decisions (case_id, created_at desc);

create or replace function public.forbid_change()
returns trigger
language plpgsql
as $$
begin
  raise exception '% is append-only', tg_table_name;
end;
$$;
drop trigger if exists case_decisions_append_only on public.case_decisions;
create trigger case_decisions_append_only before update or delete on public.case_decisions
  for each row execute function public.forbid_change();
drop trigger if exists finding_decisions_append_only on public.finding_decisions;
create trigger finding_decisions_append_only before update on public.finding_decisions
  for each row execute function public.forbid_change();

-- ---------------------------------------------------------------- messages between customer and the Unfake team
create table if not exists public.case_messages (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete cascade,
  case_id uuid references public.cases (id) on delete cascade, -- null = general conversation
  author uuid,
  author_kind text not null check (author_kind in ('customer', 'unfake')),
  kind text not null default 'message' check (kind in ('message', 'info_request', 'investigation_request', 'asset_change', 'update')),
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index if not exists case_messages_org on public.case_messages (org_id, created_at desc);
create index if not exists case_messages_case on public.case_messages (case_id, created_at);

-- ---------------------------------------------------------------- helpers
create or replace function public.member_role(p_org uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.org_members where org_id = p_org and user_id = auth.uid();
$$;

create or replace function public.case_published(p_case uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.cases where id = p_case and published_at is not null);
$$;

-- Same, and the case belongs to that organization (customers cannot read cases directly, so policies use this).
create or replace function public.case_published_in(p_case uuid, p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.cases where id = p_case and org_id = p_org and published_at is not null);
$$;

-- Fingerprint of what the customer is asked to approve: target, proposed action, customer-visible evidence
-- hashes and complaint drafts. A decision is refused when it no longer matches what the customer saw.
create or replace function public.case_evidence_version(p_case uuid)
returns text
language sql
stable
security definer
set search_path = public, extensions
as $$
  select encode(extensions.digest(
    coalesce((select c.target_url || '|' || coalesce(c.proposed_action, '') || '|' || coalesce(c.channel, '') from public.cases c where c.id = p_case), '')
    || '|' || coalesce((select string_agg(e.sha256, ',' order by e.sha256) from public.evidence e where e.case_id = p_case and e.customer_visible), '')
    || '|' || coalesce((select string_agg(md5(cp.subject || cp.body || cp.recipient), ',' order by cp.created_at, cp.id) from public.complaints cp where cp.case_id = p_case), ''),
    'sha256'), 'hex')
   where public.is_staff() or exists (select 1 from public.cases c where c.id = p_case and public.is_member(c.org_id));
$$;

-- The only way a customer decision is recorded. Checks role, organization, publication, status and evidence version.
create or replace function public.decide_case(p_case uuid, p_decision text, p_comment text default null, p_evidence_version text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.cases;
  r text;
  staff_user boolean := public.is_staff();
  version text;
  new_status text;
  email text;
begin
  if p_decision not in ('approved', 'rejected', 'info_requested', 'legitimate_seller') then raise exception 'invalid decision'; end if;
  select * into c from public.cases where id = p_case for update;
  if not found then raise exception 'case not found'; end if;
  r := public.member_role(c.org_id);
  if r is null and not staff_user then raise exception 'not allowed'; end if;
  if r is not null and r not in ('admin', 'approver') then raise exception 'not allowed: role % cannot decide', r; end if;
  if c.published_at is null then raise exception 'case is not published'; end if;
  if c.status not in ('awaiting_approval', 'info_requested') then raise exception 'case is not awaiting approval'; end if;
  if c.status = 'info_requested' and p_decision = 'info_requested' then raise exception 'more information already requested'; end if;
  if r is null and length(coalesce(p_comment, '')) < 10 then raise exception 'describe how the customer decided'; end if;
  if p_decision <> 'info_requested' and c.status = 'info_requested' and r is not null then
    -- The customer asked for more information; Unfake must answer (back to awaiting_approval) first.
    raise exception 'case is not awaiting approval';
  end if;
  version := public.case_evidence_version(p_case);
  if p_evidence_version is not null and p_evidence_version <> version then raise exception 'evidence changed since you opened it: reload'; end if;
  new_status := case p_decision when 'approved' then 'approved' when 'info_requested' then 'info_requested' else 'rejected' end;
  select u.email into email from auth.users u where u.id = auth.uid();
  insert into public.case_decisions (org_id, case_id, user_id, user_email, user_role, decision, action, target_url, channel, evidence_version, comment, recorded_by_staff)
  values (c.org_id, c.id, auth.uid(), email, coalesce(r, 'staff'), p_decision,
          coalesce(nullif(c.proposed_action, ''), 'Submit a takedown request to ' || coalesce(c.channel, 'the responsible party')),
          c.target_url, c.channel, version, nullif(trim(coalesce(p_comment, '')), ''), r is null);
  update public.cases
     set status = new_status,
         approved_by = case when p_decision = 'approved' then auth.uid() else approved_by end,
         approved_at = case when p_decision = 'approved' then now() else approved_at end,
         updated_at = now()
   where id = p_case;
  insert into public.case_events (case_id, org_id, kind, from_status, to_status, note, actor, data)
  values (p_case, c.org_id, 'status_change', c.status, new_status,
          case when r is null then 'Recorded by operator: ' || p_comment else p_comment end, auth.uid(),
          jsonb_build_object('decision', p_decision, 'evidence_version', version));
  if p_comment is not null and length(trim(p_comment)) > 0 and r is not null then
    insert into public.case_messages (org_id, case_id, author, author_kind, kind, body)
    values (c.org_id, c.id, auth.uid(), 'customer', case when p_decision = 'info_requested' then 'info_request' else 'message' end, trim(p_comment));
  end if;
end;
$$;

-- Old entry point, kept for compatibility: an approval without a version check (operator-recorded or old forms).
create or replace function public.approve_case(p_case uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.decide_case(p_case, 'approved', p_note, null);
end;
$$;

-- A customer user changes only their own notification preferences.
create or replace function public.set_my_notify(p_org uuid, p_notify jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(p_notify) <> 'object' then raise exception 'invalid preferences'; end if;
  update public.org_members
     set notify = jsonb_build_object(
       'threats', coalesce((p_notify ->> 'threats')::boolean, true),
       'approvals', coalesce((p_notify ->> 'approvals')::boolean, true),
       'takedowns', coalesce((p_notify ->> 'takedowns')::boolean, true))
   where org_id = p_org and user_id = auth.uid();
  if not found then raise exception 'not a member'; end if;
end;
$$;

-- Customer admins manage roles in their own organization. The last admin cannot be demoted or removed.
create or replace function public.set_member_role(p_org uuid, p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.member_role(p_org) is distinct from 'admin' and not public.is_staff() then raise exception 'not allowed'; end if;
  if p_role not in ('admin', 'approver', 'viewer', 'remove') then raise exception 'invalid role'; end if;
  if p_role <> 'admin' and exists (select 1 from public.org_members where org_id = p_org and user_id = p_user and role = 'admin')
     and (select count(*) from public.org_members where org_id = p_org and role = 'admin') <= 1 then
    raise exception 'an organization needs at least one admin';
  end if;
  if p_role = 'remove' then
    delete from public.org_members where org_id = p_org and user_id = p_user;
  else
    update public.org_members set role = p_role where org_id = p_org and user_id = p_user;
  end if;
  if not found then raise exception 'member not found'; end if;
end;
$$;

-- ---------------------------------------------------------------- RLS: customers off the operational tables
drop policy if exists member_read on public.organizations;
drop policy if exists member_read on public.brands;
drop policy if exists member_read on public.scans;
drop policy if exists member_read on public.findings;
drop policy if exists member_read on public.cases;
drop policy if exists member_read on public.case_events;
drop policy if exists member_read on public.evidence;
drop policy if exists member_read on public.complaints;
-- Kept: member_read on authorizations (their own signed documents) and org_members (their own rows).

alter table public.finding_decisions enable row level security;
alter table public.case_decisions enable row level security;
alter table public.case_messages enable row level security;
revoke all on public.finding_decisions, public.case_decisions, public.case_messages from anon;

-- Staff edit only their own public profile (name, title, contact); role stays service-role only.
create policy staff_update_self on public.staff for update to authenticated
  using (user_id = auth.uid() and public.is_staff()) with check (user_id = auth.uid());
revoke update on public.staff from authenticated;
grant update (display_name, title, contact_email, phone) on public.staff to authenticated;

create policy staff_all on public.finding_decisions for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy staff_read on public.case_decisions for select to authenticated using (public.is_staff());
-- Inserts into case_decisions only through decide_case() (security definer); no direct insert policy.
create policy member_read on public.case_decisions for select to authenticated using (public.is_member(org_id) and public.case_published(case_id));

create policy staff_all on public.case_messages for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy member_read on public.case_messages for select to authenticated
  using (public.is_member(org_id) and (case_id is null or public.case_published(case_id)));
create policy member_write on public.case_messages for insert to authenticated
  with check (
    public.is_member(org_id) and author = auth.uid() and author_kind = 'customer' and kind <> 'update' and handled_at is null
    and (case_id is null or public.case_published_in(case_id, org_id))
  );

-- ---------------------------------------------------------------- customer projections (read-only views)
-- Views run with the owner's rights and filter on membership themselves; they expose only customer-safe columns.
create or replace view public.portal_organizations with (security_barrier) as
select o.id, o.name, o.website, o.plan, o.stage,
       s.display_name as contact_name, s.title as contact_title, s.contact_email, s.phone as contact_phone
  from public.organizations o
  left join public.staff s on s.user_id = o.account_manager
 where public.is_member(o.id);

create or replace view public.portal_members with (security_barrier) as
select m.org_id, m.user_id, m.role, m.notify, m.created_at, u.email
  from public.org_members m
  join auth.users u on u.id = m.user_id
 where public.is_member(m.org_id);

create or replace view public.portal_brands with (security_barrier) as
select b.id, b.org_id, b.name, b.aliases, b.official_domains, b.authorized_domains, b.countries, b.products,
       b.monitoring_enabled, b.monitoring_interval_hours,
       (select max(sc.finished_at) from public.scans sc where sc.brand_id = b.id and sc.status = 'done') as last_scan_at,
       (select count(*) from public.scans sc where sc.brand_id = b.id and sc.status = 'done' and sc.finished_at > now() - interval '30 days')::int as scans_30d
  from public.brands b
 where public.is_member(b.org_id);

-- Completed scans only (when and for which brand): no costs, metrics, errors or options.
create or replace view public.portal_scans with (security_barrier) as
select sc.id, sc.org_id, sc.brand_id, sc.finished_at
  from public.scans sc
 where sc.status = 'done' and public.is_member(sc.org_id);

create or replace view public.portal_cases with (security_barrier) as
select c.id, c.org_id, c.brand_id, b.name as brand_name,
       coalesce(nullif(c.customer_title, ''), c.title) as title,
       c.target_url, c.customer_category as category, c.risk_level, c.customer_summary as summary,
       c.recommended_action, c.proposed_action, c.status, c.channel, c.removal_basis, c.removal_verified_at,
       c.published_at, c.created_at, c.updated_at, c.approved_at,
       s.display_name as specialist,
       (select min(f.first_seen) from public.findings f where f.case_id = c.id) as first_seen,
       (select count(*) from public.evidence e where e.case_id = c.id and e.customer_visible)::int as evidence_count,
       (select max(cp.submitted_at) from public.complaints cp where cp.case_id = c.id and cp.status = 'submitted') as submitted_at,
       (select max(ev.created_at) from public.case_events ev where ev.case_id = c.id and ev.kind = 'status_change' and ev.to_status = 'removed') as removed_at
  from public.cases c
  join public.brands b on b.id = c.brand_id
  left join public.staff s on s.user_id = c.assigned_to
 where c.published_at is not null and public.is_member(c.org_id);

create or replace view public.portal_findings with (security_barrier) as
select f.id, f.org_id, f.brand_id, f.case_id, f.url, f.registrable_domain,
       coalesce(f.human_category, f.category) as category, f.review_status, f.first_seen, f.last_seen,
       f.facts ->> 'title' as title, f.facts ->> 'seller' as seller,
       (f.facts ->> 'price') as price, f.facts ->> 'currency' as currency, f.facts ->> 'availability' as availability,
       f.facts -> 'ad' as ad,
       jsonb_strip_nulls(jsonb_build_object(
         'officialImage', f.facts -> 'photoCheck' -> 'officialImage', 'bestImage', f.facts -> 'photoCheck' -> 'bestImage',
         'verdict', f.facts -> 'photoCheck' -> 'verdict', 'matched', f.facts -> 'photoCheck' -> 'matched')) as photo,
       jsonb_strip_nulls(jsonb_build_object(
         'registeredAt', f.facts -> 'domain' -> 'registeredAt', 'registrar', f.facts -> 'domain' -> 'registrar',
         'ipCountry', f.facts -> 'domain' -> 'ipCountry')) as domain
  from public.findings f
 where public.is_member(f.org_id)
   and (f.visible_to_customer or (f.case_id is not null and public.case_published(f.case_id)))
   and f.merged_into is null;

create or replace view public.portal_case_events with (security_barrier) as
select e.id, e.case_id, e.org_id, e.kind, e.to_status, e.created_at,
       case when e.kind in ('response_received', 'verification', 'submission_recorded') then e.data ->> 'customer_note' end as customer_note
  from public.case_events e
 where e.kind in ('status_change', 'evidence_added', 'submission_recorded', 'response_received', 'verification')
   and public.is_member(e.org_id) and public.case_published(e.case_id);

create or replace view public.portal_evidence with (security_barrier) as
select e.id, e.case_id, e.finding_id, e.org_id, e.kind, e.file_name, e.content_type, e.bytes, e.sha256,
       e.captured_at, e.created_at, e.description, e.storage_path
  from public.evidence e
 where e.customer_visible and public.is_member(e.org_id)
   and e.case_id is not null and public.case_published(e.case_id);

create or replace view public.portal_complaints with (security_barrier) as
select cp.id, cp.case_id, cp.org_id, cp.channel, cp.recipient, cp.subject, cp.body, cp.status, cp.submitted_at,
       cp.external_reference, cp.outcome, cp.last_response_at, cp.created_at
  from public.complaints cp
  join public.cases c on c.id = cp.case_id
 where public.is_member(cp.org_id) and c.published_at is not null and c.status <> 'investigating';

revoke all on public.portal_organizations, public.portal_members, public.portal_brands, public.portal_scans, public.portal_cases,
  public.portal_findings, public.portal_case_events, public.portal_evidence, public.portal_complaints from anon, public;
grant select on public.portal_organizations, public.portal_members, public.portal_brands, public.portal_scans, public.portal_cases,
  public.portal_findings, public.portal_case_events, public.portal_evidence, public.portal_complaints to authenticated;

-- ---------------------------------------------------------------- storage: customers sign only customer-visible evidence
drop policy if exists evidence_member_read on storage.objects;
create policy evidence_member_read on storage.objects for select to authenticated using (
  bucket_id = 'evidence' and exists (select 1 from public.portal_evidence pe where pe.storage_path = storage.objects.name)
);

-- ---------------------------------------------------------------- function grants
revoke execute on function public.decide_case(uuid, text, text, text), public.set_my_notify(uuid, jsonb),
  public.set_member_role(uuid, uuid, text), public.member_role(uuid), public.case_published(uuid), public.case_published_in(uuid, uuid),
  public.case_evidence_version(uuid), public.forbid_change() from anon, public;
grant execute on function public.decide_case(uuid, text, text, text), public.set_my_notify(uuid, jsonb),
  public.set_member_role(uuid, uuid, text), public.member_role(uuid), public.case_published(uuid), public.case_published_in(uuid, uuid),
  public.case_evidence_version(uuid) to authenticated;
