-- Unfake Phase 3: internal ops MVP schema.
-- Principles: observed facts / deterministic assessment / AI assessment / human conclusion live in separate
-- columns; every customer-scoped row carries org_id and is protected by RLS; staff (Unfake operators) see all.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- people
create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'operator' check (role in ('operator', 'admin')),
  created_at timestamptz not null default now()
);

-- Prospects and customers are the same entity at different stages ("convert to customer" = stage change).
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  stage text not null default 'prospect' check (stage in ('prospect', 'customer', 'churned', 'disqualified')),
  website text,
  contact_name text,
  contact_email text,
  country text,
  source text, -- e.g. 'csv-import 2026-12-01', 'free-scan form', 'manual'
  plan text check (plan in ('protect', 'growth', 'custom')),
  monthly_fee_eur numeric(10, 2),
  notes text,
  converted_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index organizations_website_uniq on public.organizations (lower(website)) where website is not null;

create table public.org_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'approver')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

-- ---------------------------------------------------------------- brands & authorization
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  domain_tokens text[] not null default '{}',
  aliases text[] not null default '{}',
  official_domains text[] not null default '{}',
  authorized_domains text[] not null default '{}',
  keywords text[] not null default '{}',
  category_terms text[] not null default '{}',
  countries text[] not null default '{NL,BE}',
  products jsonb not null default '[]', -- [{name, gtin?}]
  -- Monitoring configuration (acceptance 10). Limits are enforced by Budget in the job runner.
  monitoring_enabled boolean not null default false,
  monitoring_interval_hours int not null default 24 check (monitoring_interval_hours >= 6),
  max_paid_requests_per_run int not null default 30 check (max_paid_requests_per_run between 0 and 200),
  max_ai_calls_per_run int not null default 20 check (max_ai_calls_per_run between 0 and 100),
  max_usd_per_run numeric(8, 2) not null default 1.10 check (max_usd_per_run between 0 and 20),
  next_scan_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.brands (org_id);

-- Written authorization to act for a brand (acceptance 11). No enforcement without a valid one.
create table public.authorizations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  signatory_name text not null,
  signatory_role text,
  scope text not null, -- free text: channels/IP rights covered
  ip_rights text, -- trademark numbers, copyright claims
  valid_from date not null,
  valid_until date,
  document_path text, -- storage path in the private 'evidence' bucket
  revoked_at timestamptz,
  recorded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.authorizations (brand_id);

-- ---------------------------------------------------------------- scans & findings
create table public.scans (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  kind text not null default 'manual' check (kind in ('manual', 'prospect', 'monitoring')),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  options jsonb not null default '{}', -- {search: bool, typos: bool, nrdDays: int}
  metrics jsonb, -- observed run metrics (counts, duration)
  usage jsonb, -- Budget.report(): requests + estimated USD per provider
  error text,
  requested_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index on public.scans (brand_id, created_at desc);

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  candidate_key text not null, -- sha256(normalized url), stable dedupe key
  url text not null,
  normalized_url text not null,
  registrable_domain text not null,
  sources text[] not null default '{}',
  first_seen timestamptz not null,
  last_seen timestamptz not null,
  last_scan_id uuid references public.scans (id) on delete set null,
  retrieval text not null default 'discovered',
  facts jsonb not null default '{}', -- observed facts only (domain, page, provenance, listing fields)
  inspected_at timestamptz,
  -- deterministic assessment (rules in src/discovery/score.ts)
  category text,
  score int not null default 0,
  assessment jsonb,
  -- AI assessment: advisory only
  ai jsonb,
  -- human conclusion
  review_status text not null default 'new' check (review_status in ('new', 'confirmed_threat', 'watch', 'dismissed')),
  review_note text,
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  visible_to_customer boolean not null default false,
  unique (brand_id, candidate_key)
);
create index on public.findings (brand_id, review_status, score desc);
create index on public.findings (org_id);

-- ---------------------------------------------------------------- cases & enforcement
-- Status flow. 'submitted' never implies 'removed': removal needs a verification event.
create table public.cases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  finding_id uuid references public.findings (id) on delete set null,
  title text not null,
  target_url text not null,
  threat_type text,
  status text not null default 'investigating' check (
    status in ('investigating', 'awaiting_approval', 'approved', 'submitted', 'acknowledged', 'removed', 'not_removed', 'closed')
  ),
  channel text, -- 'registrar', 'host', 'marketplace', 'platform', 'other'
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.cases (org_id, status);

