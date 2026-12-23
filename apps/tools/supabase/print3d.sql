-- Onglet Impression 3D : bobines, impressions, entretien de l'imprimante.
-- À exécuter dans Supabase → SQL Editor. Idempotent.

-- Bobines de filament. Le reste n'est pas stocké : start_grams − grammes utilisés dans print_jobs.
create table if not exists public.print_spools (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  material    text not null,                    -- PLA, PETG, ABS…
  finish      text,                             -- Basic, Matte, Silk… (facultatif)
  brand       text,
  color_name  text not null,
  color       text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  spool_grams numeric not null default 1000 check (spool_grams > 0),  -- poids d'une bobine pleine
  start_grams numeric not null default 1000,    -- stock de départ (recalé quand on corrige le reste)
  ams_slot    smallint check (ams_slot between 1 and 4),
  finished    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Impressions. filaments = [{ spool_id, material, color_name, color, grams }] :
-- le type et la couleur sont recopiés pour que l'historique survive à la suppression d'une bobine.
create table if not exists public.print_jobs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  title            text not null check (length(btrim(title)) > 0),
  printed_at       timestamptz not null default now(),
  duration_minutes int not null default 0 check (duration_minutes >= 0),
  failed           boolean not null default false,
  filaments        jsonb not null default '[]'::jsonb,
  file_name        text,
  link             text,
  notes            text,
  photo            text,                         -- miniature 256 px (data URL)
  created_at       timestamptz not null default now()
);

-- Entretiens : à refaire dès que le premier des trois seuils est atteint.
create table if not exists public.print_maintenance (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  key         text not null,                     -- entretien proposé par l'app, ou identifiant libre
  name        text not null check (length(btrim(name)) > 0),
  notes       text,
  every_hours numeric check (every_hours > 0),
  every_grams numeric check (every_grams > 0),
  every_days  int check (every_days > 0),
  done_at     timestamptz[] not null default '{}',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (user_id, key)
);

create index if not exists print_spools_user_idx on public.print_spools (user_id);
create index if not exists print_jobs_user_idx on public.print_jobs (user_id, printed_at desc);

alter table public.print_spools enable row level security;
alter table public.print_jobs enable row level security;
alter table public.print_maintenance enable row level security;

drop policy if exists print_spools_own_all on public.print_spools;
create policy print_spools_own_all on public.print_spools
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists print_jobs_own_all on public.print_jobs;
create policy print_jobs_own_all on public.print_jobs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists print_maintenance_own_all on public.print_maintenance;
create policy print_maintenance_own_all on public.print_maintenance
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
