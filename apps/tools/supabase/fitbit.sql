-- Google Fitbit : pas quotidiens et sommeil (fonction « fitbit-sync »).
-- À exécuter une fois dans Supabase → SQL Editor. Sans risque à relancer.

-- Pas du jour + durée de sommeil telle qu'importée : si sleep_minutes est différent de
-- fitbit_sleep_minutes, la nuit a été saisie ou corrigée à la main, et l'import n'y touche plus.
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS steps int NULL CHECK (steps >= 0);
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS fitbit_sleep_minutes int NULL;
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS sleep_detail jsonb NULL; -- phases et réveils (voir fitbit_sleep.sql)

-- Accès de chaque personne à son compte Google. RLS activé SANS aucune policy : ces jetons ne sont
-- lisibles ni par l'app ni par un navigateur, seulement par la fonction (clé service_role).
CREATE TABLE IF NOT EXISTS fitbit_accounts (
  user_id       uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token  text        NOT NULL,
  refresh_token text        NOT NULL,
  expires_at    timestamptz NOT NULL,
  last_sync     timestamptz NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE fitbit_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fitbit_accounts FROM anon, authenticated;
GRANT ALL ON fitbit_accounts TO service_role;
