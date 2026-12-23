import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import ContentSwap from '../components/ContentSwap'
import Pill from '../components/Pill'
import RevealText from '../components/RevealText'
import { useBackClose } from '../hooks/useBackClose'
import AnimatedNumber from '../components/AnimatedNumber'
import { scrollToTop } from '../lib/scroll'
import { PAGE_EXIT, reducedMotion } from '../lib/motion'
import EmptyState from '../components/EmptyState'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { keep, recall } from '../lib/remember'
import { useMangaSearch } from '../hooks/useMangaSearch'
import { useComicsSearch } from '../hooks/useComicsSearch'
import AppHeader from '../components/AppHeader'
import { useTheme } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import BottomSheet from '../components/BottomSheet'
import { TextField, FieldLabel } from '../components/FormFields'
import { FOND } from '../lib/visuels'

const CATEGORIES = ['Mangas', 'Comics']

function formatOwnedLabel(ownedArr, total) {
  const count = ownedArr.length
  if (total) return `${count} / ${total} tomes`
  return `${count} tome${count !== 1 ? 's' : ''}`
}

// ─── ConfirmSheet ─────────────────────────────────────────────────────────────
function ConfirmSheet({ title, message, confirmLabel = 'Supprimer', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  const handleConfirm = async () => {
    setBusy(true)
    await onConfirm()
    setBusy(false)
    onClose()
  }
  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[17px] tracking-tight font-semibold text-dark">{title}</h2>
      {message && <p className="text-[14px] text-muted leading-snug">{message}</p>}
      <div className="flex gap-3 mt-2">
        <button
          onClick={onClose}
          className="flex-1 h-12 bg-soft text-primary font-semibold rounded-full"
        >
          Annuler
        </button>
        <button
          onClick={handleConfirm}
          disabled={busy}
          className="flex-1 h-12 bg-danger-strong text-white font-semibold rounded-full disabled:opacity-40"
        >
          {confirmLabel}
        </button>
      </div>
    </BottomSheet>
  )
}

