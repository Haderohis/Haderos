-- À lancer si health_logs_migration.sql a déjà été exécuté avant ces ajouts.
-- Sans risque à relancer (IF NOT EXISTS).
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS is_recovery boolean NOT NULL DEFAULT false;
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS muscle_kg numeric(5,2) NULL CHECK (muscle_kg > 0);
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS fat_kg    numeric(5,2) NULL CHECK (fat_kg >= 0);
ALTER TABLE health_logs DROP COLUMN IF EXISTS fat_pct; -- ancienne version en %, remplacée par fat_kg
