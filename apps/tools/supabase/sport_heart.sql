-- Temps des séances de sport et fréquence cardiaque (Google Fitbit).
-- À exécuter une fois dans Supabase → SQL Editor, avec la dernière version de fitbit-sync. Sans risque à relancer.

-- Chrono d'une séance : début au toucher de « Commencer une séance », fin à la dernière série ou à « Terminer ».
ALTER TABLE sport_sessions ADD COLUMN IF NOT EXISTS started_at timestamptz NULL;
ALTER TABLE sport_sessions ADD COLUMN IF NOT EXISTS ended_at   timestamptz NULL;
-- Pouls pendant la séance, écrit par fitbit-sync : { avg, max, min, step, bpm: [128, null, …] } (un point toutes les `step` secondes)
ALTER TABLE sport_sessions ADD COLUMN IF NOT EXISTS hr jsonb NULL;

-- Fréquence cardiaque au repos du jour (bpm), calculée par Google
ALTER TABLE health_logs ADD COLUMN IF NOT EXISTS resting_hr int NULL;

-- La personne a-t-elle autorisé la fréquence cardiaque ? (null = pas encore essayé)
ALTER TABLE fitbit_accounts ADD COLUMN IF NOT EXISTS heart boolean NULL;

-- Pouls des dernières 24 h et heure de la dernière mesure reçue de Google (remplacé à chaque synchro)
ALTER TABLE fitbit_accounts ADD COLUMN IF NOT EXISTS latest jsonb NULL;
