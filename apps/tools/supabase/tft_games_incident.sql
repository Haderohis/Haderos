-- Master TFT : signaler un problème pendant une partie (crash / déco, AFK, autre).
-- null = partie normale.
alter table public.tft_games add column if not exists incident text
  check (incident is null or incident in ('crash', 'afk', 'other'));