// ─── MangaCard ────────────────────────────────────────────────────────────────
function MangaCard({ item, onDelete, onUpdateOwned, onCreateOwned, onEdit, isCottagecore = false }) {
  const [open, setOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  useBackClose(open, () => setOpen(false))
  const [confirm, setConfirm] = useState(null) // { type: 'volume', n } | { type: 'series' }
  const [editTitle, setEditTitle] = useState(item.title)
  const [myOwned, setMyOwned] = useState(item.myOwned ?? [])
  const [ongoing, setOngoing] = useState(item.ongoing ?? true)
  const [displayMax, setDisplayMax] = useState(() => {
    const allOwned = [...(item.myOwned ?? []), ...(item.theirOwned ?? [])]
    const maxOwned = allOwned.length ? Math.max(...allOwned) : 0
    const base = item.total_volumes ?? maxOwned
    return item.ongoing ? Math.max(base, maxOwned + 5) : base
  })

  // Tomes présents dans la collection commune (les miens + ceux de la personne avec qui je partage)
  const ownedCount = new Set([...myOwned, ...(item.theirOwned ?? [])].filter(n => n <= displayMax)).size

  const handleEditSave = async () => {
    if (!editTitle.trim()) return
    await onEdit(item.myItemId, { title: editTitle.trim(), ongoing })
    setEditOpen(false)
  }

  const chipStyle = (n) => {
    const mine = myOwned.includes(n)
    const theirs = item.theirOwned.includes(n)
    if (mine && theirs) return 'vol-both'
    if (mine) return 'vol-mine'
    if (theirs) return 'bg-shared text-black'
    return 'bg-soft text-muted'
  }

  const toggleVolume = async (n, confirmed = false) => {
    if (myOwned.includes(n) && !confirmed) {
      setConfirm({ type: 'volume', n })
      return
    }
    const next = myOwned.includes(n)
      ? myOwned.filter(v => v !== n)
      : [...myOwned, n].sort((a, b) => a - b)
    setMyOwned(next)
    if (item.myItemId) {
      await onUpdateOwned(item.myItemId, next)
    } else {
      await onCreateOwned(item, next)
    }
  }

  const changeDisplayMax = async (next) => {
    setDisplayMax(next)
    const id = item.myItemId ?? item.theirItemId
    if (id) await supabase.from('manga_collection').update({ total_volumes: next }).eq('id', id)
  }

  const owners = (
    <>
      {item.myItemId && (
        <span className="h-6 px-2.5 inline-flex items-center rounded-full border border-line text-[11px] font-medium text-muted whitespace-nowrap">Moi</span>
      )}
      {item.theirName && (
        <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-shared/15 text-[11px] font-medium text-shared whitespace-nowrap">{item.theirName}</span>
      )}
    </>
  )

  const actionCls = 'h-11 px-4 rounded-full bg-surface border border-line text-[13px] font-medium text-dark inline-flex items-center justify-center gap-2 disabled:opacity-40'

  return (
    <>
      {/* ── Vignette : titre, tomes possédés / total, propriétaires ── */}
      <div
        onClick={() => setOpen(true)}
        role="button"
        aria-label={`Ouvrir ${item.title}`}
        className={`bg-surface border rounded-[20px] p-3 pr-4 flex items-center gap-3 relative cursor-pointer transition-colors hover:border-line-strong active:scale-[0.99] ${isCottagecore ? 'cc-border' : 'border-line'}`}
      >
      {isCottagecore && item._decoIdx === 0 && <><LeafBig   width={22} rotate={-25} style={{ position:'absolute', left:-9,  top:-8,  zIndex:10, pointerEvents:'none' }} /><Flower    width={14} rotate={20}  style={{ position:'absolute', left:'44%',top:-9,  zIndex:10, pointerEvents:'none' }} /><LeafSmall width={12} rotate={70}  style={{ position:'absolute', right:-5, bottom:-5,zIndex:10, pointerEvents:'none' }} /><Mushroom  width={16} rotate={-8}  style={{ position:'absolute', right:-7, top:'35%',zIndex:10, pointerEvents:'none' }} /></>}
      {isCottagecore && item._decoIdx === 1 && <><Mushroom  width={24} rotate={10}  style={{ position:'absolute', right:-9, top:-8,  zIndex:10, pointerEvents:'none' }} /><LeafSmall width={12} rotate={55}  style={{ position:'absolute', left:'40%',top:-7,  zIndex:10, pointerEvents:'none' }} /><Flower    width={14} rotate={-20} style={{ position:'absolute', left:-6,  bottom:-5,zIndex:10, pointerEvents:'none' }} /><LeafBig   width={16} rotate={30}  style={{ position:'absolute', left:-7,  top:'30%',zIndex:10, pointerEvents:'none' }} /></>}
      {isCottagecore && item._decoIdx === 2 && <><Flower    width={16} rotate={30}  style={{ position:'absolute', left:-7,  top:-7,  zIndex:10, pointerEvents:'none' }} /><LeafSmall width={12} rotate={65}  style={{ position:'absolute', left:'46%',top:-6,  zIndex:10, pointerEvents:'none' }} /><LeafBig   width={18} rotate={-10} style={{ position:'absolute', right:-8, top:-6,  zIndex:10, pointerEvents:'none' }} /><Mushroom  width={15} rotate={20}  style={{ position:'absolute', right:-6, bottom:-5,zIndex:10, pointerEvents:'none' }} /></>}
      {isCottagecore && item._decoIdx === 3 && <><LeafSmall width={13} rotate={50}  style={{ position:'absolute', left:-5,  top:-6,  zIndex:10, pointerEvents:'none' }} /><Flower    width={14} rotate={-30} style={{ position:'absolute', left:'42%',top:-7,  zIndex:10, pointerEvents:'none' }} /><Mushroom  width={20} rotate={-15} style={{ position:'absolute', right:-8, bottom:-7,zIndex:10, pointerEvents:'none' }} /><LeafBig   width={16} rotate={45}  style={{ position:'absolute', left:-7,  bottom:-5,zIndex:10, pointerEvents:'none' }} /></>}
        <Cover url={item.cover_url} title={item.title} className="w-12 h-16 rounded-[10px] text-[18px]" />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold tracking-tight text-dark leading-snug truncate">{item.title}</p>
          <p className="text-[12px] text-muted mt-0.5">
            <span className="text-dark font-medium">{ownedCount}</span> / {displayMax} tome{displayMax > 1 ? 's' : ''}
            {!ongoing && ' · terminée'}
          </p>
          <div className="h-1.5 rounded-full bg-soft overflow-hidden mt-2">
            <div className="bar-fill h-full rounded-full bg-aurora transition-[width]" style={{ width: `${displayMax ? (ownedCount / displayMax) * 100 : 0}%` }} />
          </div>
          <div className="flex items-center gap-1.5 mt-2">{owners}</div>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
      </div>

      {/* ── Écran détail : tous les tomes + actions ── */}
      {open && (
        <div className="fixed inset-0 z-50 bg-base flex flex-col" role="dialog" aria-modal="true" aria-label={item.title}>
          <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center gap-3 px-4 glass-header">
            <button
              onClick={() => setOpen(false)}
              className="w-11 h-11 shrink-0 rounded-full bg-surface border border-line flex items-center justify-center text-dark"
              aria-label="Retour"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
            <h1 className="flex-1 min-w-0 text-[18px] font-semibold tracking-tight text-dark truncate"><RevealText text={item.title} /></h1>
          </header>

          <div className="flex-1 overflow-y-auto">
            <div className="max-w-xl mx-auto px-4 pt-[92px] pb-10 flex flex-col gap-4">
              {/* Résumé */}
              <section className="rounded-[24px] bg-surface border border-line p-5 flex gap-4 items-center">
                <Cover url={item.cover_url} title={item.title} className="w-[72px] h-[100px] rounded-[14px] text-[26px]" />
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] text-muted">{ongoing ? 'En cours' : 'Terminée'}</p>
                  <p className="text-[34px] leading-none font-semibold tracking-tight text-dark mt-1">
                    <AnimatedNumber value={ownedCount} /><span className="text-[16px] text-muted font-medium ml-1">/ {displayMax} tome{displayMax > 1 ? 's' : ''}</span>
                  </p>
                  <div className="h-1.5 rounded-full bg-soft overflow-hidden mt-3">
                    <div className="bar-fill h-full rounded-full bg-aurora transition-[width]" style={{ width: `${displayMax ? (ownedCount / displayMax) * 100 : 0}%` }} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">{owners}</div>
                </div>
              </section>

              {/* Tomes */}
              <section className="rounded-[24px] bg-surface border border-line p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[12px] text-muted">Tomes</h2>
                  <p className="text-[11px] text-accent">Touche un tome pour le cocher</p>
                </div>
                <div className="grid grid-cols-6 gap-2 mt-3">
                  {Array.from({ length: displayMax }, (_, i) => i + 1).map(n => (
                    <button
                      key={n}
                      data-cell={Math.min(Math.floor((n - 1) / 6) + ((n - 1) % 6), 8)}
                      onClick={() => toggleVolume(n)}
                      aria-pressed={myOwned.includes(n)}
                      className={`h-11 flex items-center justify-center rounded-[12px] text-[15px] font-semibold transition-colors ${chipStyle(n)}`}
                    >
                      {n}
                    </button>
                  ))}
                  {ongoing && (
                    <button
                      onClick={() => changeDisplayMax(displayMax + 1)}
                      className="h-11 flex items-center justify-center rounded-[12px] text-[20px] font-medium text-dark border border-dashed border-line-strong"
                      aria-label="Ajouter un tome"
                    >
                      +
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] vol-mine" />À moi</span>
                  {item.theirName && <>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-shared" />À {item.theirName}</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] vol-both" />Aux deux</span>
                  </>}
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-soft" />Manquant</span>
                </div>
              </section>

              {/* Actions */}
              <section className="flex flex-col gap-2">
                <h2 className="text-[12px] text-muted px-1">Actions</h2>
                <div className="grid grid-cols-2 gap-2">
                  {item.myItemId && (
                    <button onClick={() => { setEditTitle(item.title); setEditOpen(true) }} className={actionCls}>Modifier le titre</button>
                  )}
                  {item.myItemId && (
                    <button onClick={async () => { const next = !ongoing; setOngoing(next); await onEdit(item.myItemId, { title: item.title, ongoing: next }) }} className={actionCls}>
                      {ongoing ? 'Marquer terminée' : 'Marquer en cours'}
                    </button>
                  )}
                  <button
                    onClick={() => changeDisplayMax(Math.max(displayMax - 1, myOwned.length > 0 ? Math.max(...myOwned) : 0))}
                    className={actionCls}
                  >
                    Retirer le dernier tome
                  </button>
                  {item.myItemId && (
                    <button onClick={() => setConfirm({ type: 'series' })} className={`${actionCls} !text-danger`}>Supprimer la série</button>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {confirm?.type === 'volume' && (
        <ConfirmSheet
          title={`Supprimer le tome ${confirm.n} ?`}
          message={`Le tome ${confirm.n} de « ${item.title} » sera retiré de ta collection.`}
          onConfirm={() => toggleVolume(confirm.n, true)}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.type === 'series' && (
        <ConfirmSheet
          title={`Supprimer « ${item.title} » ?`}
          message="La série et tous tes tomes possédés seront supprimés de ta collection."
          onConfirm={() => { setOpen(false); onDelete(item.myItemId) }}
          onClose={() => setConfirm(null)}
        />
      )}

      {editOpen && (
        <BottomSheet onClose={() => setEditOpen(false)}>
          <h2 className="text-[17px] tracking-tight font-semibold text-dark mb-4">Modifier le titre</h2>
          <TextField
            label="Titre"
            value={editTitle}
            onChange={e => setEditTitle(e.target.value)}
          />
          <button
            onClick={handleEditSave}
            disabled={!editTitle.trim()}
            className="mt-5 w-full h-12 bg-primary text-on-primary font-semibold rounded-full disabled:opacity-40"
          >
            Enregistrer
          </button>
        </BottomSheet>
      )}
    </>
  )
}

// Pochette, ou initiale du titre sur fond dégradé si pas d'image
function Cover({ url, title, className = '' }) {
  if (url) return <img src={url} alt="" className={`object-cover shrink-0 bg-soft ${className}`} />
  return (
    <div className={`shrink-0 bg-soft flex items-center justify-center font-semibold text-muted relative overflow-hidden ${className}`} aria-hidden="true">
      <span className="absolute inset-x-0 bottom-0 h-1 bg-aurora" />
      {title?.trim()?.[0]?.toUpperCase() ?? '?'}
    </div>
  )
}

// ─── VolumeGrid ───────────────────────────────────────────────────────────────
function VolumeGrid({ owned, total, ongoing, onChange }) {
  const lastOwned = owned.length ? Math.max(...owned) : 0
  const [displayMax, setDisplayMax] = useState(() => total ?? Math.max(10, lastOwned + 5))

  const toggle = (n) => {
    if (owned.includes(n)) onChange(owned.filter(v => v !== n))
    else onChange([...owned, n].sort((a, b) => a - b))
  }

  return (
    <div className="flex flex-col gap-2">
      <FieldLabel>Tomes possédés — {owned.length}{total ? ` / ${total}` : ''}</FieldLabel>
      <div className="flex flex-wrap gap-2 max-h-52 overflow-y-auto pr-1">
        {Array.from({ length: displayMax }, (_, i) => i + 1).map(n => (
          <button
            key={n}
            onClick={() => toggle(n)}
            className={`w-9 h-9 rounded-[8px] text-[13px] font-semibold transition-colors ${
              owned.includes(n) ? 'bg-primary text-on-primary' : 'bg-soft text-muted'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      {(!total || ongoing) && (
        <button onClick={() => setDisplayMax(d => d + 10)} className="text-[12px] text-primary font-medium self-start">
          + Afficher 10 de plus
        </button>
      )}
    </div>
  )
}

// Hash string → positive int (pour les créations manuelles)
const strHash = (str) => {
  let h = 0
  for (let i = 0; i < str.length; i++) { h = Math.imul(31, h) + str.charCodeAt(i) | 0 }
  return Math.abs(h) || 1
}

// Resize image file → base64 JPEG (max 200×280)
const resizeImage = (file) => new Promise((resolve) => {
  const img = new Image()
  const url = URL.createObjectURL(file)
  img.onload = () => {
    const ratio = Math.min(200 / img.width, 280 / img.height, 1)
    const canvas = document.createElement('canvas')
    canvas.width = img.width * ratio
    canvas.height = img.height * ratio
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    URL.revokeObjectURL(url)
    resolve(canvas.toDataURL('image/jpeg', 0.82))
  }
  img.src = url
})

// ─── AddMangaSheet ────────────────────────────────────────────────────────────
function AddMangaSheet({ onClose, onSaved, category }) {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [owned, setOwned] = useState([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)

  const mangaSearch = useMangaSearch(category === 'Comics' ? '' : query)
  const comicsSearch = useComicsSearch(category === 'Comics' ? query : '')
  const { results, loading: searching, error: searchError } = category === 'Comics' ? comicsSearch : mangaSearch

  const handleSelect = async (manga) => {
    setSelected(manga)
    setOwned([])
    setQuery('')
    if (manga.volumes == null && category !== 'Comics') {
      setLoadingDetail(true)
      try {
        const res = await fetch(`https://api.jikan.moe/v4/manga/${manga.mal_id}`)
        if (res.ok) {
          const json = await res.json()
          const detail = json.data
          setSelected({ ...manga, volumes: detail.volumes ?? null, ongoing: detail.publishing ?? manga.ongoing })
        }
      } catch {}
      setLoadingDetail(false)
    }
  }

  const handleCreateManual = () => {
    setSelected({ mal_id: strHash(query || Date.now().toString()), title: query, volumes: null, ongoing: false, cover_url: null })
    setOwned([])
  }

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const dataUrl = await resizeImage(file)
    setSelected(prev => ({ ...prev, cover_url: dataUrl }))
  }

  const handleSave = async () => {
    if (!selected || !user || owned.length === 0) return
    setSaving(true)
    setSaveError(null)
    const { error } = await supabase.from('manga_collection').upsert(
      {
        user_id: user.id,
        mal_id: selected.mal_id,
        title: selected.title,
        total_volumes: selected.volumes,
        owned_volumes: owned,
        cover_url: selected.cover_url,
        ongoing: selected.ongoing,
        category: category ?? 'Mangas',
      },
      { onConflict: 'user_id,mal_id' }
    )
    setSaving(false)
    if (error) { setSaveError(error.message); return }
    onSaved()
    onClose()
  }

  const isComics = category === 'Comics'
  const label = isComics ? 'comics' : 'manga'

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[17px] tracking-tight font-semibold text-dark">Ajouter un {label}</h2>
      {!selected && (
        <>
          <TextField
            label="Rechercher un titre"
            placeholder={isComics ? 'Ex: Batman, Spider-Man...' : 'Ex: One Piece, Naruto...'}
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
          />
          {searching && <p className="text-[13px] text-muted text-center py-2">Recherche...</p>}
          {searchError && <p className="text-[12px] text-red-500">{searchError}</p>}
          {!searching && results.length > 0 && (
            <ul className="flex flex-col divide-y divide-soft">
              {results.map(m => (
                <li key={m.mal_id}>
                  <button onClick={() => handleSelect(m)} className="flex items-center gap-3 w-full py-3 text-left">
                    {m.cover_url
                      ? <img src={m.cover_url} alt={m.title} className="w-10 h-14 object-cover rounded-[6px] shrink-0" />
                      : <div className="w-10 h-14 bg-soft rounded-[6px] shrink-0" />
                    }
                    <div>
                      <p className="text-[14px] font-medium text-dark">{m.title}</p>
                      <p className="text-[12px] text-muted">
                        {isComics
                          ? (m.author ?? 'Auteur inconnu')
                          : (m.volumes ? `${m.volumes} tome${m.volumes > 1 ? 's' : ''}${m.ongoing ? ' parus' : ''}` : m.ongoing ? 'En cours' : 'Terminé')
                        }
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!searching && query.trim() && (
            <button
              onClick={handleCreateManual}
              className="w-full h-11 border border-dashed border-accent rounded-[12px] text-[13px] font-medium text-primary"
            >
              Créer « {query} » manuellement
            </button>
          )}
        </>
      )}
      {selected && (
        <>
          <div className="flex items-center gap-4 p-3 bg-soft rounded-[12px]">
            <label className="relative shrink-0 cursor-pointer group">
              {selected.cover_url
                ? <img src={selected.cover_url} alt={selected.title} className="w-14 h-20 object-cover rounded-[8px]" />
                : <div className="w-14 h-20 bg-surface border border-dashed border-accent rounded-[8px] flex items-center justify-center">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="rgb(var(--color-accent))"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>
                  </div>
              }
              <div className="absolute inset-0 rounded-[8px] bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
              </div>
              <input type="file" accept="image/*" className="hidden" onChange={handleImagePick} />
            </label>
            <div className="flex-1 min-w-0">
              <input
                value={selected.title}
                onChange={e => setSelected(prev => ({ ...prev, title: e.target.value }))}
                className="w-full text-[15px] font-semibold text-dark bg-transparent outline-none border-b border-accent pb-0.5 truncate"
              />
              <p className="text-[12px] text-primary mt-1">
                {loadingDetail ? 'Récupération...'
                  : selected.volumes
                    ? `${selected.volumes} tome${selected.volumes > 1 ? 's' : ''} ${selected.ongoing ? 'parus' : 'au total'}`
                    : selected.ongoing ? 'Nombre de tomes inconnu' : 'Terminé'
                }
              </p>
              {!selected.cover_url && <p className="text-[11px] text-accent mt-0.5">Toucher pour ajouter une image</p>}
            </div>
            <button onClick={() => setSelected(null)} className="text-muted text-[12px] underline shrink-0">Changer</button>
          </div>
          {!loadingDetail && (
            <VolumeGrid owned={owned} total={selected.volumes} ongoing={selected.ongoing} onChange={setOwned} />
          )}
          {saveError && <p className="text-[12px] text-red-500">{saveError}</p>}
          <button
            onClick={handleSave}
            disabled={saving || owned.length === 0}
            className="h-12 w-full bg-primary text-on-primary font-semibold text-[15px] rounded-full disabled:opacity-40"
          >
            {saving ? 'Enregistrement...' : owned.length === 0 ? 'Sélectionne au moins un tome' : 'Ajouter à ma collection'}
          </button>
        </>
      )}
    </BottomSheet>
  )
}

// ─── ShareSheet ───────────────────────────────────────────────────────────────
const STATUS_LABEL = { pending: 'En attente', accepted: 'Accepté', declined: 'Refusé' }
const STATUS_COLOR = { pending: 'text-warn', accepted: 'text-primary', declined: 'text-danger-strong' }

function ShareSheet({ onClose }) {
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [added, setAdded] = useState([])
  const [saving, setSaving] = useState(false)
  const [ownerProfile, setOwnerProfile] = useState(null)
  const [shares, setShares] = useState([])
  const [loadingShares, setLoadingShares] = useState(true)

  const displayName = (p) => p?.display_name || `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Utilisateur'

  useEffect(() => {
    if (!user) return
    supabase.from('profiles').select('first_name, last_name, display_name').eq('id', user.id).single()
      .then(({ data }) => setOwnerProfile(data))
  }, [user])

  const fetchShares = useCallback(async () => {
    if (!user) return
    setLoadingShares(true)
    const { data } = await supabase
      .from('collection_shares')
      .select('id, status, shared_with_id, owner_id')
      .or(`owner_id.eq.${user.id},shared_with_id.eq.${user.id}`)
    if (!data?.length) { setShares([]); setLoadingShares(false); return }
    const otherIds = [...new Set(data.map(s => s.owner_id === user.id ? s.shared_with_id : s.owner_id))]
    const { data: profiles } = await supabase.from('profiles').select('id, first_name, last_name, display_name').in('id', otherIds)
    setShares(data.map(s => ({
      ...s,
      isMine: s.owner_id === user.id,
      profile: profiles?.find(p => p.id === (s.owner_id === user.id ? s.shared_with_id : s.owner_id)),
    })))
    setLoadingShares(false)
  }, [user])

  useEffect(() => {
    fetchShares()
    if (!user) return
    const channel = supabase
      .channel(`shares:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_shares' }, fetchShares)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user, fetchShares])

  useEffect(() => {
    if (!query.trim()) { setResults([]); return }
    const timer = setTimeout(async () => {
      setSearching(true)
      const { data } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, display_name')
        .neq('id', user?.id)
        .or(`display_name.ilike.%${query}%,first_name.ilike.%${query}%,last_name.ilike.%${query}%`)
        .limit(5)
      setResults(data ?? [])
      setSearching(false)
    }, 300)
    return () => clearTimeout(timer)
  }, [query, user])

  const toggle = (profile) => {
    setAdded(prev =>
      prev.find(p => p.id === profile.id)
        ? prev.filter(p => p.id !== profile.id)
        : [...prev, profile]
    )
  }

  const handleDeleteShare = async (share) => {
    const otherId = share.owner_id === user.id ? share.shared_with_id : share.owner_id
    // Supprime les deux sens en deux appels séparés (RLS : owner ou recipient)
    await Promise.all([
      supabase.from('collection_shares').delete().eq('owner_id', user.id).eq('shared_with_id', otherId),
      supabase.from('collection_shares').delete().eq('owner_id', otherId).eq('shared_with_id', user.id),
    ])
    setShares(prev => prev.filter(s => {
      const sOther = s.owner_id === user.id ? s.shared_with_id : s.owner_id
      return sOther !== otherId
    }))
  }

  const handleConfirm = async () => {
    if (!added.length) return
    setSaving(true)
    const ownerName = ownerProfile ? displayName(ownerProfile) : 'Un utilisateur'
    for (const profile of added) {
      const { data: share } = await supabase
        .from('collection_shares')
        .upsert({ owner_id: user.id, shared_with_id: profile.id, status: 'pending' }, { onConflict: 'owner_id,shared_with_id' })
        .select().single()
      if (share) {
        await supabase.from('notifications').insert({
          user_id: profile.id, type: 'collection_share_request',
          message: `${ownerName} souhaite partager sa collection avec toi.`,
          read: false,
          data: { share_id: share.id, owner_id: user.id, recipient_name: displayName(profile) },
        })
        setShares(prev => [...prev.filter(s => !(s.isMine && s.shared_with_id === profile.id)), {
          id: share.id, status: 'pending', owner_id: user.id, shared_with_id: profile.id,
          isMine: true, profile,
        }])
      }
    }
    setAdded([])
    setSaving(false)
  }

  // Dédoublonne : n'afficher qu'une entrée par autre utilisateur
  const uniqueShares = shares.reduce((acc, s) => {
    const otherId = s.owner_id === user.id ? s.shared_with_id : s.owner_id
    if (!acc.find(a => (a.owner_id === user.id ? a.shared_with_id : a.owner_id) === otherId)) acc.push(s)
    return acc
  }, [])

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[17px] tracking-tight font-semibold text-dark">Partager la collection</h2>

      {/* Partages en cours */}
      {loadingShares ? (
        <p className="text-[13px] text-muted">Chargement...</p>
      ) : uniqueShares.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-[12px] font-medium text-muted">Partages en cours</p>
          {uniqueShares.map(s => (
            <div key={s.id} className="flex items-center justify-between bg-soft rounded-[12px] px-3 h-11">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-soft flex items-center justify-center shrink-0">
                  <span className="text-[11px] font-semibold text-primary">
                    {((s.profile?.first_name?.[0] ?? '') + (s.profile?.last_name?.[0] ?? '')).toUpperCase() || '?'}
                  </span>
                </div>
                <p className="text-[13px] font-medium text-dark">{displayName(s.profile)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[11px] font-medium ${STATUS_COLOR[s.status] ?? 'text-muted'}`}>
                  {STATUS_LABEL[s.status] ?? s.status}
                </span>
                <button
                  onClick={() => handleDeleteShare(s)}
                  className="w-6 h-6 flex items-center justify-center rounded-full bg-elevated text-danger-strong"
                  aria-label="Supprimer"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Ajouter un partage */}
      <div className="flex flex-col gap-2">
        <label className="text-[12px] font-medium text-muted">Inviter quelqu'un</label>
        <div className="relative bg-soft rounded-[12px] min-h-12 px-3 py-2 flex flex-wrap gap-2 items-center">
          {added.map(p => (
            <span key={p.id} className="flex items-center gap-1 text-[12px] font-medium px-2 py-1 rounded-full shrink-0 bg-soft text-primary">
              {displayName(p)}
              <button onPointerDown={e => { e.preventDefault(); toggle(p) }} className="leading-none min-w-0 min-h-0 w-4 h-4">&times;</button>
            </span>
          ))}
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={added.length === 0 ? 'Prénom, nom ou pseudo...' : ''}
            className="bg-transparent text-[14px] text-dark outline-none placeholder:text-accent min-w-[80px] flex-1"
          />
          {searching && <span className="text-[11px] text-accent shrink-0">Recherche...</span>}
          {!searching && results.length > 0 && (
            <ul className="absolute left-0 right-0 bottom-full mb-1 bg-elevated rounded-[10px] shadow-lg z-10 overflow-hidden border border-soft">
              {results.map(p => (
                <li key={p.id}>
                  <button
                    onPointerDown={e => { e.preventDefault(); toggle(p); setQuery('') }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft"
                  >
                    <div className="w-8 h-8 rounded-full bg-soft flex items-center justify-center shrink-0">
                      <span className="text-[12px] font-semibold text-primary">
                        {((p.first_name?.[0] ?? '') + (p.last_name?.[0] ?? '')).toUpperCase() || '?'}
                      </span>
                    </div>
                    <p className="flex-1 text-[13px] font-medium text-dark">{displayName(p)}</p>
                    {added.find(a => a.id === p.id) && (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="rgb(var(--color-primary))">
                        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                      </svg>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {added.length > 0 && (
        <button
          onClick={handleConfirm}
          disabled={saving}
          className="h-12 w-full bg-primary text-on-primary font-semibold text-[15px] rounded-full disabled:opacity-60"
        >
          {saving ? 'Envoi...' : `Envoyer ${added.length} invitation${added.length > 1 ? 's' : ''}`}
        </button>
      )}
    </BottomSheet>
  )
}

// ─── CategoryDropdown ─────────────────────────────────────────────────────────
function CategoryDropdown({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const menu = useRef(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  // Le menu s'efface comme une page ; après un choix, il attend que la pastille ait rejoint la ligne
  const close = (wait = 0) => {
    clearTimeout(timer.current)
    if (reducedMotion()) { setOpen(false); return }
    timer.current = setTimeout(() => {
      menu.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PAGE_EXIT, easing: 'ease-in', fill: 'forwards' })
      timer.current = setTimeout(() => setOpen(false), PAGE_EXIT)
    }, wait)
  }

  return (
    <div className="relative">
      <button
        onClick={() => (open ? close() : setOpen(true))}
        className="flex items-center justify-between gap-1 bg-elevated border border-line-strong rounded-full pl-4 pr-3 h-11 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]"
      >
        <span className="text-[14px] font-medium text-dark">{value}</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="rgb(var(--color-dark))"
          className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M7 10l5 5 5-5H7z" />
        </svg>
      </button>
      {open && (
        <div ref={menu} className="absolute top-[calc(100%+6px)] right-0 min-w-[160px] z-20 bg-elevated backdrop-blur-md border border-line rounded-[16px] shadow-lg overflow-hidden">
          <Pill axis="y" className="bg-soft" />
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              data-on={cat === value}
              onClick={() => { onChange(cat); close(260) }}
              className={`relative flex items-center justify-between w-full px-4 h-11 text-[14px] font-medium ${
                cat === value ? 'text-primary' : 'text-dark'
              }`}
            >
              {cat}
              {cat === value && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-primary))">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── WishlistCard ─────────────────────────────────────────────────────────────
function WishlistCard({ item, onDelete, isCottagecore = false }) {
  return (
    <div className={`bg-surface border rounded-[20px] pl-4 pr-2 py-2 flex items-center gap-3 relative ${isCottagecore ? 'cc-border' : 'border-line'}`}>
      <span className="w-2 h-2 rounded-full bg-aurora shrink-0" />
      <p className="flex-1 text-[15px] font-semibold tracking-tight text-dark leading-snug truncate min-w-0">{item.title}</p>
      <button
        onClick={() => onDelete(item.id)}
        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 min-w-0 min-h-0 hover:bg-soft"
        aria-label="Supprimer"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-muted))">
          <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zm2.46-7.12l1.41-1.41L12 12.59l2.12-2.12 1.41 1.41L13.41 14l2.12 2.12-1.41 1.41L12 15.41l-2.12 2.12-1.41-1.41L10.59 14l-2.13-2.12zM15.5 4l-1-1h-5l-1 1H5v2h14V4h-3.5z" />
        </svg>
      </button>
    </div>
  )
}

// ─── AddWishlistSheet ─────────────────────────────────────────────────────────
function AddWishlistSheet({ onClose, onSaved, category }) {
  const { user } = useAuth()
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!title.trim()) return
    setSaving(true)
    await supabase.from('collection_wishlist').insert({ user_id: user.id, title: title.trim(), category })
    setSaving(false)
    onSaved()
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[17px] tracking-tight font-semibold text-dark mb-4">Ajouter une envie</h2>
      <TextField
        label="Titre"
        value={title}
        onChange={e => setTitle(e.target.value)}
      />
      <button
        onClick={handleSave}
        disabled={!title.trim() || saving}
        className="mt-5 w-full h-12 bg-primary text-on-primary font-semibold rounded-full disabled:opacity-40"
      >
        {saving ? 'Enregistrement...' : 'Ajouter'}
      </button>
    </BottomSheet>
  )
}

// ─── ShareChip ────────────────────────────────────────────────────────────────
function ShareChip({ isShared, onClick }) {
  return (
    <div
      onClick={onClick}
      className="flex items-center gap-[5px] bg-soft rounded-full px-2.5 h-6 cursor-pointer"
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="rgb(var(--color-primary))">
        <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
      </svg>
      <span className="text-[10px] font-medium leading-none text-primary">{isShared ? 'Partagée' : 'Partager'}</span>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="rgb(var(--color-primary))">
        <path d="M7 10l5 5 5-5H7z" />
      </svg>
    </div>
  )
}

// ─── Encart résumé (même esprit que l'encart du haut de l'accueil) ─────────────
function CollectionHero({ category, seriesCount, volumesCount, finishedCount, wishCount, loading, chrome, shared }) {
  return (
    <section className="relative overflow-hidden rounded-[28px] border border-line bg-surface min-h-[168px] p-5 flex flex-col justify-end">
      {chrome && (
        <>
          <img src={FOND} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full fond-img" />
          <div className="voile absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10" />
        </>
      )}
      <div className={`relative ${chrome ? 'text-white' : 'text-dark'}`}>
        <p className={`text-[13px] ${chrome ? 'text-white/75' : 'text-muted'}`}>{shared ? 'Collection commune' : 'Ma collection'} · {category}</p>
        <p className="text-[40px] leading-none font-semibold tracking-tight mt-1">
          {loading ? '–' : <AnimatedNumber value={volumesCount} />}
          <span className={`text-[18px] font-medium ml-2 ${chrome ? 'text-white/75' : 'text-muted'}`}>tome{volumesCount > 1 ? 's' : ''}</span>
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <HeroPill chrome={chrome}>{seriesCount} série{seriesCount > 1 ? 's' : ''}</HeroPill>
          <HeroPill chrome={chrome}>{finishedCount} terminée{finishedCount > 1 ? 's' : ''}</HeroPill>
          {wishCount != null && <HeroPill chrome={chrome}>{wishCount} envie{wishCount > 1 ? 's' : ''}</HeroPill>}
        </div>
      </div>
    </section>
  )
}

function HeroPill({ chrome, children }) {
  return (
    <span className={`h-7 px-3 inline-flex items-center rounded-full text-[12px] font-medium ${
      chrome ? 'bg-white/15 border border-white/25 backdrop-blur-md text-white' : 'bg-soft text-dark'
    }`}>
      {children}
    </span>
  )
}

// ─── Collection (page) ────────────────────────────────────────────────────────
export default function Collection() {
  const { user } = useAuth()
  const { theme, dark } = useTheme()
  const isCottagecore = theme === 'cottagecore'
  const [mangas, setMangas] = useState(() => recall('collection.Mangas') ?? [])
  const [loading, setLoading] = useState(() => !recall('collection.Mangas'))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [category, setCategory] = useState('Mangas')
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState('collection')
  const [wishlist, setWishlist] = useState([])
  const [wishlistLoading, setWishlistLoading] = useState(false)

  const lastFetch = useRef(0)
  const fetchCollection = useCallback(async () => {
    if (!user) return
    const turn = ++lastFetch.current
    const known = recall(`collection.${category}`) // affiché en attendant la mise à jour
    if (known) setMangas(known)
    setLoading(!known)

    const displayName = (p) => p?.display_name || `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Utilisateur'

    const [{ data: myItems }, { data: shares }] = await Promise.all([
      supabase.from('manga_collection').select('id, user_id, mal_id, title, total_volumes, owned_volumes, cover_url, ongoing, category').eq('user_id', user.id).eq('category', category).order('created_at', { ascending: false }),
      supabase.from('collection_shares').select('owner_id').eq('shared_with_id', user.id).eq('status', 'accepted'),
    ])

    const ownerIds = shares?.map(s => s.owner_id) ?? []
    let sharedItems = [], ownerProfiles = []

    if (ownerIds.length > 0) {
      const [{ data: shared }, { data: profiles }] = await Promise.all([
        supabase.from('manga_collection').select('id, user_id, mal_id, title, total_volumes, owned_volumes, cover_url, ongoing, category').in('user_id', ownerIds).eq('category', category),
        supabase.from('profiles').select('id, display_name, first_name, last_name').in('id', ownerIds),
      ])
      sharedItems = shared ?? []
      ownerProfiles = profiles ?? []
    }

    const byMalId = {}
    for (const it of (myItems ?? [])) {
      byMalId[it.mal_id] = {
        mal_id: it.mal_id, title: it.title, cover_url: it.cover_url,
        total_volumes: it.total_volumes, ongoing: it.ongoing, category: it.category,
        myItemId: it.id, myOwned: it.owned_volumes ?? [],
        theirItemId: null, theirOwned: [], theirName: null,
      }
    }
    for (const it of sharedItems) {
      const name = displayName(ownerProfiles.find(p => p.id === it.user_id))
      if (byMalId[it.mal_id]) {
        byMalId[it.mal_id].theirItemId = it.id
        byMalId[it.mal_id].theirOwned = it.owned_volumes ?? []
        byMalId[it.mal_id].theirName = name
      } else {
        byMalId[it.mal_id] = {
          mal_id: it.mal_id, title: it.title, cover_url: it.cover_url,
          total_volumes: it.total_volumes, ongoing: it.ongoing, category: it.category,
          myItemId: null, myOwned: [],
          theirItemId: it.id, theirOwned: it.owned_volumes ?? [], theirName: name,
        }
      }
    }

    if (turn !== lastFetch.current) return // onglet changé entre-temps : réponse périmée
    setMangas(Object.values(byMalId))
    setLoading(false)
  }, [user, category])

  // `category` n'est pas une dépendance : au changement d'onglet, `mangas` est encore la liste du précédent
  useEffect(() => { if (!loading) keep(`collection.${category}`, mangas) }, [mangas, loading]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchCollection()
    if (!user) return
    const channel = supabase
      .channel(`collection_shares_watch:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_shares' }, fetchCollection)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [fetchCollection, user])

  const fetchWishlist = useCallback(async () => {
    if (!user) return
    setWishlistLoading(true)
    const { data } = await supabase.from('collection_wishlist').select('*').eq('user_id', user.id).eq('category', category).order('created_at', { ascending: false })
    setWishlist(data ?? [])
    setWishlistLoading(false)
  }, [user, category])

  useEffect(() => {
    if (viewMode === 'envies') fetchWishlist()
  }, [viewMode, fetchWishlist])

  const handleDeleteWish = async (id) => {
    await supabase.from('collection_wishlist').delete().eq('id', id)
    setWishlist(prev => prev.filter(w => w.id !== id))
  }

  const handleDelete = async (myItemId) => {
    await supabase.from('manga_collection').delete().eq('id', myItemId)
    setMangas(prev => prev.map(m => {
      if (m.myItemId !== myItemId) return m
      if (m.theirItemId) return { ...m, myItemId: null, myOwned: [] }
      return null
    }).filter(Boolean))
  }

  const handleUpdateOwned = async (id, newOwned) => {
    await supabase.from('manga_collection').update({ owned_volumes: newOwned }).eq('id', id)
    setMangas(prev => prev.map(m => m.myItemId === id ? { ...m, myOwned: newOwned } : m))
  }

  const handleEdit = async (id, { title, ongoing }) => {
    await supabase.from('manga_collection').update({ title, ongoing }).eq('id', id)
    setMangas(prev => prev.map(m => m.myItemId === id ? { ...m, title, ongoing } : m))
  }

  const handleCreateOwned = async (mergedItem, newOwned) => {
    const { data } = await supabase.from('manga_collection').upsert({
      user_id: user.id, mal_id: mergedItem.mal_id, title: mergedItem.title,
      total_volumes: mergedItem.total_volumes, owned_volumes: newOwned,
      cover_url: mergedItem.cover_url, ongoing: mergedItem.ongoing,
      category: mergedItem.category ?? category,
    }, { onConflict: 'user_id,mal_id' }).select().single()
    if (data) {
      setMangas(prev => prev.map(m => m.mal_id === mergedItem.mal_id ? { ...m, myItemId: data.id, myOwned: newOwned } : m))
    }
  }

  // Ordre alphabétique (sans tenir compte des accents ni des majuscules, « Tome 2 » avant « Tome 10 »)
  const filtered = useMemo(() =>
    (search.trim()
      ? mangas.filter(m => m.title.toLowerCase().includes(search.toLowerCase()))
      : [...mangas]
    ).sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base', numeric: true }))
  , [mangas, search])

  const categoryLabel = category === 'Mangas' ? 'manga' : category.toLowerCase()

  const shareChip = (
    <ShareChip
      isShared={false}
      onClick={() => setShareOpen(true)}
    />
  )

  return (
    <div className="relative min-h-dvh bg-base overflow-x-clip">
      <div className="absolute -top-10 -left-10 w-64 h-64 rounded-full bg-[#c4b5fd] opacity-20 blur-3xl blob pointer-events-none" />
      <div className="absolute top-32 right-0 w-56 h-56 rounded-full bg-[#a5f3fc] opacity-10 blur-3xl blob pointer-events-none" />

      <AppHeader title="Collection" titleExtra={shareChip} />

      <main className="relative pt-[92px] pb-28 px-4">
        <div className="max-w-xl mx-auto flex flex-col gap-4">
          {/* ── Encart résumé ── */}
          <CollectionHero
            category={category}
            seriesCount={mangas.length}
            volumesCount={mangas.reduce((n, m) => n + new Set([...(m.myOwned ?? []), ...(m.theirOwned ?? [])]).size, 0)}
            finishedCount={mangas.filter(m => m.ongoing === false).length}
            wishCount={viewMode === 'envies' ? wishlist.length : null}
            loading={loading}
            chrome={dark}
            shared={mangas.some(m => m.theirName)}
          />

          {/* Collection / Envies */}
          <div className="relative flex p-1 rounded-full bg-surface border border-line" role="tablist">
            <Pill className="inset-y-1 rounded-full bg-primary" />
            {['collection', 'envies'].map(mode => (
              <button
                key={mode}
                role="tab"
                aria-selected={viewMode === mode}
                data-on={viewMode === mode}
                onClick={() => { setViewMode(mode); scrollToTop() }}
                className={`relative flex-1 h-9 rounded-full text-[13px] font-medium transition-colors ${viewMode === mode ? 'text-on-primary' : 'text-muted'}`}
              >
                {mode === 'collection' ? 'Collection' : 'Envies'}
              </button>
            ))}
          </div>

          {/* Recherche + catégorie : restent sous le header quand on fait défiler */}
          <div className="sticky top-[84px] z-20 flex gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2 bg-elevated border border-line-strong rounded-full pl-4 pr-3 h-11 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-accent))" className="shrink-0">
                <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
              </svg>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher"
                className="flex-1 min-w-0 bg-transparent text-[14px] text-dark placeholder:text-accent outline-none"
              />
            </div>
            <CategoryDropdown value={category} onChange={setCategory} />
          </div>

          <ContentSwap id={`${viewMode}|${category}`}>
          {viewMode === 'collection' ? (
            loading ? (
              <div className="h-[120px] rounded-[24px] bg-surface border border-line animate-pulse" />
            ) : filtered.length === 0 ? (
              <EmptyState
                kicker={search ? 'Recherche' : categoryLabel}
                title={search ? 'Aucun résultat' : 'Collection vide'}
                subtitle={search ? 'Essaie un autre titre.' : 'Ajoute ta première série avec le bouton en bas.'}
              />
            ) : (
              <div className="flex flex-col gap-3">
                {filtered.map((item, _idx) => (
                  <MangaCard key={item.mal_id} item={{ ...item, _decoIdx: _idx % 4 }} onDelete={handleDelete} onUpdateOwned={handleUpdateOwned} onCreateOwned={handleCreateOwned} onEdit={handleEdit} isCottagecore={isCottagecore} />
                ))}
              </div>
            )
          ) : (
            wishlistLoading ? (
              <div className="h-[64px] rounded-[20px] bg-surface border border-line animate-pulse" />
            ) : wishlist.length === 0 ? (
              <EmptyState kicker="Envies" title="Aucune envie" subtitle="Note ici les séries que tu veux acheter." />
            ) : (
              <div className="flex flex-col gap-2">
                {wishlist.map(item => (
                  <WishlistCard key={item.id} item={item} onDelete={handleDeleteWish} isCottagecore={isCottagecore} />
                ))}
              </div>
            )
          )}
          </ContentSwap>
        </div>
      </main>

      {/* Bouton fixe en bas */}
      <div className="fixed bottom-4 left-4 right-4 z-10" style={{ height: 48 }}>
        <button
          onClick={() => setSheetOpen(true)}
          className={`w-full h-full bg-primary text-on-primary font-semibold text-[14px] rounded-full${isCottagecore ? ' cc-border border-2' : ''}`}
        >
          {viewMode === 'envies' ? `Ajouter une envie` : `Ajouter un ${categoryLabel}`}
        </button>
        {isCottagecore && <>
          <LeafSmall width={15} rotate={-40} style={{ position:'absolute', left:-6,    top:-8,    zIndex:11, pointerEvents:'none' }} />
          <Flower    width={15} rotate={25}  style={{ position:'absolute', left:16,    top:-9,    zIndex:11, pointerEvents:'none' }} />
          <LeafBig   width={24} rotate={-20} style={{ position:'absolute', left:'42%', top:-12,   zIndex:11, pointerEvents:'none' }} />
          <Mushroom  width={22} rotate={5}   style={{ position:'absolute', right:-6,   top:-10,   zIndex:11, pointerEvents:'none' }} />
          <Flower    width={15} rotate={35}  style={{ position:'absolute', left:'54%', bottom:-7, zIndex:11, pointerEvents:'none' }} />
          <LeafSmall width={13} rotate={-45} style={{ position:'absolute', right:18,   bottom:-6, zIndex:11, pointerEvents:'none' }} />
        </>}
      </div>

      {sheetOpen && viewMode === 'collection' && (
        <AddMangaSheet onClose={() => setSheetOpen(false)} onSaved={fetchCollection} category={category} />
      )}
      {sheetOpen && viewMode === 'envies' && (
        <AddWishlistSheet onClose={() => setSheetOpen(false)} onSaved={fetchWishlist} category={category} />
      )}
      {shareOpen && (
        <ShareSheet
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  )
}
