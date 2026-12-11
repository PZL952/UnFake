-- Website availability of findings (is the suspect website still online, and what does it show now?).
-- Kept apart from the observed facts, the deterministic assessment, the AI output, the human review and the
-- evidence: a check only writes these three columns. Offline is never a takedown result (cases need
-- recipient_confirmed or independently_verified to count as removed).
--   site_status      live_webshop | live_website | offline | blocked | parked | suspended | redirected | unknown
--   site_checked_at  when the last check ran (daily for open website findings; also "Recheck website")
--   site_check       the last check: HTTP status, final URL, reasons, warning, redirect, attempts, short history
-- Additive and optional: scans, the queue and reports keep working without it (availability is then not shown).
alter table public.findings add column if not exists site_status text;
alter table public.findings add column if not exists site_checked_at timestamptz;
alter table public.findings add column if not exists site_check jsonb;

do $$ begin
  alter table public.findings add constraint findings_site_status_check
    check (site_status is null or site_status in ('live_webshop', 'live_website', 'offline', 'blocked', 'parked', 'suspended', 'redirected', 'unknown'));
exception when duplicate_object then null; end $$;

-- The daily recheck picks the oldest checks first.
create index if not exists findings_site_checked_at_idx on public.findings (site_checked_at nulls first);
