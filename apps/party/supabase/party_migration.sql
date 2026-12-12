-- ============================================================
-- HadeParty — schéma initial
-- À exécuter une fois dans Supabase (SQL Editor), même projet que Tools.
-- Toutes les tables sont préfixées party_ ; la table profiles est commune.
-- ============================================================

-- ---------- Soirées ----------
create table if not exists party_events (
  id           uuid        primary key default gen_random_uuid(),
  owner_id     uuid        not null references auth.users(id) on delete cascade default auth.uid(),
  title        text        not null,
  starts_at    timestamptz,
  location     text,
  theme        text,
  message      text,
  invite_code  text        not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  opt_items    boolean     not null default true,
  opt_sleep    boolean     not null default false,
  opt_games    boolean     not null default true,
  created_at   timestamptz not null default now()
);

-- ---------- Participants ----------
create table if not exists party_members (
  event_id     uuid        not null references party_events(id) on delete cascade,
  user_id      uuid        not null references auth.users(id) on delete cascade,
  display_name text        not null default 'Invité',
  role         text        not null default 'guest' check (role in ('organizer', 'guest')),
  rsvp         text        check (rsvp in ('yes', 'maybe', 'no')),
  created_at   timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists party_members_user_idx on party_members(user_id);

-- ---------- Qui ramène quoi ----------
create table if not exists party_items (
  id          uuid        primary key default gen_random_uuid(),
  event_id    uuid        not null references party_events(id) on delete cascade,
  category    text        not null default 'Divers',
  name        text        not null,
  detail      text,
  taken_by    uuid        references auth.users(id) on delete set null,
  created_by  uuid        not null references auth.users(id) on delete cascade default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists party_items_event_idx on party_items(event_id);

-- ---------- Couchage ----------
create table if not exists party_beds (
  id          uuid        primary key default gen_random_uuid(),
  event_id    uuid        not null references party_events(id) on delete cascade,
  name        text        not null,
  capacity    int         not null default 1 check (capacity > 0),
  created_at  timestamptz not null default now()
);
create index if not exists party_beds_event_idx on party_beds(event_id);

create table if not exists party_bed_spots (
  bed_id      uuid        not null references party_beds(id) on delete cascade,
  event_id    uuid        not null references party_events(id) on delete cascade,
  user_id     uuid        not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (bed_id, user_id),
  unique (event_id, user_id)          -- une seule place par personne et par soirée
);

-- ---------- Jeux : « Qui pourrait… » ----------
create table if not exists party_game_rounds (
  id          uuid        primary key default gen_random_uuid(),
  event_id    uuid        not null references party_events(id) on delete cascade,
  game        text        not null default 'qui_pourrait',
  question    text        not null,
  status      text        not null default 'open' check (status in ('open', 'closed')),
  created_by  uuid        not null references auth.users(id) on delete cascade default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists party_game_rounds_event_idx on party_game_rounds(event_id, created_at desc);

create table if not exists party_game_votes (
  round_id    uuid        not null references party_game_rounds(id) on delete cascade,
  event_id    uuid        not null references party_events(id) on delete cascade,
  voter_id    uuid        not null references auth.users(id) on delete cascade default auth.uid(),
  target_id   uuid        not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (round_id, voter_id)
);

-- ============================================================
-- Fonctions d'aide (security definer pour éviter la récursion RLS)
-- ============================================================
create or replace function party_is_member(e uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from party_members where event_id = e and user_id = auth.uid());
$$;

create or replace function party_is_organizer(e uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from party_members where event_id = e and user_id = auth.uid() and role = 'organizer');
$$;

create or replace function party_my_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(p.display_name, ''),
    nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
    split_part(u.email, '@', 1),
    'Invité'
  )
  from auth.users u left join profiles p on p.id = u.id
  where u.id = auth.uid();
$$;

-- Le créateur devient automatiquement organisateur
create or replace function party_add_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into party_members (event_id, user_id, display_name, role, rsvp)
  values (new.id, new.owner_id, coalesce(party_my_name(), 'Organisateur'), 'organizer', 'yes')
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists party_events_add_owner on party_events;
create trigger party_events_add_owner after insert on party_events
  for each row execute function party_add_owner();

-- Aperçu d'une invitation (lisible même sans compte)
create or replace function party_invite_preview(code text)
returns table (
  id uuid, title text, starts_at timestamptz, location text, theme text, message text,
  organizer_name text, member_count int, is_member boolean
) language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.starts_at, e.location, e.theme, e.message,
    (select m.display_name from party_members m where m.event_id = e.id and m.role = 'organizer' order by m.created_at limit 1),
    (select count(*)::int from party_members m where m.event_id = e.id and m.rsvp = 'yes'),
    coalesce(party_is_member(e.id), false)
  from party_events e where e.invite_code = code;
$$;

-- Rejoindre une soirée avec le code d'invitation
create or replace function party_join(code text, answer text default 'yes')
returns uuid language plpgsql security definer set search_path = public as $$
declare e_id uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select id into e_id from party_events where invite_code = code;
  if e_id is null then raise exception 'Invitation introuvable'; end if;
  insert into party_members (event_id, user_id, display_name, role, rsvp)
  values (e_id, auth.uid(), coalesce(party_my_name(), 'Invité'), 'guest', answer)
  on conflict (event_id, user_id) do update set rsvp = excluded.rsvp;
  return e_id;
end $$;

-- Pas plus de monde que de places sur un couchage
create or replace function party_check_bed_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare cap int; used int;
begin
  select capacity into cap from party_beds where id = new.bed_id;
  select count(*) into used from party_bed_spots where bed_id = new.bed_id;
  if used >= cap then raise exception 'Ce couchage est complet'; end if;
  return new;
end $$;

drop trigger if exists party_bed_spots_capacity on party_bed_spots;
create trigger party_bed_spots_capacity before insert on party_bed_spots
  for each row execute function party_check_bed_capacity();

grant execute on function party_invite_preview(text) to anon, authenticated;
grant execute on function party_join(text, text) to authenticated;

-- ============================================================
-- RLS
-- ============================================================
alter table party_events      enable row level security;
alter table party_members     enable row level security;
alter table party_items       enable row level security;
alter table party_beds        enable row level security;
alter table party_bed_spots   enable row level security;
alter table party_game_rounds enable row level security;
alter table party_game_votes  enable row level security;

-- Soirées
create policy "party_events_select" on party_events for select using (owner_id = auth.uid() or party_is_member(id));
create policy "party_events_insert" on party_events for insert with check (owner_id = auth.uid());
create policy "party_events_update" on party_events for update using (party_is_organizer(id));
create policy "party_events_delete" on party_events for delete using (owner_id = auth.uid());

-- Participants (l'ajout passe par party_join / le trigger)
create policy "party_members_select" on party_members for select using (party_is_member(event_id));
create policy "party_members_update_self" on party_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "party_members_update_orga" on party_members for update using (party_is_organizer(event_id));
create policy "party_members_delete" on party_members for delete using (user_id = auth.uid() or party_is_organizer(event_id));

-- Apports : tout participant peut proposer et prendre un objet libre
create policy "party_items_select" on party_items for select using (party_is_member(event_id));
create policy "party_items_insert" on party_items for insert with check (party_is_member(event_id) and created_by = auth.uid());
create policy "party_items_update" on party_items for update
  using (party_is_member(event_id) and (taken_by is null or taken_by = auth.uid() or party_is_organizer(event_id)))
  with check (taken_by is null or taken_by = auth.uid() or party_is_organizer(event_id));
create policy "party_items_delete" on party_items for delete using (created_by = auth.uid() or party_is_organizer(event_id));

-- Couchages : l'organisateur les déclare
create policy "party_beds_select" on party_beds for select using (party_is_member(event_id));
create policy "party_beds_write" on party_beds for all using (party_is_organizer(event_id)) with check (party_is_organizer(event_id));

create policy "party_bed_spots_select" on party_bed_spots for select using (party_is_member(event_id));
create policy "party_bed_spots_insert" on party_bed_spots for insert with check (user_id = auth.uid() and party_is_member(event_id));
create policy "party_bed_spots_delete" on party_bed_spots for delete using (user_id = auth.uid() or party_is_organizer(event_id));

-- Jeux
create policy "party_rounds_select" on party_game_rounds for select using (party_is_member(event_id));
create policy "party_rounds_insert" on party_game_rounds for insert with check (party_is_member(event_id) and created_by = auth.uid());
create policy "party_rounds_update" on party_game_rounds for update using (party_is_member(event_id));

create policy "party_votes_select" on party_game_votes for select using (party_is_member(event_id));
create policy "party_votes_insert" on party_game_votes for insert with check (voter_id = auth.uid() and party_is_member(event_id));
create policy "party_votes_update" on party_game_votes for update using (voter_id = auth.uid()) with check (voter_id = auth.uid());
create policy "party_votes_delete" on party_game_votes for delete using (voter_id = auth.uid());

-- Temps réel pour les jeux et les listes
alter publication supabase_realtime add table party_game_rounds, party_game_votes, party_items, party_bed_spots;
