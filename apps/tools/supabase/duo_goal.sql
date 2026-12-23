-- Objectif à deux « Play Together » (goals.kind = 'duo_games') : une liste de jeux, une photo des deux dans chaque jeu.
-- À exécuter une fois dans Supabase → SQL Editor. Sans risque à relancer.
-- Prérequis : goals_migration.sql et photos_storage.sql.

-- ─── La deuxième personne de l'objectif ──────────────────────────────────────
alter table public.goals add column if not exists partner_id uuid references auth.users(id) on delete set null;
create index if not exists goals_partner_idx on public.goals (partner_id) where partner_id is not null;

-- Elle voit l'objectif, mais seul le créateur le renomme ou le supprime (goals_own_all).
drop policy if exists goals_partner_select on public.goals;
create policy goals_partner_select on public.goals
  for select using (auth.uid() = partner_id);

create or replace function public.can_access_duo(g uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.goals where id = g and kind = 'duo_games' and auth.uid() in (user_id, partner_id))
$$;

-- Quitter un objectif auquel on a été ajouté (le créateur choisit ensuite quelqu'un d'autre)
create or replace function public.leave_duo_goal(p_goal uuid) returns boolean
  language plpgsql security definer set search_path = public as $$
begin
  update public.goals set partner_id = null where id = p_goal and kind = 'duo_games' and partner_id = auth.uid();
  return found;
end $$;

-- ─── Les jeux ────────────────────────────────────────────────────────────────
create table if not exists public.duo_games (
  id          uuid primary key default gen_random_uuid(),
  goal_id     uuid not null references public.goals(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  photo       text,                                                    -- « hd:… » (voir lib/photos.jsx)
  photo_by    uuid references auth.users(id) on delete set null,       -- le tampon : qui a ajouté la photo
  photo_at    timestamptz,
  added_by    uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists duo_games_goal_idx  on public.duo_games (goal_id, created_at);
create index if not exists duo_games_photo_idx on public.duo_games (photo) where photo is not null;

alter table public.duo_games enable row level security;

-- Les deux personnes peuvent tout faire sur les jeux
drop policy if exists duo_games_all on public.duo_games;
create policy duo_games_all on public.duo_games
  for all using (public.can_access_duo(goal_id)) with check (public.can_access_duo(goal_id));

-- Le tampon est posé par la base : toujours la personne connectée, et seulement avec une photo à elle.
create or replace function public.duo_games_stamp() returns trigger
  language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;  -- entretien depuis le tableau de bord Supabase
  if tg_op = 'INSERT' then
    new.added_by := auth.uid();
  else
    new.goal_id := old.goal_id; new.added_by := old.added_by;
    if new.photo is not distinct from old.photo then
      new.photo_by := old.photo_by; new.photo_at := old.photo_at;
      return new;
    end if;
  end if;
  if new.photo is null then
    new.photo_by := null; new.photo_at := null;
    return new;
  end if;
  if new.photo !~ '^data:image/' and new.photo !~ ('^(hd|sb):' || auth.uid()::text || '/') then
    raise exception 'photo refusée' using errcode = '42501';
  end if;
  new.photo_by := auth.uid(); new.photo_at := now();
  return new;
end $$;

drop trigger if exists duo_games_stamp on public.duo_games;
create trigger duo_games_stamp before insert or update on public.duo_games
  for each row execute function public.duo_games_stamp();

-- ─── Photos de secours dans Supabase (« sb: ») : lisibles aussi par l'autre personne ─────────
-- Même fonction que dans photos_storage.sql, avec duo_games en plus.
create or replace function public.can_read_photo(p text) returns boolean
  language plpgsql stable security definer set search_path = public as $$
declare
  ref text := 'sb:' || p;
begin
  if split_part(p, '/', 1) = auth.uid()::text then return true; end if;
  begin
    if exists (select 1 from public.timeline_moments m where m.photo = ref and (m.user_id = auth.uid() or auth.uid() = any(m.shared_with))) then return true; end if;
  exception when undefined_table or undefined_column then null; end;
  begin
    if exists (select 1 from public.trips t where t.cover = ref and public.can_access_trip(t.id)) then return true; end if;
    if exists (select 1 from public.trip_items i where ref = any(i.photos) and public.can_access_trip(i.trip_id)) then return true; end if;
  exception when undefined_table or undefined_column or undefined_function then null; end;
  if exists (select 1 from public.duo_games d where d.photo = ref and public.can_access_duo(d.goal_id)) then return true; end if;
  return false;
end $$;

revoke all on function public.leave_duo_goal(uuid), public.can_access_duo(uuid) from public, anon;
grant execute on function public.leave_duo_goal(uuid), public.can_access_duo(uuid) to authenticated;
grant select, insert, update, delete on public.duo_games to authenticated;

notify pgrst, 'reload schema';
