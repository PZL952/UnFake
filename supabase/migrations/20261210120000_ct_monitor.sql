-- Certificate Transparency monitor (docs/CT_MONITOR.md): per-log checkpoints, central brand matches, daily usage.
-- Additive. Without this migration scans keep working; the CT cron reports "ct tables missing" and does nothing.

create table public.ct_logs (
  id text primary key,
  name text not null,
  -- Monitoring prefix of a static-ct-api log, ending in "/".
  url text not null,
  enabled boolean not null default false,
  -- Next entry index to read (tile-aligned). null = start at the log's end on the first run (no history download).
  next_index bigint,
  tree_size bigint,
  -- Timestamp of the newest processed entry: processing latency = now() - last_entry_at.
  last_entry_at timestamptz,
  last_run_at timestamptz,
  last_error text,
  lease_owner text,
  lease_until timestamptz,
  entries_total bigint not null default 0,
  bytes_total bigint not null default 0,
  -- Entries skipped after an outage longer than the backlog cap (coverage gap).
  skipped_total bigint not null default 0,
  created_at timestamptz not null default now()
);

create table public.ct_log_daily (
  day date not null,
  log_id text not null references public.ct_logs (id) on delete cascade,
  entries bigint not null default 0,
  bytes bigint not null default 0,
  tiles integer not null default 0,
  cpu_ms bigint not null default 0,
  matches integer not null default 0,
  skipped bigint not null default 0,
  errors integer not null default 0,
  primary key (day, log_id)
);

-- One row per brand and registrable domain, however many certificates, hostnames and logs show it.
create table public.ct_matches (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  registrable_domain text not null,
  hostname text not null,
  token text not null,
  match_kind text not null check (match_kind in ('token', 'typo')),
  first_log_id text not null,
  logs text[] not null default '{}',
  entry_index bigint,
  entry_at timestamptz,
  -- Batches in which the domain was seen again (renewals, other hostnames, other logs).
  sightings integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'forwarded', 'ignored')),
  scan_id uuid references public.scans (id) on delete set null,
  forwarded_at timestamptz,
  unique (brand_id, registrable_domain)
);
create index ct_matches_pending on public.ct_matches (brand_id) where status = 'pending';

alter table public.ct_logs enable row level security;
alter table public.ct_log_daily enable row level security;
alter table public.ct_matches enable row level security;
create policy staff_read on public.ct_logs for select to authenticated using (public.is_staff());
create policy staff_read on public.ct_log_daily for select to authenticated using (public.is_staff());
create policy staff_read on public.ct_matches for select to authenticated using (public.is_staff());

-- Claim every enabled log that no other worker holds (overlapping cron runs never read the same log twice).
create or replace function public.ct_claim_logs(p_owner text, p_lease_seconds int default 120)
returns setof public.ct_logs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  update public.ct_logs l
     set lease_owner = p_owner,
         lease_until = now() + make_interval(secs => p_lease_seconds)
   where l.enabled
     and (l.lease_until is null or l.lease_until < now())
  returning l.*;
end;
$$;

-- Store matches (deduplicated per brand + registrable domain) and return how many were new.
create or replace function public.ct_record_matches(p_matches jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  with input as (
    select * from jsonb_to_recordset(p_matches) as x(
      brand_id uuid, org_id uuid, registrable_domain text, hostname text, token text, match_kind text,
      log_id text, entry_index bigint, entry_at timestamptz)
  ), upserted as (
    insert into public.ct_matches as m (brand_id, org_id, registrable_domain, hostname, token, match_kind, first_log_id, logs, entry_index, entry_at)
    select distinct on (brand_id, registrable_domain) brand_id, org_id, registrable_domain, hostname, token, match_kind, log_id, array[log_id], entry_index, entry_at
      from input
     order by brand_id, registrable_domain, entry_at
    on conflict (brand_id, registrable_domain) do update
       set last_seen_at = now(),
           sightings = m.sightings + 1,
           logs = (select array(select distinct unnest(m.logs || excluded.logs)))
    returning (xmax = 0) as inserted
  )
  select count(*) filter (where inserted) into n from upserted;
  return n;
end;
$$;

create or replace function public.ct_add_daily(p_log text, p_entries bigint, p_bytes bigint, p_tiles int, p_cpu_ms bigint, p_matches int, p_skipped bigint, p_errors int)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.ct_log_daily as d (day, log_id, entries, bytes, tiles, cpu_ms, matches, skipped, errors)
  values ((now() at time zone 'utc')::date, p_log, p_entries, p_bytes, p_tiles, p_cpu_ms, p_matches, p_skipped, p_errors)
  on conflict (day, log_id) do update
     set entries = d.entries + excluded.entries, bytes = d.bytes + excluded.bytes, tiles = d.tiles + excluded.tiles,
         cpu_ms = d.cpu_ms + excluded.cpu_ms, matches = d.matches + excluded.matches, skipped = d.skipped + excluded.skipped,
         errors = d.errors + excluded.errors;
$$;

revoke execute on function public.ct_claim_logs(text, int), public.ct_record_matches(jsonb),
  public.ct_add_daily(text, bigint, bigint, int, bigint, int, bigint, int) from anon, authenticated, public;
grant execute on function public.ct_claim_logs(text, int), public.ct_record_matches(jsonb),
  public.ct_add_daily(text, bigint, bigint, int, bigint, int, bigint, int) to service_role;

-- Starting selection, measured 2026-12-10 (docs/ADVANCED_DISCOVERY_PLAN.md §3.1): ParcelYard ~79% of domains,
-- + Statue ~89%. Sycamore (+3%) is seeded but off: enable it only when it adds matches the others miss.
insert into public.ct_logs (id, name, url, enabled) values
  ('google-parcelyard-2027h1', 'Google ParcelYard 2027h1', 'https://storage.googleapis.com/parcelyard2027h1.prod.certificate.transparency.goog/', true),
  ('sectigo-statue-2027h1', 'Sectigo Statue 2027h1', 'https://statue2027h1.mon.ct.sectigo.com/', true),
  ('letsencrypt-sycamore-2027h1', 'Let''s Encrypt Sycamore 2027h1', 'https://mon.sycamore.ct.letsencrypt.org/2027h1/', false)
on conflict (id) do nothing;
