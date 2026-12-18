-- Voyage : billets PDF des vols, stockés de façon privée
-- À exécuter une fois dans Supabase → SQL Editor (après travel_migration.sql).
--
-- Sécurité :
--  * bucket PRIVÉ (aucune URL publique) : un fichier ne s'ouvre qu'avec un lien signé valable 60 s,
--    que Supabase ne délivre qu'à un utilisateur connecté qui a le droit de voir le voyage ;
--  * chemin = <id du voyage>/<identifiant aléatoire>.pdf (aucun nom ni info perso dans le chemin) ;
--  * lecture : le créateur du voyage et les personnes avec qui il est partagé ;
--    ajout / suppression : le créateur du voyage seulement ;
--  * PDF uniquement, 10 Mo maximum.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-docs', 'trip-docs', false, 10485760, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];

create or replace function public.is_trip_owner(t uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trips where id = t and user_id = auth.uid())
$$;

-- Id du voyage = 1er dossier du chemin (renvoie null si ce n'est pas un uuid)
create or replace function public.trip_id_from_path(p text) returns uuid
  language plpgsql immutable as $$
begin
  return (split_part(p, '/', 1))::uuid;
exception when others then
  return null;
end $$;

drop policy if exists trip_docs_select on storage.objects;
create policy trip_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'trip-docs' and public.can_access_trip(public.trip_id_from_path(name)));

drop policy if exists trip_docs_insert on storage.objects;
create policy trip_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-docs' and public.is_trip_owner(public.trip_id_from_path(name)));

drop policy if exists trip_docs_delete on storage.objects;
create policy trip_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'trip-docs' and public.is_trip_owner(public.trip_id_from_path(name)));
