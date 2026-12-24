-- Collection : une pochette modifiée change pour toutes les personnes qui partagent la collection.
-- À lancer une fois dans Supabase → SQL Editor. Peut être relancé sans risque.

-- Écrit la pochette sur ma ligne et sur celle des personnes qui me partagent leur collection.
-- Rien d'autre n'est modifiable. p_cover null = retirer la pochette.
CREATE OR REPLACE FUNCTION set_collection_cover(p_mal_id bigint, p_cover text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  -- Une adresse https ou une petite image (200×280 en base64), rien d'autre
  IF p_cover IS NOT NULL AND (length(p_cover) > 300000 OR p_cover !~ '^(https://|data:image/)') THEN RETURN false; END IF;
  UPDATE manga_collection m SET cover_url = p_cover
    WHERE m.mal_id = p_mal_id
      AND (m.user_id = auth.uid() OR EXISTS (
        SELECT 1 FROM collection_shares s
        WHERE s.owner_id = m.user_id AND s.shared_with_id = auth.uid() AND s.status = 'accepted'));
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION set_collection_cover(bigint, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION set_collection_cover(bigint, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
