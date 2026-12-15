-- Accueil : suivi quotidien du sommeil et du poids (une ligne par jour et par personne)
-- À exécuter une fois dans Supabase → SQL Editor.
CREATE TABLE IF NOT EXISTS health_logs (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  log_date      date        NOT NULL,           -- jour du réveil pour le sommeil
  bed_time      time        NULL,               -- heure de coucher (la veille au soir ou après minuit)
  wake_time     time        NULL,               -- heure de lever
  sleep_minutes int         NULL CHECK (sleep_minutes BETWEEN 0 AND 1440),
  weight_kg     numeric(5,2) NULL CHECK (weight_kg > 0),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, log_date)
);

ALTER TABLE health_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_all" ON health_logs;
CREATE POLICY "own_all" ON health_logs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS health_logs_user_date ON health_logs (user_id, log_date DESC);

-- Jour de récupération déclaré depuis l'accueil (ne casse pas le streak sport)
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS is_recovery boolean NOT NULL DEFAULT false;

-- Composition corporelle saisie avec la pesée
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS muscle_kg numeric(5,2) NULL CHECK (muscle_kg > 0);
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS fat_kg    numeric(5,2) NULL CHECK (fat_kg >= 0);
ALTER TABLE health_logs DROP COLUMN IF EXISTS fat_pct; -- ancienne version en %, remplacée par fat_kg
