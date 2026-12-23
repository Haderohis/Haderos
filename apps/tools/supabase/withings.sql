-- Balance Withings : accès de chaque personne à son compte Withings (fonction « withings-sync »).
-- À exécuter une fois dans Supabase → SQL Editor. Sans risque à relancer.
-- RLS activé SANS aucune policy : ces jetons ne sont lisibles ni par l'app ni par un navigateur,
-- seulement par la fonction (clé service_role).
CREATE TABLE IF NOT EXISTS withings_accounts (
  user_id       uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token  text        NOT NULL,
  refresh_token text        NOT NULL,
  expires_at    timestamptz NOT NULL,
  last_update   bigint      NULL,   -- « updatetime » Withings : on ne redemande que les mesures d'après
  last_sync     timestamptz NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE withings_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON withings_accounts FROM anon, authenticated;
GRANT ALL ON withings_accounts TO service_role;
