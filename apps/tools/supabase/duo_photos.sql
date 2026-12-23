-- Play Together : plusieurs photos par jeu, chacune avec son tampon (qui l'a ajoutée).
-- À exécuter dans Supabase → SQL Editor, après duo_goal.sql. Sans risque à relancer.
-- 2026-12-23 (soir) : la date d'une photo est modifiable → à relancer si une version d'avant a déjà été lancée.
-- Les photos déjà dans l'album sont reprises, avec leur tampon et leur date.

create table if not exists public.duo_photos (
  id        uuid primary key default gen_random_uuid(),
  game_id   uuid not null references public.duo_games(id) on delete cascade,
  photo     text not null,                                         -- « hd:… » (voir lib/photos.jsx)
  photo_by  uuid references auth.users(id) on delete set null,      -- le tampon
  photo_at  timestamptz not null default now(),
  unique (game_id, photo)
);
create index if not exists duo_photos_photo_idx on public.duo_photos (photo);

alter table public.duo_photos enable row level security;

create or replace function public.can_access_duo_game(g uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.duo_games where id = g and public.can_access_duo(goal_id))
$$;

-- Les deux personnes voient, ajoutent et retirent des photos
drop policy if exists duo_photos_all on public.duo_photos;
create policy duo_photos_all on public.duo_photos
  for all using (public.can_access_duo_game(game_id)) with check (public.can_access_duo_game(game_id));

-- Le tampon est posé par la base : la personne connectée, et seulement avec une photo à elle.
create or replace function public.duo_photos_stamp() returns trigger
  language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;  -- reprise ci-dessous et entretien depuis Supabase
  if tg_op = 'INSERT' then
    new.photo_by := auth.uid(); new.photo_at := now();
  else
    -- changements possibles : la date (les deux personnes), et déplacer le fichier de SA photo
    new.game_id := old.game_id; new.photo_by := old.photo_by;
    if new.photo is distinct from old.photo and old.photo_by is distinct from auth.uid() then
      raise exception 'photo refusée' using errcode = '42501';
    end if;
  end if;
  if (tg_op = 'INSERT' or new.photo is distinct from old.photo)
     and new.photo !~ '^data:image/' and new.photo !~ ('^(hd|sb):' || auth.uid()::text || '/') then
    raise exception 'photo refusée' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists duo_photos_stamp on public.duo_photos;
create trigger duo_photos_stamp before insert or update on public.duo_photos
  for each row execute function public.duo_photos_stamp();

-- ─── Reprise des photos existantes (une par jeu jusqu'ici, dans duo_games.photo) ─────────────
insert into public.duo_photos (game_id, photo, photo_by, photo_at)
  select id, photo, photo_by, coalesce(photo_at, created_at) from public.duo_games where photo is not null
  on conflict (game_id, photo) do nothing;
update public.duo_games set photo = null, photo_by = null, photo_at = null where photo is not null;

-- ─── Photos de secours dans Supabase (« sb: ») ───────────────────────────────
-- Même fonction que dans duo_goal.sql, avec duo_photos en plus.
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
  if exists (select 1 from public.duo_photos d where d.photo = ref and public.can_access_duo_game(d.game_id)) then return true; end if;
  return false;
end $$;

revoke all on function public.can_access_duo_game(uuid) from public, anon;
grant execute on function public.can_access_duo_game(uuid) to authenticated;
grant select, insert, update, delete on public.duo_photos to authenticated;

notify pgrst, 'reload schema';
