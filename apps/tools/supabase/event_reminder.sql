-- Rappel la veille d'un événement du calendrier : table des rappels envoyés + tâche planifiée.
-- À lancer dans Supabase → SQL Editor, après avoir déployé la fonction event-reminder. Peut être relancé sans risque.
-- Remplacer <URL_SUPABASE> et <CLE_ANON> par VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (clé publique).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Un rappel par événement, par personne et par date. Lue et écrite seulement par la fonction (service_role).
create table if not exists public.calendar_reminders (
  event_id   uuid not null references public.calendar_events(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  event_date date not null,
  sent_at    timestamptz not null default now(),
  primary key (event_id, user_id, event_date)
);
alter table public.calendar_reminders enable row level security;
revoke all on public.calendar_reminders from anon, authenticated;
grant all on public.calendar_reminders to service_role;

-- 17 h, 18 h et 19 h UTC : la fonction ne garde que 19 h et 20 h à Paris, été comme hiver.
select cron.schedule('event-reminder', '0 17-19 * * *', $$
  select net.http_post(
    url := '<URL_SUPABASE>/functions/v1/event-reminder',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer <CLE_ANON>'),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);

notify pgrst, 'reload schema';
