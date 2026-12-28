-- Challenge LoL : import automatique des parties classées (fonction lol-sync, API Riot).
-- À lancer APRÈS ranked_games.sql. Supabase → SQL Editor. Idempotent.
-- Les parties importées arrivent sans review (à écrire ensuite) et, sauf la plus récente,
-- sans rang (l'API Riot ne donne que le rang actuel, pas l'historique des LP).

alter table public.ranked_games add column if not exists match_id text;
alter table public.ranked_games add column if not exists source text not null default 'manual'; -- manual | riot
alter table public.ranked_games alter column comment drop not null;
alter table public.ranked_games alter column tier drop not null;
alter table public.ranked_games alter column lp drop not null;

alter table public.ranked_games drop constraint if exists ranked_games_comment_check;
alter table public.ranked_games drop constraint if exists ranked_games_review_required;
-- Review obligatoire pour une partie saisie à la main ; une partie importée peut attendre sa review.
alter table public.ranked_games add constraint ranked_games_review_required
  check (match_id is not null or length(btrim(coalesce(comment, ''))) > 0);

-- Remplacé par un index par personne si valorant_duo.sql est déjà passé (une partie jouée à deux y a deux lignes)
do $$
begin
  if to_regclass('public.ranked_games_person_match_uidx') is null then
    create unique index if not exists ranked_games_match_uidx on public.ranked_games (goal_id, match_id) where match_id is not null;
  end if;
end $$;
