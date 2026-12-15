-- Objectifs (encart « Objectifs » de l'accueil) + parties TFT avec review
-- À exécuter dans Supabase → SQL Editor. Idempotent.

create table if not exists public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null,                    -- 'tft_master' (d'autres types viendront)
  title       text not null,
  config      jsonb not null default '{}'::jsonb, -- tft_master : { riot_name, region, target, start: { tier, division, lp } }
  archived    boolean not null default false,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.tft_games (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  played_at   timestamptz not null default now(),
  placement   int not null check (placement between 1 and 8),
  tier        text not null,                    -- IRON … DIAMOND, MASTER, GRANDMASTER, CHALLENGER (rang APRÈS la partie)
  division    text,                             -- IV | III | II | I (null à partir de Master)
  lp          int not null default 0,
  comp        text,
  comment     text not null check (length(btrim(comment)) > 0), -- review obligatoire
  match_id    text,                             -- pour un futur import automatique (API Riot)
  created_at  timestamptz not null default now()
);

alter table public.goals     enable row level security;
alter table public.tft_games enable row level security;

drop policy if exists goals_own_all on public.goals;
create policy goals_own_all on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists tft_games_own_all on public.tft_games;
create policy tft_games_own_all on public.tft_games
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists goals_user_idx        on public.goals (user_id, position);
create index if not exists tft_games_goal_idx    on public.tft_games (goal_id, played_at);
create unique index if not exists tft_games_match_uidx on public.tft_games (goal_id, match_id) where match_id is not null;
