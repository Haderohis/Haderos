-- Objectif Master TFT : set de chaque partie + champions joués (import Riot)
-- À lancer dans Supabase → SQL Editor, puis redéployer la fonction tft-sync.

alter table public.tft_games add column if not exists set_number int;
alter table public.tft_games add column if not exists units jsonb;  -- [{ id: 'TFT16_Jinx', tier: 2, rarity: 4, items: [...] }]

-- Un seul objectif par type et par personne, sauf les objectifs à deux (voir duo_plusieurs.sql) (ignoré si des doublons existent déjà)
do $$
begin
  if not exists (
    select 1 from public.goals where not archived and kind <> 'duo_games' group by user_id, kind having count(*) > 1
  ) then
    create unique index if not exists goals_one_per_kind on public.goals (user_id, kind) where not archived and kind <> 'duo_games';
  end if;
end $$;
