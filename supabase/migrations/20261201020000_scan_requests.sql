-- Free brand scan requests from the public website. Inserted only by trusted server code (service role)
-- after validation and rate limiting; never triggers a scan by itself. Staff review them in /ops/requests.
create table public.scan_requests (
  id uuid primary key default gen_random_uuid(),
  company text not null check (length(company) between 1 and 200),
  website text not null check (length(website) <= 300),
  contact_name text check (length(contact_name) <= 200),
  email text not null check (length(email) <= 320),
  message text check (length(message) <= 2000),
  -- HMAC of the client IP (never the IP itself), only for rate limiting.
  ip_hash text not null,
  status text not null default 'new' check (status in ('new', 'contacted', 'converted', 'rejected', 'spam')),
  org_id uuid references public.organizations (id) on delete set null,
  handled_by uuid references auth.users (id),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index scan_requests_rate on public.scan_requests (ip_hash, created_at);
create index scan_requests_status on public.scan_requests (status, created_at desc);

alter table public.scan_requests enable row level security;
revoke all on public.scan_requests from anon;
create policy staff_all on public.scan_requests for all to authenticated using (public.is_staff()) with check (public.is_staff());
