import { useState } from 'react'
import BottomSheet from './BottomSheet'
import Cover from './Cover'
import { TextField } from './FormFields'
import { useMangaSearch } from '../hooks/useMangaSearch'
import { useComicsSearch } from '../hooks/useComicsSearch'
import { resizeImage } from '../lib/coverImage'

/** Changer la pochette d'une série, pour tous ceux qui partagent la collection : une image de l'appareil, ou une pochette trouvée par la recherche. */
export default function CoverSheet({ title, url, category, partnerName, onSave, onClose }) {
  const isComics = category === 'Comics'
  const [picked, setPicked] = useState(url ?? null)
  const [query, setQuery] = useState(title)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const mangaSearch = useMangaSearch(isComics ? '' : query)
  const comicsSearch = useComicsSearch(isComics ? query : '')
  const { results, loading, error: searchError } = isComics ? comicsSearch : mangaSearch
  const covers = results.filter(r => r.cover_url)

  const pick = (next) => { setPicked(next); setError(null) }

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = '' // pour pouvoir reprendre le même fichier
    if (!file) return
    try {
      pick(await resizeImage(file))
    } catch {
      setError('Cette image ne peut pas être lue. Essaie avec un JPEG ou un PNG.')
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    const ok = await onSave(picked)
    setSaving(false)
    if (ok === true) onClose()
    else if (ok === 'mine') setError(`Pochette changée pour toi, mais pas encore pour ${partnerName} : il manque une étape dans Supabase.`)
    else setError('Pochette non enregistrée. Vérifie ta connexion et réessaie.')
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[17px] tracking-tight font-semibold text-dark">Modifier la pochette</h2>

      <div className="flex items-center gap-4">
        <Cover url={picked} title={title} className="w-[90px] h-[126px] rounded-[14px] text-[32px]" />
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <label className="h-11 px-4 rounded-full bg-surface border border-line text-[13px] font-medium text-dark flex items-center justify-center cursor-pointer focus-within:border-line-strong">
            Choisir une image
            <input type="file" accept="image/*" className="sr-only" onChange={handleFile} />
          </label>
          {picked && (
            <button onClick={() => pick(null)} className="h-11 px-4 rounded-full text-[13px] font-medium text-muted">
              Retirer la pochette
            </button>
          )}
        </div>
      </div>

      <TextField
        label="Ou chercher une pochette"
        placeholder="Titre de la série"
        value={query}
        onChange={e => setQuery(e.target.value)}
      />
      {/* Hauteur gardée pendant la recherche, pour que la fenêtre ne saute pas */}
      <div className="min-h-[120px]">
        {loading ? (
          <p className="text-[13px] text-muted text-center py-2">Recherche...</p>
        ) : searchError ? (
          <p className="text-[12px] text-danger">La recherche ne répond pas. Tu peux choisir une image de ton appareil.</p>
        ) : covers.length > 0 ? (
          <div className="grid grid-cols-4 gap-2">
            {covers.map(r => (
              <button
                key={r.mal_id}
                onClick={() => pick(r.cover_url)}
                aria-label={`Pochette de ${r.title}`}
                aria-pressed={picked === r.cover_url}
                className={`rounded-[12px] p-0.5 border-2 transition-colors ${picked === r.cover_url ? 'border-primary' : 'border-transparent'}`}
              >
                <Cover url={r.cover_url} title={r.title} className="w-full aspect-[5/7] rounded-[9px]" />
              </button>
            ))}
          </div>
        ) : query.trim() ? (
          <p className="text-[13px] text-muted text-center py-2">Aucune pochette trouvée</p>
        ) : null}
      </div>

      {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
      <button
        onClick={handleSave}
        disabled={saving || picked === (url ?? null)}
        className="h-12 w-full bg-primary text-on-primary font-semibold rounded-full disabled:opacity-40"
      >
        {saving ? 'Enregistrement...' : 'Enregistrer'}
      </button>
    </BottomSheet>
  )
}
