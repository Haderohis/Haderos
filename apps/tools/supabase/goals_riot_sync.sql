-- Import automatique des parties TFT (API Riot) : à lancer APRÈS goals_migration.sql.
-- Supabase → SQL Editor. Idempotent.
-- Les parties importées arrivent sans review (à écrire ensuite) et, sauf la plus récente,
-- sans rang (l'API Riot ne donne que le rang actuel, pas l'historique des LP).

alter table public.tft_games alter column comment drop not null;
alter table public.tft_games alter column tier drop not null;
alter table public.tft_games alter column lp drop not null;
alter table public.tft_games add column if not exists source text not null default 'manual'; -- manual | riot

alter table public.tft_games drop constraint if exists tft_games_comment_check;
alter table public.tft_games drop constraint if exists tft_games_review_required;
-- Review obligatoire pour une partie saisie à la main ; une partie importée peut attendre sa review.
alter table public.tft_games add constraint tft_games_review_required
  check (match_id is not null or length(btrim(coalesce(comment, ''))) > 0);
