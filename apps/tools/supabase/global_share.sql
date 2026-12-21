-- Partage global (Paramètres → Partage) + mot du jour sur l'accueil.
-- À lancer une fois dans Supabase → SQL Editor. Peut être relancé sans risque.
-- Prérequis : calendar_shares et collection_shares (déjà en place).

-- ─── Partage global : une ligne par paire de personnes ───────────────────────
CREATE TABLE IF NOT EXISTS global_shares (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shared_with_id uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status         text        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (owner_id <> shared_with_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS global_shares_pair
  ON global_shares (least(owner_id, shared_with_id), greatest(owner_id, shared_with_id));

ALTER TABLE global_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members_select" ON global_shares;
CREATE POLICY "members_select" ON global_shares
  FOR SELECT USING (auth.uid() IN (owner_id, shared_with_id));

-- On ne peut créer qu'une invitation en attente ; l'acceptation passe par accept_global_share().
DROP POLICY IF EXISTS "owner_invite" ON global_shares;
CREATE POLICY "owner_invite" ON global_shares
  FOR INSERT WITH CHECK (auth.uid() = owner_id AND status = 'pending');

-- Accepter : ouvre l'agenda et la collection dans les deux sens.
CREATE OR REPLACE FUNCTION accept_global_share(p_share uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s global_shares;
BEGIN
  UPDATE global_shares SET status = 'accepted'
    WHERE id = p_share AND shared_with_id = auth.uid() AND status = 'pending'
    RETURNING * INTO s;
  IF s.id IS NULL THEN RETURN false; END IF;

  INSERT INTO calendar_shares (owner_id, shared_with_id, status)
    VALUES (s.owner_id, s.shared_with_id, 'accepted'), (s.shared_with_id, s.owner_id, 'accepted')
    ON CONFLICT (owner_id, shared_with_id) DO UPDATE SET status = 'accepted';
  INSERT INTO collection_shares (owner_id, shared_with_id, status)
    VALUES (s.owner_id, s.shared_with_id, 'accepted'), (s.shared_with_id, s.owner_id, 'accepted')
    ON CONFLICT (owner_id, shared_with_id) DO UPDATE SET status = 'accepted';
  RETURN true;
END $$;

-- ─── Mot du jour : un par personne, par destinataire et par jour ─────────────
CREATE TABLE IF NOT EXISTS daily_messages (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  from_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_id      uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day        date        NOT NULL,
  body       text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 160),
  visual     text        NOT NULL DEFAULT 'aurore',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (from_id, to_id, day)
);
CREATE INDEX IF NOT EXISTS daily_messages_to_day ON daily_messages (to_id, day);

ALTER TABLE daily_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members_select" ON daily_messages;
CREATE POLICY "members_select" ON daily_messages
  FOR SELECT USING (auth.uid() IN (from_id, to_id));

-- Écrire seulement à quelqu'un qui a accepté le partage global
DROP POLICY IF EXISTS "author_insert" ON daily_messages;
CREATE POLICY "author_insert" ON daily_messages
  FOR INSERT WITH CHECK (
    auth.uid() = from_id
    AND EXISTS (
      SELECT 1 FROM global_shares g
      WHERE g.status = 'accepted'
        AND ((g.owner_id = from_id AND g.shared_with_id = to_id)
          OR (g.owner_id = to_id AND g.shared_with_id = from_id))
    )
  );

DROP POLICY IF EXISTS "author_update" ON daily_messages;
CREATE POLICY "author_update" ON daily_messages
  FOR UPDATE USING (auth.uid() = from_id)
  WITH CHECK (
    auth.uid() = from_id
    AND EXISTS (
      SELECT 1 FROM global_shares g
      WHERE g.status = 'accepted'
        AND ((g.owner_id = from_id AND g.shared_with_id = to_id)
          OR (g.owner_id = to_id AND g.shared_with_id = from_id))
    )
  );

DROP POLICY IF EXISTS "members_delete" ON daily_messages;
CREATE POLICY "members_delete" ON daily_messages
  FOR DELETE USING (auth.uid() IN (from_id, to_id));

-- Arrêter (ou refuser / annuler une invitation). Un partage accepté coupe aussi l'agenda,
-- la collection et les mots du jour ; une simple invitation ne touche à rien d'autre.
CREATE OR REPLACE FUNCTION stop_global_share(p_share uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s global_shares;
BEGIN
  DELETE FROM global_shares
    WHERE id = p_share AND auth.uid() IN (owner_id, shared_with_id)
    RETURNING * INTO s;
  IF s.id IS NULL THEN RETURN false; END IF;
  IF s.status = 'accepted' THEN
    DELETE FROM calendar_shares
      WHERE (owner_id, shared_with_id) IN ((s.owner_id, s.shared_with_id), (s.shared_with_id, s.owner_id));
    DELETE FROM collection_shares
      WHERE (owner_id, shared_with_id) IN ((s.owner_id, s.shared_with_id), (s.shared_with_id, s.owner_id));
    DELETE FROM daily_messages
      WHERE (from_id, to_id) IN ((s.owner_id, s.shared_with_id), (s.shared_with_id, s.owner_id));
  END IF;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION accept_global_share(uuid), stop_global_share(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION accept_global_share(uuid), stop_global_share(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
