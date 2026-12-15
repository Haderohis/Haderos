-- Séances types (Sport) : modèles de séance à copier dans une journée
-- exercises = [{ "name": "Curl biceps", "type": "strength" | "cardio", "muscle": "biceps" | null }]
create table if not exists public.sport_templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  exercises   jsonb not null default '[]'::jsonb,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);

alter table public.sport_templates enable row level security;

drop policy if exists sport_templates_own_all on public.sport_templates;
create policy sport_templates_own_all on public.sport_templates
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists sport_templates_user_idx on public.sport_templates (user_id, position);
