-- Anniversaires du calendrier (récurrence annuelle).
-- Jour + mois obligatoires, année de naissance optionnelle (pour afficher l'âge).
-- Visibles par le propriétaire et par les personnes avec qui il partage son calendrier (comme calendar_events).

CREATE TABLE IF NOT EXISTS calendar_birthdays (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        text NOT NULL,
  day         smallint NOT NULL CHECK (day BETWEEN 1 AND 31),
  month       smallint NOT NULL CHECK (month BETWEEN 1 AND 12),
  birth_year  smallint,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS calendar_birthdays_user_month ON calendar_birthdays (user_id, month);

ALTER TABLE calendar_birthdays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_all" ON calendar_birthdays;
CREATE POLICY "owner_all" ON calendar_birthdays
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "shared_read" ON calendar_birthdays;
CREATE POLICY "shared_read" ON calendar_birthdays
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM calendar_shares
      WHERE owner_id = calendar_birthdays.user_id
        AND shared_with_id = auth.uid()
        AND status = 'accepted'
    )
  );
