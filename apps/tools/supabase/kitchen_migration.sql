-- Cuisine : frigo (stock), liste de courses, repas
-- À exécuter dans Supabase → SQL Editor. Idempotent.

create table if not exists public.pantry_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  quantity    numeric not null default 0,
  unit        text not null default 'pcs',      -- pcs | g | kg | ml | L
  expires_on  date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.shopping_items (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null,
  quantity        numeric,
  unit            text not null default 'pcs',
  checked         boolean not null default false,
  pantry_item_id  uuid references public.pantry_items(id) on delete set null,
  created_at      timestamptz not null default now()
);

create table if not exists public.meals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null,
  meal_date    date not null default current_date,
  meal_type    text not null default 'dejeuner', -- petit_dej | dejeuner | diner | collation
  ingredients  jsonb not null default '[]'::jsonb, -- [{ pantry_item_id, name, quantity, unit }]
  created_at   timestamptz not null default now()
);

alter table public.pantry_items  enable row level security;
alter table public.shopping_items enable row level security;
alter table public.meals         enable row level security;

drop policy if exists pantry_own_all on public.pantry_items;
create policy pantry_own_all on public.pantry_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists shopping_own_all on public.shopping_items;
create policy shopping_own_all on public.shopping_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists meals_own_all on public.meals;
create policy meals_own_all on public.meals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists pantry_items_user_idx   on public.pantry_items (user_id, name);
create index if not exists shopping_items_user_idx on public.shopping_items (user_id, created_at);
create index if not exists meals_user_date_idx     on public.meals (user_id, meal_date);
