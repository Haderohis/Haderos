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

-- ─── Compte Bambu Lab (fonction « bambu-sync ») ───────────────────────────
-- external_id = identifiant de l'impression chez Bambu Lab. Une impression importée puis supprimée
-- est seulement masquée, sinon elle reviendrait à la synchro suivante.
alter table public.print_jobs add column if not exists external_id text;
alter table public.print_jobs add column if not exists hidden boolean not null default false;
create unique index if not exists print_jobs_external_idx on public.print_jobs (user_id, external_id);

-- RLS activé SANS aucune policy : la clé de connexion n'est lisible ni par l'app ni par un navigateur,
-- seulement par la fonction (service_role).
create table if not exists public.bambu_accounts (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  mqtt_user    text not null,
  device_id    text,
  device_name  text,
  expires_at   timestamptz,
  printer      jsonb,                            -- dernier état connu : { light, state, percent, remaining, at }
  asked_at     timestamptz,                      -- dernière demande d'état complet (5 min au moins entre deux)
  created_at   timestamptz not null default now()
);
alter table public.bambu_accounts enable row level security;
revoke all on public.bambu_accounts from anon, authenticated;
grant all on public.bambu_accounts to service_role;
