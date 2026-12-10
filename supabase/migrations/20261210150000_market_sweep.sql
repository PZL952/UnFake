-- Weekly marketplace sweep (docs/MARKET_SWEEP.md): per-brand switch, unbranded design phrase, last run.
-- Additive. Without this migration scans keep working; the sweep is simply never scheduled.
alter table public.brands
  add column if not exists market_sweep boolean not null default false,
  add column if not exists market_query text,
  add column if not exists market_sweep_at timestamptz;
