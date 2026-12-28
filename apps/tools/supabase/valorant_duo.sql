-- Challenge Valorant à deux : une deuxième personne dans l'objectif, avec son compte Riot et ses parties.
-- Elle a un compte Haderos (goals.partner_id), ou elle est ajoutée avec son seul tag Riot (config.duo.guest).
-- À exécuter une fois dans Supabase → SQL Editor, puis redéployer la fonction valorant-sync. Sans risque à relancer
-- (à relancer si tu l'as lancé avant le 28 décembre 2026 : ajout par tag Riot).
-- Prérequis : goals_migration.sql et ranked_games.sql. Le reste (import automatique, armes) est ajouté ici s'il manque. Aucune partie existante n'est touchée.
--
-- Le compte de la 2e personne est dans goals.config.duo = { user_id, riot_name, riot_tag, region, start, live, last_sync }.
-- Le créateur garde le sien à la racine de config, comme avant. Le rang visé (config.target) est commun.

begin;

-- ─── Import automatique des parties, si ranked_games_riot_sync.sql et ranked_games_details.sql n'ont pas été lancés ───
alter table public.ranked_games add column if not exists match_id text;
alter table public.ranked_games add column if not exists source text not null default 'manual'; -- manual | riot
alter table public.ranked_games add column if not exists details jsonb;
alter table public.ranked_games alter column comment drop not null;
alter table public.ranked_games alter column tier drop not null;
alter table public.ranked_games alter column lp drop not null;
alter table public.ranked_games drop constraint if exists ranked_games_comment_check;
alter table public.ranked_games drop constraint if exists ranked_games_review_required;
alter table public.ranked_games add constraint ranked_games_review_required
  check (match_id is not null or length(btrim(coalesce(comment, ''))) > 0);

-- ─── La deuxième personne (déjà fait si duo_goal.sql a été lancé) ────────────
alter table public.goals add column if not exists partner_id uuid references auth.users(id) on delete set null;
create index if not exists goals_partner_idx on public.goals (partner_id) where partner_id is not null;

drop policy if exists goals_partner_select on public.goals;
create policy goals_partner_select on public.goals
  for select using (auth.uid() = partner_id);

-- Parties d'une personne sans compte Haderos : rangées chez le créateur, avec guest = true
alter table public.ranked_games add column if not exists guest boolean not null default false;

-- Ajouter quelqu'un (créateur), ou arrêter avec p_partner = null (créateur ou 2e personne)
create or replace function public.set_valorant_partner(p_goal uuid, p_partner uuid) returns boolean
  language plpgsql security definer set search_path = public as $$
begin
  if p_partner = auth.uid() then return false; end if;
  update public.goals
    set partner_id = p_partner,
        config = case when p_partner is not distinct from partner_id then config else config - 'duo' end
    where id = p_goal and kind = 'valorant_challenge'
      and (user_id = auth.uid() or (partner_id = auth.uid() and p_partner is null));
  if not found then return false; end if;
  -- Un compte Haderos remplace la personne ajoutée par tag
  if p_partner is not null then delete from public.ranked_games where goal_id = p_goal and guest; end if;
  return true;
end $$;

-- Compte Riot et rang de départ de la 2e personne : l'une ou l'autre peut les remplir
create or replace function public.set_valorant_duo_account(p_goal uuid, p_account jsonb) returns boolean
  language plpgsql security definer set search_path = public as $$
declare
  g public.goals;
  old jsonb;
  acc jsonb;
begin
  select * into g from public.goals
    where id = p_goal and kind = 'valorant_challenge' and partner_id is not null and auth.uid() in (user_id, partner_id)
    for update;
  if g.id is null then return false; end if;
  old := coalesce(g.config->'duo', '{}'::jsonb);
  acc := jsonb_build_object(
    'user_id', g.partner_id,
    'riot_name', left(btrim(coalesce(p_account->>'riot_name', '')), 40),
    'riot_tag', left(btrim(coalesce(p_account->>'riot_tag', '')), 10),
    'region', left(coalesce(p_account->>'region', 'eu'), 10),
    'start', p_account->'start');
  if lower(coalesce(old->>'riot_name', '')) = lower(acc->>'riot_name') and lower(coalesce(old->>'riot_tag', '')) = lower(acc->>'riot_tag') then
    acc := old || acc; -- même compte : le rang lu par la synchro reste
  else
    -- Autre compte : les parties importées de l'ancien partent, sauf celles qui ont une review
    delete from public.ranked_games
      where goal_id = g.id and user_id = g.partner_id and match_id is not null and btrim(coalesce(comment, '')) = '';
  end if;
  update public.goals set config = jsonb_set(config, '{duo}', acc) where id = g.id;
  return true;
end $$;

-- Personne sans compte Haderos : son seul tag Riot, rempli par le créateur. p_account = null la retire.
create or replace function public.set_valorant_guest(p_goal uuid, p_account jsonb) returns boolean
  language plpgsql security definer set search_path = public as $$
declare
  g public.goals;
  old jsonb;
  acc jsonb;
begin
  select * into g from public.goals
    where id = p_goal and kind = 'valorant_challenge' and partner_id is null and user_id = auth.uid()
    for update;
  if g.id is null then return false; end if;
  old := coalesce(g.config->'duo', '{}'::jsonb);
  if p_account is null then
    delete from public.ranked_games where goal_id = g.id and guest;
    update public.goals set config = config - 'duo' where id = g.id;
    return true;
  end if;
  acc := jsonb_build_object(
    'guest', true,
    'riot_name', left(btrim(coalesce(p_account->>'riot_name', '')), 40),
    'riot_tag', left(btrim(coalesce(p_account->>'riot_tag', '')), 10),
    'region', left(coalesce(p_account->>'region', 'eu'), 10));
  if acc->>'riot_name' = '' or acc->>'riot_tag' = '' then return false; end if;
  if lower(coalesce(old->>'riot_name', '')) = lower(acc->>'riot_name') and lower(coalesce(old->>'riot_tag', '')) = lower(acc->>'riot_tag') then
    acc := old || acc;
  else
    delete from public.ranked_games where goal_id = g.id and guest;
  end if;
  update public.goals set config = jsonb_set(config, '{duo}', acc) where id = g.id;
  return true;
end $$;

-- ─── Les parties ─────────────────────────────────────────────────────────────
-- Une partie jouée ensemble existe deux fois : une ligne par personne
drop index if exists public.ranked_games_match_uidx;
drop index if exists public.ranked_games_person_match_uidx;
create unique index ranked_games_person_match_uidx
  on public.ranked_games (goal_id, user_id, guest, match_id) where match_id is not null;

-- Chacun lit les parties des deux, et ne modifie que les siennes (ranked_games_own_all)
drop policy if exists ranked_games_duo_select on public.ranked_games;
create policy ranked_games_duo_select on public.ranked_games
  for select using (exists (
    select 1 from public.goals g
    where g.id = goal_id and auth.uid() in (g.user_id, g.partner_id) and ranked_games.user_id in (g.user_id, g.partner_id)
  ));

-- On n'ajoute de partie que dans un objectif dont on fait partie. Celles de la 2e personne importées de Riot
-- viennent seulement de la fonction valorant-sync à jour (l'ancienne lui donnerait les parties du créateur).
drop policy if exists ranked_games_insert_member on public.ranked_games;
create policy ranked_games_insert_member on public.ranked_games
  as restrictive for insert with check (exists (
    select 1 from public.goals g
    where g.id = goal_id and (g.user_id = auth.uid() or (g.partner_id = auth.uid() and match_id is null))
  ));

revoke all on function public.set_valorant_partner(uuid, uuid), public.set_valorant_duo_account(uuid, jsonb), public.set_valorant_guest(uuid, jsonb) from public, anon;
grant execute on function public.set_valorant_partner(uuid, uuid), public.set_valorant_duo_account(uuid, jsonb), public.set_valorant_guest(uuid, jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
