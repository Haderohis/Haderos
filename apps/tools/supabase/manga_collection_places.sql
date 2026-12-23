-- Collection : emplacement de chaque série sur le mur d'étagères.
-- À lancer une fois dans Supabase → SQL Editor. Peut être relancé sans risque.

-- Cases du mur où la série est rangée (identifiants de src/lib/shelves.js)
ALTER TABLE manga_collection ADD COLUMN IF NOT EXISTS places text[] NOT NULL DEFAULT '{}';

-- Range une série : même mur pour les deux personnes qui partagent la collection, donc la place
-- est écrite sur ma ligne et sur celle des personnes qui me partagent la leur. Rien d'autre n'est modifiable.
CREATE OR REPLACE FUNCTION set_collection_places(p_mal_id bigint, p_places text[])
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR coalesce(array_length(p_places, 1), 0) > 50 THEN RETURN false; END IF;
  UPDATE manga_collection m SET places = coalesce(p_places, '{}')
    WHERE m.mal_id = p_mal_id
      AND (m.user_id = auth.uid() OR EXISTS (
        SELECT 1 FROM collection_shares s
        WHERE s.owner_id = m.user_id AND s.shared_with_id = auth.uid() AND s.status = 'accepted'));
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION set_collection_places(bigint, text[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION set_collection_places(bigint, text[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
