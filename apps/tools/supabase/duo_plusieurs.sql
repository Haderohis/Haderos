-- « Play Together » : plusieurs objectifs, un avec chaque personne.
-- À exécuter une fois dans Supabase → SQL Editor. Sans risque à relancer.
-- Prérequis : duo_goal.sql. Rien n'est effacé, les albums existants ne changent pas.

begin;

-- Toujours un seul objectif par type, sauf pour les objectifs à deux
drop index if exists public.goals_one_per_kind;
do $$
begin
  if not exists (
    select 1 from public.goals where not archived and kind <> 'duo_games' group by user_id, kind having count(*) > 1
  ) then
    create unique index goals_one_per_kind on public.goals (user_id, kind) where not archived and kind <> 'duo_games';
  end if;
end $$;

-- Un seul album créé avec la même personne
create unique index if not exists goals_one_duo_per_partner on public.goals (user_id, partner_id) where not archived and kind = 'duo_games';

commit;
