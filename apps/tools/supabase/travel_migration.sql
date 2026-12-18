-- Voyage (onglet de l'Agenda) : voyages + éléments jour par jour (logement, activités, trajets)
-- À exécuter une fois dans Supabase → SQL Editor.

create table if not exists public.trips (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  title        text not null,
  countries    text[] not null default '{}',   -- codes ISO alpha-2 (FR, JP…)
  start_date   date not null,
  end_date     date not null,
  cover        text,                           -- photo de couverture (JPEG base64 réduit)
  note         text,
  shared_with  uuid[] not null default '{}',   -- compagnons de voyage (lecture + ajout de jours)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date >= start_date)
);

alter table public.trips enable row level security;

drop policy if exists trips_select on public.trips;
create policy trips_select on public.trips
  for select using (auth.uid() = user_id or auth.uid() = any(shared_with));

drop policy if exists trips_insert on public.trips;
create policy trips_insert on public.trips
  for insert with check (auth.uid() = user_id);

drop policy if exists trips_update on public.trips;
create policy trips_update on public.trips
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists trips_delete on public.trips;
create policy trips_delete on public.trips
  for delete using (auth.uid() = user_id);

create index if not exists trips_user_idx on public.trips (user_id, start_date);
create index if not exists trips_shared_idx on public.trips using gin (shared_with);

-- Éléments d'un jour : logement (peut couvrir plusieurs nuits), activité, trajet
create table if not exists public.trip_items (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trips(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,  -- qui l'a ajouté
  kind        text not null check (kind in ('logement', 'activite', 'trajet')),
  day         date not null,          -- jour (logement : 1re nuit)
  end_day     date,                   -- logement : dernière nuit (null = une seule)
  time        text,                   -- « 14:30 » (optionnel, sert à trier)
  title       text not null,          -- nom de l'activité / du logement ; trajet : résumé
  place       text,                   -- adresse / lieu ; trajet : départ
  to_place    text,                   -- trajet : arrivée
  mode        text,                   -- trajet : marche, voiture, train, avion…
  duration    text,                   -- trajet : « 45 min »
  note        text,
  photos      text[] not null default '{}',  -- JPEG base64 réduits
  position    int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.trip_items enable row level security;

-- Le propriétaire du voyage et les personnes avec qui il est partagé peuvent tout faire sur les jours
create or replace function public.can_access_trip(t uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trips where id = t and (user_id = auth.uid() or auth.uid() = any(shared_with)))
$$;

drop policy if exists trip_items_all on public.trip_items;
create policy trip_items_all on public.trip_items
  for all using (public.can_access_trip(trip_id)) with check (public.can_access_trip(trip_id));

create index if not exists trip_items_trip_idx on public.trip_items (trip_id, day);

-- Vols et dates de chaque pays (aussi dans travel_flights.sql)

-- [{ label: 'aller'|'retour'|'autre', segments: [{ from, to, date, dep, arr_date, arr, number, airline }] }]
alter table public.trips add column if not exists flights jsonb not null default '[]';
-- { "PT": { "start": "2026-12-15", "end": "2026-12-18" }, "ES": { … } }
alter table public.trips add column if not exists country_dates jsonb not null default '{}';
