-- Client-facing report fields on findings (sales/premium PDF report), kept apart from the internal review note,
-- the deterministic assessment and the AI output. All optional; reports work without them.
--   report_note        analyst note written for the brand (shown in the report instead of the internal review note)
--   report_sources     external evidence sources: [{"label": "...", "url": "https://..."}] (max 5, http(s) only)
--   report_conclusion  the analyst's conclusion for the report: a confirmed observation, confirmed infringement or
--                      suspected fraud. Empty = derived conservatively from the evidence when the report is built.
alter table public.findings add column if not exists report_note text;
alter table public.findings add column if not exists report_sources jsonb not null default '[]';
alter table public.findings add column if not exists report_conclusion text;

do $$ begin
  alter table public.findings add constraint findings_report_conclusion_check
    check (report_conclusion is null or report_conclusion in ('observation', 'infringement', 'suspected_fraud'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.findings add constraint findings_report_sources_array
    check (jsonb_typeof(report_sources) = 'array' and jsonb_array_length(report_sources) <= 5);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.findings add constraint findings_report_note_length check (report_note is null or length(report_note) <= 1500);
exception when duplicate_object then null; end $$;
