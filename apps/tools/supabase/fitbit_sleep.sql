-- Google Fitbit : détail de chaque nuit (phases, réveils). À lancer une fois, après fitbit.sql.
-- Sans risque à relancer. L'année passée est complétée toute seule à la synchro suivante.
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS sleep_detail jsonb NULL;
