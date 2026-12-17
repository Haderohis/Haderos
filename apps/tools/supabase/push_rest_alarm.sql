-- Notifications push (fin du minuteur de repos, Sport).
-- push_subscriptions : un abonnement push par appareil/navigateur.
-- rest_alarms : alarme de fin de repos en cours ; la supprimer (« Passer ») annule la notification.

create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.rest_alarms (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  fire_at     timestamptz not null,
  created_at  timestamptz not null default now()
);
alter table public.rest_alarms enable row level security;
drop policy if exists rest_alarms_own on public.rest_alarms;
create policy rest_alarms_own on public.rest_alarms
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists rest_alarms_user_idx on public.rest_alarms (user_id);
