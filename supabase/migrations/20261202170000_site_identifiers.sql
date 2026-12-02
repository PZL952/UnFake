-- Website authenticity analysis: technical identifiers read from suspicious sites and official sites
-- (tracking/pixel ids, consent-tool ids, shop-platform ids, KvK/VAT numbers, legal-text fingerprints, DNS/TLS facts).
-- Searchable across brands to find networks of sites run by one operator. Additive: no existing table changes.
-- Observed facts only; a shared value is a lead for a human, never proof. Staff only (cross-customer data).
create table if not exists public.site_identifiers (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  registrable_domain text not null,
  role text not null default 'suspect' check (role in ('suspect', 'official')),
  kind text not null,
  value text not null,
  source_url text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (brand_id, registrable_domain, kind, value)
);
create index if not exists site_identifiers_value_idx on public.site_identifiers (value, kind);
create index if not exists site_identifiers_domain_idx on public.site_identifiers (registrable_domain);

alter table public.site_identifiers enable row level security;
revoke all on public.site_identifiers from anon;
-- No member policy: customers never see identifiers (they link sites across customers). The job runner uses service_role.
drop policy if exists staff_all on public.site_identifiers;
create policy staff_all on public.site_identifiers for all to authenticated using (public.is_staff()) with check (public.is_staff());
