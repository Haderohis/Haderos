-- Emplacement d'une série sur le mur d'étagères : identifiants des cases (src/lib/shelves.js)
ALTER TABLE manga_collection ADD COLUMN IF NOT EXISTS places text[] NOT NULL DEFAULT '{}';