create table public.case_events (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.cases (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('note', 'status_change', 'evidence_added', 'complaint_drafted', 'submission_recorded', 'response_received', 'verification')),
  from_status text,
  to_status text,
  note text,
  data jsonb,
  actor uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.case_events (case_id, created_at);

create table public.evidence (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  case_id uuid references public.cases (id) on delete cascade,
  finding_id uuid references public.findings (id) on delete set null,
  kind text not null check (kind in ('screenshot', 'html', 'document', 'test_purchase', 'other')),
  storage_path text not null, -- '<org_id>/<case_id>/<uuid>-<filename>' in private bucket 'evidence'
  file_name text not null,
  content_type text,
  bytes int,
  sha256 text not null,
  source_url text,
  captured_at timestamptz,
  description text,
  uploaded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.evidence (case_id);

-- Complaint drafts. Unfake never submits automatically: an operator submits by hand and records it.
create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  case_id uuid not null references public.cases (id) on delete cascade,
  channel text not null,
  recipient text not null, -- e.g. abuse@registrar.example or a form URL
  subject text not null,
  body text not null,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  submitted_at timestamptz,
  submitted_by uuid references auth.users (id),
  external_reference text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index on public.complaints (case_id);

-- ---------------------------------------------------------------- jobs (Postgres queue with leases)
create table public.jobs (
  id bigint generated always as identity primary key,
  kind text not null,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  dedupe_key text,
  attempts int not null default 0,
  max_attempts int not null default 3,
  run_after timestamptz not null default now(),
  locked_until timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
-- At most one active job per dedupe key (e.g. 'scan:<brand_id>').
create unique index jobs_dedupe_active on public.jobs (dedupe_key) where status in ('queued', 'running');
create index jobs_ready on public.jobs (run_after) where status in ('queued', 'running');

-- Claim one ready job. A running job whose lease expired is reclaimed (crash recovery).
create or replace function public.claim_job(p_worker text, p_lease_seconds int default 900)
returns setof public.jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  update public.jobs j
     set status = 'running',
         attempts = j.attempts + 1,
         locked_by = p_worker,
         locked_until = now() + make_interval(secs => p_lease_seconds)
   where j.id = (
     select id from public.jobs
      where run_after <= now()
        and (status = 'queued' or (status = 'running' and locked_until < now()))
        and attempts < max_attempts
      order by run_after, id
      for update skip locked
      limit 1
   )
  returning j.*;
end;
$$;

-- Jobs whose lease expired after their last allowed attempt are marked failed.
create or replace function public.fail_exhausted_jobs()
returns int
language sql
security definer
set search_path = public
as $$
  with x as (
    update public.jobs set status = 'failed', finished_at = now(), last_error = coalesce(last_error, 'lease expired')
     where status = 'running' and locked_until < now() and attempts >= max_attempts
    returning 1
  )
  select count(*)::int from x;
$$;

-- ---------------------------------------------------------------- RLS helpers
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.staff where user_id = auth.uid());
$$;

create or replace function public.is_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.org_members where org_id = p_org and user_id = auth.uid());
$$;

-- Customer approval of enforcement (acceptance 14). Only 'approver' members, only from awaiting_approval.
create or replace function public.approve_case(p_case uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.cases;
begin
  select * into c from public.cases where id = p_case for update;
  if not found then raise exception 'case not found'; end if;
  if not exists (select 1 from public.org_members where org_id = c.org_id and user_id = auth.uid() and role = 'approver')
     and not public.is_staff() then
    raise exception 'not allowed';
  end if;
  if c.status <> 'awaiting_approval' then raise exception 'case is not awaiting approval'; end if;
  update public.cases set status = 'approved', approved_by = auth.uid(), approved_at = now(), updated_at = now() where id = p_case;
  insert into public.case_events (case_id, org_id, kind, from_status, to_status, note, actor)
  values (p_case, c.org_id, 'status_change', 'awaiting_approval', 'approved', p_note, auth.uid());
end;
$$;

-- ---------------------------------------------------------------- RLS
alter table public.staff enable row level security;
alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.brands enable row level security;
alter table public.authorizations enable row level security;
alter table public.scans enable row level security;
alter table public.findings enable row level security;
alter table public.cases enable row level security;
alter table public.case_events enable row level security;
alter table public.evidence enable row level security;
alter table public.complaints enable row level security;
alter table public.jobs enable row level security;

-- Anonymous users get nothing.
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.is_staff(), public.is_member(uuid), public.approve_case(uuid, text) to authenticated;
grant execute on function public.claim_job(text, int), public.fail_exhausted_jobs() to service_role;

create policy staff_self on public.staff for select to authenticated using (user_id = auth.uid() or public.is_staff());

-- Staff: full access to operational tables.
do $$
declare t text;
begin
  foreach t in array array['organizations','org_members','brands','authorizations','scans','findings','cases','case_events','evidence','complaints']
  loop
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;
-- jobs: no policies => only service_role (bypasses RLS) can touch them.

-- Customers: read-only access to their own organization's data; findings only once an operator shares them.
create policy member_read on public.organizations for select to authenticated using (public.is_member(id));
create policy member_read on public.org_members for select to authenticated using (user_id = auth.uid());
create policy member_read on public.brands for select to authenticated using (public.is_member(org_id));
create policy member_read on public.authorizations for select to authenticated using (public.is_member(org_id));
create policy member_read on public.scans for select to authenticated using (public.is_member(org_id));
create policy member_read on public.findings for select to authenticated using (public.is_member(org_id) and visible_to_customer);
create policy member_read on public.cases for select to authenticated using (public.is_member(org_id));
create policy member_read on public.case_events for select to authenticated using (public.is_member(org_id));
create policy member_read on public.evidence for select to authenticated using (public.is_member(org_id));
-- complaints: staff only (drafts may contain internal notes).

-- ---------------------------------------------------------------- storage: private evidence bucket
insert into storage.buckets (id, name, public) values ('evidence', 'evidence', false) on conflict (id) do nothing;

create policy evidence_staff_all on storage.objects for all to authenticated
  using (bucket_id = 'evidence' and public.is_staff())
  with check (bucket_id = 'evidence' and public.is_staff());
create policy evidence_member_read on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and public.is_member(((storage.foldername(name))[1])::uuid));
