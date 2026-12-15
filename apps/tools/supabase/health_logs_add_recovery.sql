-- À lancer seulement si health_logs_migration.sql a déjà été exécuté avant l'ajout de cette colonne.
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS is_recovery boolean NOT NULL DEFAULT false;
