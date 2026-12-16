-- Timeline : moments de vie (film, série, activité, jeu vidéo, livre)
-- À exécuter une fois dans Supabase → SQL Editor.

create table if not exists public.timeline_moments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  kind         text not null default 'activite' check (kind in ('film', 'serie', 'activite', 'jeu', 'livre')),
  title        text not null,
  moment_date  date not null default current_date,
  rating       smallint check (rating between 0 and 10),
  detail       text,            -- ex. « Saison 2 », « Tome 3 »
  platform     text,            -- ex. « PlayStation », « Netflix », « Cinéma »
  location     text,
  comment      text,
  loved        boolean not null default false,
  shared_with  uuid[] not null default '{}',  -- utilisateurs avec qui le moment est partagé
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.timeline_moments enable row level security;

-- Lecture : ses moments + ceux qu'on m'a partagés
drop policy if exists timeline_select on public.timeline_moments;
create policy timeline_select on public.timeline_moments
  for select using (auth.uid() = user_id or auth.uid() = any(shared_with));

-- Écriture : seulement le créateur
drop policy if exists timeline_insert on public.timeline_moments;
create policy timeline_insert on public.timeline_moments
  for insert with check (auth.uid() = user_id);

drop policy if exists timeline_update on public.timeline_moments;
create policy timeline_update on public.timeline_moments
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists timeline_delete on public.timeline_moments;
create policy timeline_delete on public.timeline_moments
  for delete using (auth.uid() = user_id);

create index if not exists timeline_moments_user_date_idx on public.timeline_moments (user_id, moment_date desc);
create index if not exists timeline_moments_shared_idx on public.timeline_moments using gin (shared_with);

-- Photo d'une activité (aussi dans timeline_photo.sql)
alter table public.timeline_moments add column if not exists photo text;
