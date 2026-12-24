-- Collection : cocher ou retirer un tome pour la personne avec qui la collection est partagée.
-- À lancer une fois dans Supabase → SQL Editor. Peut être relancé sans risque.

-- Déjà ajoutée par manga_collection_places.sql ; répétée ici pour ne pas dépendre de l'ordre
ALTER TABLE manga_collection ADD COLUMN IF NOT EXISTS places text[] NOT NULL DEFAULT '{}';

-- Seulement chez une personne qui me partage sa collection, et un seul tome à la fois.
-- Si elle n'a pas encore la série, elle est créée chez elle d'après la mienne.
-- Renvoie l'id de sa ligne, ou null si rien n'a été enregistré.
CREATE OR REPLACE FUNCTION set_partner_volume(p_person uuid, p_mal_id bigint, p_volume int, p_owned boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR p_owned IS NULL OR p_volume IS NULL OR p_volume NOT BETWEEN 1 AND 5000 THEN RETURN null; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM collection_shares s
    WHERE s.owner_id = p_person AND s.shared_with_id = auth.uid() AND s.status = 'accepted'
  ) THEN RETURN null; END IF;

  IF p_owned THEN
    INSERT INTO manga_collection (user_id, mal_id, title, total_volumes, owned_volumes, cover_url, ongoing, category, places)
      SELECT p_person, m.mal_id, m.title, m.total_volumes, '{}', m.cover_url, m.ongoing, m.category, m.places
      FROM manga_collection m WHERE m.user_id = auth.uid() AND m.mal_id = p_mal_id
      ON CONFLICT (user_id, mal_id) DO NOTHING;
  END IF;

  UPDATE manga_collection m
    SET owned_volumes = CASE WHEN p_owned
      THEN ARRAY(SELECT DISTINCT v FROM unnest(m.owned_volumes || p_volume) v ORDER BY v)
      ELSE array_remove(m.owned_volumes, p_volume) END
    WHERE m.user_id = p_person AND m.mal_id = p_mal_id
    RETURNING m.id INTO v_id;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION set_partner_volume(uuid, bigint, int, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION set_partner_volume(uuid, bigint, int, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
