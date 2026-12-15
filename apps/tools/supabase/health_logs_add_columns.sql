-- À lancer si health_logs_migration.sql a déjà été exécuté avant ces ajouts.
-- Sans risque à relancer (IF NOT EXISTS).
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS is_recovery boolean NOT NULL DEFAULT false;
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS muscle_kg numeric(5,2) NULL CHECK (muscle_kg > 0);
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS fat_pct   numeric(4,1) NULL CHECK (fat_pct >= 0 AND fat_pct <= 100);
