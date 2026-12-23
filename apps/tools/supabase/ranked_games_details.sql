-- Challenges LoL et Valorant : détails des parties pour l'écran « Plus de stats ».
-- À lancer dans Supabase → SQL Editor, puis redéployer lol-sync et valorant-sync. Idempotent.
-- LoL : { "items": [3031, 3006, …] } · Valorant : { "weapons": [{ "name": "Vandal", "kills": 12 }] }

alter table public.ranked_games add column if not exists details jsonb;
