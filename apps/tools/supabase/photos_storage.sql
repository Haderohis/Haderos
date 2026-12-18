-- Photos : stockage de fichiers privé au lieu de la base (+ jauge « Stockage » dans Paramètres)
-- À exécuter une fois dans Supabase → SQL Editor. Sans risque à relancer.
--
-- Avant : les photos (Timeline, Voyage) étaient du texte base64 dans les tables → elles remplissaient
-- la base (500 Mo sur l'offre gratuite). Maintenant : un fichier JPEG dans le bucket privé « photos »
-- (1 Go à part), et la table garde juste une référence « sb:<chemin> ».
--
-- Sécurité :
--  * bucket PRIVÉ : une photo ne s'ouvre qu'avec un lien signé (1 h), délivré à un utilisateur connecté qui a le droit de la voir ;
--  * chemin = <id de la personne qui l'ajoute>/<identifiant aléatoire>.jpg ;
--  * ajout / suppression : seulement dans son propre dossier ;
--  * lecture : ses propres photos, et celles d'un moment, d'un voyage ou d'un élément de voyage qu'on a le droit de voir.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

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
  return false;
end $$;

drop policy if exists photos_select on storage.objects;
create policy photos_select on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.can_read_photo(name));

drop policy if exists photos_insert on storage.objects;
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and split_part(name, '/', 1) = auth.uid()::text);

drop policy if exists photos_delete on storage.objects;
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and split_part(name, '/', 1) = auth.uid()::text);

-- Jauge de Paramètres : taille de la base, des fichiers, et des photos encore en base64 (les miennes)
create or replace function public.app_storage_usage() returns json
  language plpgsql stable security definer set search_path = public, storage as $$
declare
  inline bigint := 0;
  n int := 0;
  x bigint; c int;
begin
  begin
    select coalesce(sum(length(photo)), 0), count(*) into x, c from public.timeline_moments where user_id = auth.uid() and photo like 'data:%';
    inline := inline + x; n := n + c;
  exception when undefined_table or undefined_column then null; end;
  begin
    select coalesce(sum(length(cover)), 0), count(*) into x, c from public.trips where user_id = auth.uid() and cover like 'data:%';
    inline := inline + x; n := n + c;
    select coalesce(sum(length(p)), 0), count(*) into x, c from public.trip_items, unnest(photos) p where user_id = auth.uid() and p like 'data:%';
    inline := inline + x; n := n + c;
  exception when undefined_table or undefined_column then null; end;
  return json_build_object(
    'db_bytes', pg_database_size(current_database()),
    'photos_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'photos'),
    'docs_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'trip-docs'),
    'files_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects),
    'my_photos_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'photos' and split_part(name, '/', 1) = auth.uid()::text),
    'inline_bytes', inline,
    'inline_count', n
  );
end $$;

grant execute on function public.app_storage_usage() to authenticated;
