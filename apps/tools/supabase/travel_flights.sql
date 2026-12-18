-- Voyage : vols (avec escales) et dates de chaque pays
-- À exécuter une fois dans Supabase → SQL Editor (après travel_migration.sql).

-- [{ label: 'aller'|'retour'|'autre', segments: [{ from, to, date, dep, arr_date, arr, number, airline }] }]
alter table public.trips add column if not exists flights jsonb not null default '[]';
-- { "PT": { "start": "2026-12-15", "end": "2026-12-18" }, "ES": { … } }
alter table public.trips add column if not exists country_dates jsonb not null default '{}';
