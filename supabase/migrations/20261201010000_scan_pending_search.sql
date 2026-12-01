-- Paid DataForSEO tasks a scan could not collect in time; the brand's next scan collects them without paying again.
alter table public.scans add column if not exists pending_search jsonb not null default '[]'::jsonb;
