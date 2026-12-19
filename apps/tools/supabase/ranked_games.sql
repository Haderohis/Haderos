-- Objectifs « Challenge LoL » et « Challenge Valorant » : parties classées avec review.
-- À exécuter dans Supabase → SQL Editor. Idempotent. (La table goals existe déjà : goals_migration.sql.)

create table if not exists public.ranked_games (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  game        text not null check (game in ('lol', 'valorant')),
  played_at   timestamptz not null default now(),
  result      text not null check (result in ('win', 'loss', 'draw')),
  pick        text,                             -- champion (LoL) ou agent (Valorant)
  role        text,                             -- LoL : top | jungle | mid | adc | support
  map         text,                             -- Valorant
  kills       int,
  deaths      int,
  assists     int,
  tier        text not null,                    -- rang APRÈS la partie
  division    text,                             -- LoL : IV…I ; Valorant : 1…3 (null pour les rangs sans division)
  lp          int not null default 0,           -- LP (LoL) ou RR (Valorant)
  comment     text not null check (length(btrim(comment)) > 0), -- review obligatoire
  incident    text check (incident is null or incident in ('crash', 'afk', 'other')),
  created_at  timestamptz not null default now()
);

alter table public.ranked_games enable row level security;

drop policy if exists ranked_games_own_all on public.ranked_games;
create policy ranked_games_own_all on public.ranked_games
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists ranked_games_goal_idx on public.ranked_games (goal_id, played_at);
