import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import ContentSwap from '../components/ContentSwap'
import Pill from '../components/Pill'
import TopTabs, { UNDER_TOP_TABS } from '../components/TopTabs'
import RevealText from '../components/RevealText'
import { leaveOverlays, useBackClose } from '../hooks/useBackClose'
import AnimatedNumber from '../components/AnimatedNumber'
import { scrollToTop } from '../lib/scroll'
import { PAGE_EXIT, reducedMotion } from '../lib/motion'
import EmptyState from '../components/EmptyState'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { keep, recall } from '../lib/remember'
import { useMangaSearch } from '../hooks/useMangaSearch'
import { useComicsSearch } from '../hooks/useComicsSearch'
import { isPC } from '../hooks/usePC'
import AppHeader from '../components/AppHeader'
import { useTheme } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import BottomSheet from '../components/BottomSheet'
import Cover from '../components/Cover'
import CoverSheet from '../components/CoverSheet'
import MoreMenu from '../components/MoreMenu'
import ShelfPlace from '../components/ShelfWall'
import { ShareButton, ShareSheet } from '../components/Share'
import { useTabShares } from '../lib/shares'
import { TextField, FieldLabel } from '../components/FormFields'
import { FOND } from '../lib/visuels'
import { resizeImage } from '../lib/coverImage'
import { knownPlaces } from '../lib/shelves'
import { findSame, titleId } from '../lib/seriesMatch'

const CATEGORIES = ['Mangas', 'Comics']

function formatOwnedLabel(ownedArr, total) {
  const count = ownedArr.length
  if (total) return `${count} / ${total} tomes`
  return `${count} tome${count !== 1 ? 's' : ''}`
}

// Nombre de tomes affiché : le total connu ; une série en cours garde toujours quelques tomes d'avance
function shownTotal(item) {
  const all = [...(item.myOwned ?? []), ...(item.theirOwned ?? [])]
  const last = all.length ? Math.max(...all) : 0
  const base = item.total_volumes ?? last
  return item.ongoing ? Math.max(base, last + 5) : base
}

// Tomes présents dans la collection commune (les miens + ceux de la personne avec qui je partage)
const countOwned = (item, total) => new Set([...(item.myOwned ?? []), ...(item.theirOwned ?? [])].filter(n => n <= total)).size

// À qui est la série : ceux qui y ont au moins un tome (aucun tome nulle part : ceux qui l'ont dans leur liste)
function seriesOwners(item) {
  const mine = item.myOwned?.length > 0
  const theirs = item.theirOwned?.length > 0
  return mine || theirs ? { mine, theirs } : { mine: !!item.myItemId, theirs: !!item.theirItemId }
}

// ─── Filtres ──────────────────────────────────────────────────────────────────
const NO_FILTER = { owner: 'all', state: 'all' }
const STATES = [['all', 'Toutes'], ['buy', 'Tomes à acheter'], ['finished', 'Terminées']]
const ownerOptions = (partnerName) => [['all', 'Tous'], ['mine', 'Moi'], ['theirs', partnerName], ['both', 'Les deux']]

function matchesFilter(item, { owner, state }) {
  if (owner !== 'all') {
    const { mine, theirs } = seriesOwners(item)
    if (owner !== (mine && theirs ? 'both' : mine ? 'mine' : 'theirs')) return false
  }
  if (state === 'finished') return item.ongoing === false
  if (state === 'buy') {
    const total = shownTotal(item)
    return countOwned(item, total) < total
  }
  return true
}

function FilterChoice({ label, options, value, onChange }) {
  return (
    <div className="flex flex-col gap-2">
      <FieldLabel>{label}</FieldLabel>
      <div role="group" aria-label={label} className="relative flex flex-wrap gap-2">
        <Pill axis="xy" className="rounded-full bg-primary" />
        {options.map(([id, text]) => (
          <button
            key={id}
            data-on={value === id}
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={`relative h-11 px-4 max-w-full truncate rounded-full text-[13px] font-semibold border ${value === id ? 'text-on-primary border-transparent' : 'bg-soft text-dark border-line'}`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function FilterSheet({ value, partner, countFor, onApply, onClose }) {
  const [draft, setDraft] = useState(value)
  const count = countFor(draft)
  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[17px] tracking-tight font-semibold text-dark">Filtrer la collection</h2>
      {partner && (
        <FilterChoice label="À qui ?" options={ownerOptions(partner.name)} value={draft.owner} onChange={owner => setDraft(d => ({ ...d, owner }))} />
      )}
      <FilterChoice label="État" options={STATES} value={draft.state} onChange={state => setDraft(d => ({ ...d, state }))} />
      <div className="flex gap-3 mt-2">
        <button onClick={() => setDraft(NO_FILTER)} className="h-12 px-5 bg-soft text-primary font-semibold rounded-full">Réinitialiser</button>
        <button onClick={() => { onApply(draft); onClose() }} className="flex-1 h-12 bg-primary text-on-primary font-semibold rounded-full">
          {count ? `Voir ${count} série${count > 1 ? 's' : ''}` : 'Aucune série'}
        </button>
      </div>
    </BottomSheet>
  )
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

// ─── OwnerChoice ──────────────────────────────────────────────────────────────
// « Moi / prénom / Les deux », avec les couleurs des tomes
function OwnerChoice({ partnerName, mine, theirs, onPick, disabled }) {
  const choices = [
    { label: 'Moi', swatch: 'vol-mine', mine: true, theirs: false },
    { label: partnerName, swatch: 'bg-shared', mine: false, theirs: true },
    { label: 'Les deux', swatch: 'vol-both', mine: true, theirs: true },
  ]
  return (
    <div className="grid grid-cols-3 gap-2">
      {choices.map(c => {
        const on = c.mine === mine && c.theirs === theirs
        return (
          <button
            key={c.swatch}
            onClick={() => onPick({ mine: c.mine, theirs: c.theirs })}
            disabled={disabled}
            aria-pressed={on}
            className={`min-w-0 h-[84px] px-2 rounded-[18px] border flex flex-col items-center justify-center gap-2.5 text-[14px] font-medium text-dark disabled:opacity-40 ${on ? 'bg-soft border-dark' : 'bg-surface border-line'}`}
          >
            <span className={`w-6 h-6 rounded-[8px] ${c.swatch}`} />
            <span className="max-w-full truncate">{c.label}</span>
          </button>
        )
      })}
    </div>
  )
}

// ─── VolumeSheet ──────────────────────────────────────────────────────────────
// Collection partagée : à qui sont ces tomes (un ou plusieurs) ? Le choix vaut pour tous : « Camille » = à elle seule.
// S'il retire un tome à quelqu'un, il demande confirmation.
function VolumeSheet({ volumes, title, myOwned, theirOwned, partnerName, onSave, onClose }) {
  const [pending, setPending] = useState(null) // choix à confirmer
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const n = volumes[0]
  const several = volumes.length > 1
  const owned = volumes.some(v => myOwned.includes(v) || theirOwned.includes(v))
  const is = (choice) => volumes.every(v => myOwned.includes(v) === choice.mine && theirOwned.includes(v) === choice.theirs)
  const mine = is({ mine: true, theirs: false }) || is({ mine: true, theirs: true })
  const theirs = is({ mine: false, theirs: true }) || is({ mine: true, theirs: true })
  // Tomes que ce choix retire à chacun
  const lost = (choice) => ({
    mine: choice.mine ? [] : volumes.filter(v => myOwned.includes(v)),
    theirs: choice.theirs ? [] : volumes.filter(v => theirOwned.includes(v)),
  })

  const save = async (choice) => {
    setBusy(true)
    setFailed(false)
    const ok = await onSave(choice)
    setBusy(false)
    if (ok) onClose()
    else setFailed(true)
  }
  const pick = (choice) => {
    const gone = lost(choice) // figé ici : le texte ne bouge pas pendant l'enregistrement
    if (is(choice)) onClose()
    else if (gone.mine.length || gone.theirs.length) { setFailed(false); setPending({ ...choice, gone }) }
    else save(choice)
  }

  const error = failed && <p role="alert" className="text-[13px] text-danger">{several ? 'Certains tomes n’ont pas été enregistrés.' : 'Tome non enregistré.'} Réessaie dans un instant.</p>

  if (pending) {
    const { gone } = pending
    const list = gone.mine.length ? gone.mine : gone.theirs
    const from = gone.mine.length && gone.theirs.length ? 'de vos deux collections' : gone.mine.length ? 'de ta collection' : `de la collection de ${partnerName}`
    const only = pending.mine ? 'toi' : partnerName
    const what = list.length > 1 ? `${list.length} tomes de « ${title} » seront retirés ${from}` : `Le tome ${list[0]} de « ${title} » sera retiré ${from}`
    const then = !pending.mine && !pending.theirs ? '' : list.length > 1 ? ` : ils ne seront plus qu’à ${only}` : ` : il ne sera plus qu’à ${only}`
    return (
      <BottomSheet onClose={onClose}>
        <h2 className="text-[17px] tracking-tight font-semibold text-dark">{several ? `Changer à qui sont ces ${volumes.length} tomes ?` : `Retirer le tome ${n} ?`}</h2>
        <p className="text-[14px] text-muted leading-snug">{what}{then}.</p>
        {error}
        <div className="flex gap-3 mt-2">
          <button onClick={() => setPending(null)} disabled={busy} className="flex-1 h-12 bg-soft text-primary font-semibold rounded-full disabled:opacity-40">Annuler</button>
          <button onClick={() => save(pending)} disabled={busy} className="flex-1 h-12 bg-danger-strong text-white font-semibold rounded-full disabled:opacity-40">{several ? 'Confirmer' : 'Retirer'}</button>
        </div>
      </BottomSheet>
    )
  }

  return (
    <BottomSheet onClose={onClose}>
      <div>
        <h2 className="text-[17px] tracking-tight font-semibold text-dark">{several ? (owned ? `À qui sont ces ${volumes.length} tomes ?` : `Ajouter ${volumes.length} tomes pour`) : owned ? `À qui est le tome ${n} ?` : `Ajouter le tome ${n} pour`}</h2>
        <p className="text-[13px] text-muted mt-1 truncate">{title}</p>
      </div>
      <OwnerChoice partnerName={partnerName} mine={mine} theirs={theirs} onPick={pick} disabled={busy} />
      {error}
      {owned && !several && (
        <button onClick={() => pick({ mine: false, theirs: false })} disabled={busy} className="h-12 w-full rounded-full bg-soft text-danger font-semibold text-[14px] disabled:opacity-40">
          Retirer le tome
        </button>
      )}
    </BottomSheet>
  )
}

// ─── MangaCard ────────────────────────────────────────────────────────────────
function MangaCard({ item, items, onPlace, onDelete, onVolume, onEdit, onTotal, onCover, added = null, onOpened, onToggle, isCottagecore = false }) {
  const [open, setOpen] = useState(false) // true, ou 'place' pour descendre jusqu'à l'emplacement
  const [editOpen, setEditOpen] = useState(false)
  const [coverOpen, setCoverOpen] = useState(false)
  useBackClose(!!open, () => setOpen(false))
  // La page garde dans la liste la série dont la fiche est ouverte, même si elle sort du filtre
  useEffect(() => {
    if (!open) return
    onToggle(item.mal_id, true)
    return () => onToggle(item.mal_id, false)
  }, [!!open]) // eslint-disable-line react-hooks/exhaustive-deps
  // Fiche ouverte depuis la fenêtre d'ajout : série déjà là ('known'), ou qui vient d'être ajoutée ('new'),
  // et alors sur l'emplacement s'il reste à choisir
  useEffect(() => {
    if (!added) return
    setOpen(added === 'new' && !item.places?.length ? 'place' : true)
    onOpened()
  }, [added]) // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState(null) // tomes sélectionnés, null hors sélection
  useBackClose(!!picked, () => setPicked(null))
  const [confirm, setConfirm] = useState(null) // { type: 'volume', n } | { type: 'owner', n } | { type: 'several' } | { type: 'series' }
  const [editTitle, setEditTitle] = useState(item.title)
  const myOwned = item.myOwned ?? []
  const [ongoing, setOngoing] = useState(item.ongoing ?? true)
  const [displayMax, setDisplayMax] = useState(() => shownTotal(item))
  const ownedCount = countOwned(item, displayMax)
  const { mine: isMine, theirs: isTheirs } = seriesOwners(item)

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

  // Sélection de plusieurs tomes. Sans partage elle ne sert qu'à ajouter : les miens ne sont pas sélectionnables
  const locked = (n) => !item.partner && myOwned.includes(n)
  const missing = Array.from({ length: displayMax }, (_, i) => i + 1).filter(n => !myOwned.includes(n) && !item.theirOwned.includes(n))
  const allMissing = missing.length > 0 && missing.every(n => picked?.includes(n))
  const pickedLabel = !picked?.length ? 'Sélectionne des tomes'
    : picked.every(n => missing.includes(n)) ? `Ajouter ${picked.length} tome${picked.length > 1 ? 's' : ''}`
    : picked.length > 1 ? `Choisir à qui sont ces ${picked.length} tomes` : 'Choisir à qui est ce tome'

  const addPicked = async () => {
    if (item.partner) { setConfirm({ type: 'several' }); return }
    onVolume(item, picked, { mine: true })
    setPicked(null)
  }

  const toggleVolume = (n) => {
    if (picked) {
      setPicked(picked.includes(n) ? picked.filter(v => v !== n) : [...picked, n])
      return
    }
    if (item.partner) setConfirm({ type: 'owner', n })
    else if (myOwned.includes(n)) setConfirm({ type: 'volume', n })
    else onVolume(item, [n], { mine: true })
  }

  const changeDisplayMax = async (next) => {
    setDisplayMax(next)
    const id = item.myItemId ?? item.theirItemId
    if (!id) return
    onTotal(item, next)
    await supabase.from('manga_collection').update({ total_volumes: next }).eq('id', id)
  }

  const owners = (
    <>
      {isMine && (
        <span className="h-6 px-2.5 inline-flex items-center rounded-full border border-line text-[11px] font-medium text-muted whitespace-nowrap">Moi</span>
      )}
      {isTheirs && item.theirName && (
        <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-shared/15 text-[11px] font-medium text-shared whitespace-nowrap">{item.theirName}</span>
      )}
    </>
  )

  const actions = [
    item.myItemId && { label: 'Modifier le titre', onClick: () => { setEditTitle(item.title); setEditOpen(true) } },
    { label: 'Modifier la pochette', onClick: () => setCoverOpen(true) },
    item.myItemId && {
      label: ongoing ? 'Marquer terminée' : 'Marquer en cours',
      onClick: () => { setOngoing(!ongoing); onEdit(item.myItemId, { title: item.title, ongoing: !ongoing }) },
    },
    { label: 'Retirer le dernier tome', onClick: () => changeDisplayMax(Math.max(displayMax - 1, myOwned.length > 0 ? Math.max(...myOwned) : 0)) },
    item.myItemId && { label: 'Supprimer la série', onClick: () => setConfirm({ type: 'series' }), danger: true },
  ]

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
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {owners}
            {/* Aucun emplacement sur les étagères (rien à ranger tant qu'il n'y a pas de tome) */}
            {ownedCount > 0 && item.places?.length === 0 && (
              <span className="h-6 px-2.5 inline-flex items-center gap-1.5 rounded-full border border-dashed border-line-strong text-[11px] font-medium text-dark whitespace-nowrap">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 4v16M20 4v16M4 9h16M4 17h16" /></svg>
                À ranger
              </span>
            )}
          </div>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
      </div>

      {/* ── Écran détail : résumé et actions, tous les tomes, emplacement ── */}
      {open && (
        <div className="fixed inset-0 z-50 bg-base flex flex-col pc:left-side" role="dialog" aria-modal="true" aria-label={item.title}>
          <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center gap-3 px-4 glass-header pc:px-gut">
            <button
              onClick={() => setOpen(false)}
              className="w-11 h-11 shrink-0 rounded-full bg-surface border border-line flex items-center justify-center text-dark"
              aria-label="Retour"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            </button>
            <h1 className="flex-1 min-w-0 text-[18px] pc:text-[24px] font-semibold tracking-tight text-dark truncate"><RevealText text={item.title} /></h1>
          </header>

          <div className="flex-1 overflow-y-auto">
            <div className={`max-w-xl mx-auto px-4 pt-[92px] ${picked ? 'pb-28' : 'pb-10'} flex flex-col gap-4 pc-wide pc:grid pc:grid-cols-2 pc:items-start`}>
              <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
              {/* Résumé + menu des actions */}
              <section className="relative rounded-[24px] bg-surface border border-line p-5">
                <div className="flex gap-4 items-center">
                  <button onClick={() => setCoverOpen(true)} aria-label="Modifier la pochette" className="relative shrink-0 rounded-[14px]">
                    <Cover url={item.cover_url} title={item.title} className="w-[72px] h-[100px] rounded-[14px] text-[26px]" />
                    <span className="absolute -right-1.5 -bottom-1.5 w-7 h-7 rounded-full bg-elevated border border-line-strong text-dark flex items-center justify-center">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg>
                    </span>
                  </button>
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
                </div>
                <MoreMenu label="Actions de la série" actions={actions} className="!absolute top-2 right-2" />
              </section>

              {/* Tomes */}
              <section className="rounded-[24px] bg-surface border border-line p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[12px] text-muted">Tomes</h2>
                  <button
                    onClick={() => setPicked(picked ? null : [])}
                    className="h-9 -my-2 px-3.5 rounded-full bg-soft text-[12px] font-medium text-dark"
                  >
                    {picked ? 'Annuler' : 'Sélectionner'}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3 mt-2 min-h-[20px]">
                  <p className="text-[11px] text-accent">{picked ? item.partner ? 'Touche les tomes voulus' : 'Touche les tomes à ajouter' : item.partner ? 'Touche un tome pour choisir à qui il est' : 'Touche un tome pour le cocher'}</p>
                  {picked && missing.length > 0 && (
                    <button onClick={() => setPicked(allMissing ? picked.filter(n => !missing.includes(n)) : [...new Set([...picked, ...missing])])} className="relative !min-h-0 h-5 after:absolute after:-inset-3 text-[12px] font-medium text-dark underline underline-offset-4 whitespace-nowrap">
                      {allMissing ? 'Désélectionner' : 'Tous les manquants'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-6 pc:grid-cols-8 gap-2 mt-3">
                  {Array.from({ length: displayMax }, (_, i) => i + 1).map(n => (
                    <button
                      key={n}
                      data-cell={Math.min(Math.floor((n - 1) / 6) + ((n - 1) % 6), 8)}
                      onClick={() => toggleVolume(n)}
                      disabled={!!picked && locked(n)}
                      aria-pressed={picked ? picked.includes(n) : myOwned.includes(n) || item.theirOwned.includes(n)}
                      className={`h-11 flex items-center justify-center rounded-[12px] text-[15px] font-semibold transition-[background-color,opacity] ${chipStyle(n)} ${!picked ? '' : picked.includes(n) ? `ring-2 ring-dark ring-offset-1 ring-offset-surface ${myOwned.includes(n) || item.theirOwned.includes(n) ? '' : '!text-dark'}` : locked(n) ? 'opacity-25' : ''}`}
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
                  {item.partner && <>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-shared" />À {item.partner.name}</span>
                    <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] vol-both" />Aux deux</span>
                  </>}
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-soft" />Manquant</span>
                </div>
              </section>

              </div>

              {/* Emplacement sur les étagères (à droite sur PC) */}
              <ShelfPlace item={item} items={items} onSave={onPlace} reveal={open === 'place'} />
            </div>
          </div>

          {picked && (
            <div className="absolute bottom-4 inset-x-4 z-10">
              <button
                onClick={addPicked}
                disabled={!picked.length}
                className="w-full max-w-xl mx-auto block h-12 bg-primary text-on-primary font-semibold text-[14px] rounded-full disabled:bg-elevated disabled:text-muted disabled:border disabled:border-line"
              >
                {pickedLabel}
              </button>
            </div>
          )}
        </div>
      )}

      {confirm?.type === 'several' && picked && (
        <VolumeSheet
          volumes={picked}
          title={item.title}
          myOwned={myOwned}
          theirOwned={item.theirOwned}
          partnerName={item.partner.name}
          onSave={async choice => {
            const ok = await onVolume(item, picked, choice)
            if (ok) setPicked(null)
            return ok
          }}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.type === 'volume' && (
        <ConfirmSheet
          title={`Supprimer le tome ${confirm.n} ?`}
          message={`Le tome ${confirm.n} de « ${item.title} » sera retiré de ta collection.`}
          onConfirm={() => onVolume(item, [confirm.n], { mine: false })}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm?.type === 'owner' && (
        <VolumeSheet
          volumes={[confirm.n]}
          title={item.title}
          myOwned={myOwned}
          theirOwned={item.theirOwned}
          partnerName={item.partner.name}
          onSave={choice => onVolume(item, [confirm.n], choice)}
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

      {coverOpen && (
        <CoverSheet
          title={item.title}
          url={item.cover_url}
          category={item.category}
          partnerName={item.partner?.name}
          onSave={url => onCover(item, url)}
          onClose={() => setCoverOpen(false)}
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

// ─── AddMangaSheet ────────────────────────────────────────────────────────────
function AddMangaSheet({ onClose, onAdd, onOpen, category, known, partner }) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [owned, setOwned] = useState([])
  const [owner, setOwner] = useState({ mine: true, theirs: false }) // pour qui, si la collection est partagée
  const [saving, setSaving] = useState(false)
  const [started, setStarted] = useState(false)
  const [saveError, setSaveError] = useState(null)

  const mangaSearch = useMangaSearch(category === 'Comics' ? '' : query)
  const comicsSearch = useComicsSearch(category === 'Comics' ? query : '')
  const { results, loading: searching, error: searchError } = category === 'Comics' ? comicsSearch : mangaSearch

  // Une série déjà dans la collection (la mienne ou celle de l'autre) ne s'ajoute pas une 2e fois : on ouvre sa fiche.
  // Le nom tapé peut aussi être un autre nom d'un résultat déjà possédé (« Attack on Titan »).
  const typed = { mal_id: titleId(query.trim()), title: query.trim() }
  const typedSame = findSame(known, typed)
    ?? results.map(m => findSame([{ mal_id: 0, title: m.title }, ...(m.names ?? []).map(title => ({ mal_id: 0, title }))], typed) && findSame(known, m)).find(Boolean)
  // La fenêtre se ferme d'abord : son retour d'historique refermerait la fiche qui s'ouvre
  const openKnown = (item) => leaveOverlays(() => onOpen(item.mal_id))

  const handleSelect = (manga) => {
    setSelected(manga)
    setStarted(false)
    setOwned([])
    setQuery('')
  }

  const handleCreateManual = () => {
    setSelected({ mal_id: titleId(query.trim()), title: query.trim(), volumes: null, ongoing: false, cover_url: null })
    setStarted(false)
    setOwned([])
  }

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await resizeImage(file)
      setSaveError(null)
      setSelected(prev => ({ ...prev, cover_url: dataUrl }))
    } catch {
      setSaveError('Cette image ne peut pas être lue. Essaie avec un JPEG ou un PNG.')
    }
  }

  // Le titre a pu être modifié, ou l'autre ajouter la série entre-temps. Plus de contrôle une fois l'ajout lancé :
  // la série est alors dans la collection, et on doit pouvoir réessayer si une partie a échoué.
  const same = selected && !started && findSame(known, selected)

  const handleSave = async () => {
    if (!selected || same || owned.length === 0) return
    setSaving(true)
    setStarted(true)
    setSaveError(null)
    const error = await onAdd({
      mal_id: selected.mal_id, title: selected.title, cover_url: selected.cover_url,
      total_volumes: selected.volumes, ongoing: selected.ongoing, category, partner,
      myItemId: null, theirItemId: null,
    }, owned, owner)
    setSaving(false)
    if (error) setSaveError(error)
    else leaveOverlays(() => onOpen(selected.mal_id, true))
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
              {results.map(m => {
                const mine = findSame(known, m)
                return (
                <li key={m.mal_id}>
                  <button onClick={() => (mine ? openKnown(mine) : handleSelect(m))} className="flex items-center gap-3 w-full py-3 text-left">
                    {m.cover_url
                      ? <img src={m.cover_url} alt={m.title} className="w-10 h-14 object-cover rounded-[6px] shrink-0" />
                      : <div className="w-10 h-14 bg-soft rounded-[6px] shrink-0" />
                    }
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-medium text-dark">{m.title}</p>
                      <p className="text-[12px] text-muted">
                        {isComics
                          ? (m.author ?? 'Auteur inconnu')
                          : (m.novel ? 'Roman · ' : '') + (m.volumes ? `${m.volumes} tome${m.volumes > 1 ? 's' : ''}${m.ongoing ? ' parus' : ''}` : m.ongoing ? 'En cours' : 'Terminé')
                        }
                      </p>
                    </div>
                    {mine && <span className="shrink-0 h-6 px-2.5 inline-flex items-center rounded-full bg-soft text-[11px] font-medium text-dark whitespace-nowrap">Déjà ajouté</span>}
                  </button>
                </li>
                )
              })}
            </ul>
          )}
          {query.trim() && (
            <button
              onClick={() => (typedSame ? openKnown(typedSame) : handleCreateManual())}
              className="w-full h-11 border border-dashed border-accent rounded-[12px] text-[13px] font-medium text-primary"
            >
              {typedSame ? `Déjà ajouté : ouvrir « ${typedSame.title} »` : `Créer « ${query.trim()} » manuellement`}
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
                onChange={e => setSelected(prev => ({ ...prev, title: e.target.value, renamed: true }))}
                className="w-full text-[15px] font-semibold text-dark bg-transparent outline-none border-b border-accent pb-0.5 truncate"
              />
              <p className="text-[12px] text-primary mt-1">
                {selected.volumes
                    ? `${selected.volumes} tome${selected.volumes > 1 ? 's' : ''} ${selected.ongoing ? 'parus' : 'au total'}`
                    : selected.ongoing ? 'Nombre de tomes inconnu' : 'Terminé'
                }
              </p>
              {!selected.cover_url && <p className="text-[11px] text-accent mt-0.5">Toucher pour ajouter une image</p>}
            </div>
            <button onClick={() => setSelected(null)} className="text-muted text-[12px] underline shrink-0">Changer</button>
          </div>
          <VolumeGrid owned={owned} total={selected.volumes} ongoing={selected.ongoing} onChange={setOwned} />
          {partner && (
            <div className="flex flex-col gap-2">
              <FieldLabel>Pour qui ?</FieldLabel>
              <OwnerChoice partnerName={partner.name} mine={owner.mine} theirs={owner.theirs} onPick={setOwner} disabled={saving} />
            </div>
          )}
          {same && <p role="alert" className="text-[13px] text-danger">« {same.title} » est déjà dans la collection.</p>}
          {saveError && <p role="alert" className="text-[13px] text-danger">{saveError}</p>}
          {same ? (
            <button onClick={() => openKnown(same)} className="h-12 w-full bg-primary text-on-primary font-semibold text-[15px] rounded-full">
              Ouvrir sa fiche
            </button>
          ) : <button
            onClick={handleSave}
            disabled={saving || owned.length === 0}
            className="h-12 w-full bg-primary text-on-primary font-semibold text-[15px] rounded-full disabled:opacity-40"
          >
            {saving ? 'Enregistrement...' : owned.length === 0 ? 'Sélectionne au moins un tome' : !owner.theirs ? 'Ajouter à ma collection' : owner.mine ? 'Ajouter à nos deux collections' : `Ajouter pour ${partner.name}`}
          </button>}
        </>
      )}
    </BottomSheet>
  )
}

function CollectionShareSheet({ user, onChange, onClose }) {
  const shares = useTabShares('collection_shares', user, onChange)
  return <ShareSheet title="Partager la collection" onClose={onClose} userId={user?.id} addLabel="Inviter" {...shares} />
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
  const [partner, setPartner] = useState(null) // { id, name } : avec qui la collection est partagée
  const [elsewhere, setElsewhere] = useState([]) // séries des autres catégories : elles sont sur le même mur
  const [loading, setLoading] = useState(() => !recall('collection.Mangas'))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [added, setAdded] = useState(null) // { id, as } : série dont la fiche doit s'ouvrir
  const [shareOpen, setShareOpen] = useState(false)
  const [category, setCategory] = useState('Mangas')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(NO_FILTER)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [openId, setOpenId] = useState(null) // série dont la fiche est ouverte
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
      supabase.from('manga_collection').select('*').eq('user_id', user.id).eq('category', category).order('created_at', { ascending: false }),
      supabase.from('collection_shares').select('owner_id').eq('shared_with_id', user.id).eq('status', 'accepted').order('created_at'),
    ])

    const ownerIds = shares?.map(s => s.owner_id) ?? []
    let sharedItems = [], ownerProfiles = []

    if (ownerIds.length > 0) {
      const [{ data: shared }, { data: profiles }] = await Promise.all([
        supabase.from('manga_collection').select('*').in('user_id', ownerIds).eq('category', category),
        supabase.from('profiles').select('id, display_name, first_name, last_name').in('id', ownerIds),
      ])
      sharedItems = shared ?? []
      ownerProfiles = profiles ?? []
    }

    // Avec qui choisir à qui est un tome : la personne qui a déjà la série, sinon la première qui partage
    const person = (id) => ({ id, name: displayName(ownerProfiles.find(p => p.id === id)) })
    const partner = ownerIds.length ? person(ownerIds[0]) : null

    const byMalId = {}
    for (const it of (myItems ?? [])) {
      byMalId[it.mal_id] = {
        mal_id: it.mal_id, title: it.title, cover_url: it.cover_url,
        total_volumes: it.total_volumes, ongoing: it.ongoing, category: it.category,
        myItemId: it.id, myOwned: it.owned_volumes ?? [],
        theirItemId: null, theirOwned: [], theirName: null, partner,
        places: knownPlaces(it.places),
      }
    }
    for (const it of sharedItems) {
      const owner = person(it.user_id)
      if (byMalId[it.mal_id]) {
        byMalId[it.mal_id].theirItemId = it.id
        byMalId[it.mal_id].theirOwned = it.owned_volumes ?? []
        byMalId[it.mal_id].theirName = owner.name
        byMalId[it.mal_id].partner = owner
        if (!byMalId[it.mal_id].places.length) byMalId[it.mal_id].places = knownPlaces(it.places)
      } else {
        byMalId[it.mal_id] = {
          mal_id: it.mal_id, title: it.title, cover_url: it.cover_url,
          total_volumes: it.total_volumes, ongoing: it.ongoing, category: it.category,
          myItemId: null, myOwned: [],
          theirItemId: it.id, theirOwned: it.owned_volumes ?? [], theirName: owner.name, partner: owner,
          places: knownPlaces(it.places),
        }
      }
    }

    if (turn !== lastFetch.current) return // onglet changé entre-temps : réponse périmée
    setMangas(Object.values(byMalId))
    setPartner(partner)
    setLoading(false)

    const { data: rest } = await supabase.from('manga_collection')
      .select('user_id, mal_id, title, owned_volumes, places').in('user_id', [user.id, ...ownerIds]).neq('category', category)
    if (turn !== lastFetch.current) return
    const others = {}
    for (const it of (rest ?? [])) {
      const o = (others[it.mal_id] ??= { mal_id: it.mal_id, title: it.title, myOwned: [], theirOwned: [], places: [] })
      if (it.user_id === user.id) o.myOwned = it.owned_volumes ?? []
      else o.theirOwned = [...o.theirOwned, ...(it.owned_volumes ?? [])]
      if (it.user_id === user.id || !o.places.length) o.places = it.places?.length ? knownPlaces(it.places) : o.places
    }
    setElsewhere(Object.values(others))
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

  useEffect(() => { setAdded(null) }, [category, viewMode])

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

  // Mes tomes : la liste est relue juste avant d'écrire, l'autre personne peut l'avoir changée entre-temps
  const saveMyVolumes = async (item, volumes, owned) => {
    const { data: row, error } = await supabase.from('manga_collection')
      .select('id, owned_volumes').eq('user_id', user.id).eq('mal_id', item.mal_id).maybeSingle()
    if (error) return null
    const others = (row?.owned_volumes ?? []).filter(v => !volumes.includes(v))
    const next = owned ? [...others, ...volumes].sort((a, b) => a - b) : others
    const { data } = row
      ? await supabase.from('manga_collection').update({ owned_volumes: next }).eq('id', row.id).select('id').single()
      : await supabase.from('manga_collection').insert({
        user_id: user.id, mal_id: item.mal_id, title: item.title,
        total_volumes: item.total_volumes, owned_volumes: next,
        cover_url: item.cover_url, ongoing: item.ongoing,
        category: item.category ?? category,
      }).select('id').single()
    return data && { myItemId: data.id }
  }

  // Les tomes de l'autre : sa ligne n'est modifiable que par la fonction SQL, un tome par appel.
  // Le premier appel passe seul (il crée la série chez l'autre si besoin), les suivants ensemble.
  const savePartnerVolumes = async (item, volumes, owned) => {
    const save = async (n) => {
      const { data } = await supabase.rpc('set_partner_volume', { p_person: item.partner.id, p_mal_id: item.mal_id, p_volume: n, p_owned: owned })
      return data
    }
    const [first, ...rest] = volumes
    const id = await save(first)
    if (!id || (await Promise.all(rest.map(save))).some(r => !r)) return null
    return { theirItemId: id, theirName: item.partner.name }
  }

  // À qui sont ces tomes : { mine, theirs }, non précisé = inchangé. Une écriture à la fois, pour que des touches rapides ne s'écrasent pas.
  const writes = useRef(Promise.resolve())
  const handleVolumes = (item, volumes, { mine, theirs }) => {
    const change = (fn) => setMangas(prev => prev.map(m => m.mal_id === item.mal_id ? { ...m, ...fn(m) } : m))
    const mark = (key, list, owned) => change(m => {
      const others = m[key].filter(v => !list.includes(v))
      return { [key]: owned ? [...others, ...list].sort((a, b) => a - b) : others }
    })
    // Les ajouts d'abord : si la suite échoue, le tome n'a disparu de nulle part
    const steps = [['myOwned', mine, saveMyVolumes], ['theirOwned', theirs, savePartnerVolumes]]
      .filter(([, owned]) => owned !== undefined)
      .map(([key, owned, save]) => [key, owned, save, volumes.filter(n => item[key].includes(n) !== owned)])
      .filter(([, , , list]) => list.length)
      .sort((a, b) => b[1] - a[1])
    // Collection non partagée : la case change tout de suite, sans attendre l'enregistrement
    if (!item.partner) for (const [key, owned, , list] of steps) mark(key, list, owned)

    const run = async () => {
      for (const [key, owned, save, list] of steps) {
        const saved = await save(item, list, owned).catch(() => null)
        if (!saved) {
          mark(key, list, !owned)
          if (list.length > 1) fetchCollection() // une partie a pu passer
          return false
        }
        change(() => saved)
        mark(key, list, owned)
      }
      return true
    }
    const result = writes.current.then(run)
    writes.current = result
    return result
  }

  // Nouvelle série (ou tomes en plus d'une série connue) pour moi, l'autre ou les deux. Renvoie un message d'erreur, ou null.
  // La fonction SQL crée la série chez l'autre d'après ma ligne : si elle n'est que pour l'autre,
  // ma ligne sert de modèle le temps de l'ajout, puis elle est retirée.
  const handleAdd = (item, volumes, { mine, theirs }) => {
    const run = async () => {
      if (mine && !await saveMyVolumes(item, volumes, true).catch(() => null)) return 'Série non enregistrée. Réessaie dans un instant.'
      if (theirs) {
        const model = !mine && !item.myItemId && !item.theirItemId
          ? await saveMyVolumes(item, [], true).catch(() => null)
          : null
        const saved = await savePartnerVolumes(item, volumes, true).catch(() => null)
        // Seulement si elle est restée vide : l'autre a pu m'y ajouter un tome entre-temps
        if (model) await supabase.from('manga_collection').delete().eq('id', model.myItemId).eq('owned_volumes', '{}')
        if (!saved) {
          fetchCollection() // une partie a pu passer
          return mine ? `Ajouté chez toi, mais pas chez ${item.partner.name}. Réessaie dans un instant.` : 'Série non enregistrée. Réessaie dans un instant.'
        }
      }
      fetchCollection()
      return null
    }
    const result = writes.current.then(run)
    writes.current = result
    return result
  }

  // Même mur pour les deux : la fonction SQL écrit l'emplacement sur la ligne de chacun
  const handlePlace = async (item, places) => {
    const { data, error } = await supabase.rpc('set_collection_places', { p_mal_id: item.mal_id, p_places: places })
    if (error || !data) return false
    const put = list => list.map(m => m.mal_id === item.mal_id ? { ...m, places } : m)
    setMangas(put)
    setElsewhere(put)
    return true
  }

  const handleEdit = async (id, { title, ongoing }) => {
    await supabase.from('manga_collection').update({ title, ongoing }).eq('id', id)
    setMangas(prev => prev.map(m => m.myItemId === id ? { ...m, title, ongoing } : m))
  }

  const handleTotal = (item, total_volumes) =>
    setMangas(prev => prev.map(m => m.mal_id === item.mal_id ? { ...m, total_volumes } : m))

  // Même pochette pour les deux : la fonction SQL l'écrit sur la ligne de chacun.
  // Renvoie true, 'mine' (changée pour moi seulement) ou false.
  const handleCover = async (item, cover_url) => {
    const put = () => setMangas(prev => prev.map(m => m.mal_id === item.mal_id ? { ...m, cover_url } : m))
    const { data, error } = await supabase.rpc('set_collection_cover', { p_mal_id: item.mal_id, p_cover: cover_url })
    if (!error && data) { put(); return true }
    // Fonction pas encore ajoutée dans Supabase : au moins ma ligne
    if (error?.code !== 'PGRST202' || !item.myItemId) return false
    const { data: row } = await supabase.from('manga_collection').update({ cover_url }).eq('id', item.myItemId).select('id').maybeSingle()
    if (!row) return false
    put()
    return item.partner ? 'mine' : true
  }

  // Ordre alphabétique (sans tenir compte des accents ni des majuscules, « Tome 2 » avant « Tome 10 »)
  const found = useMemo(() => {
    const q = search.trim().toLowerCase()
    return mangas
      .filter(m => !q || m.mal_id === openId || m.title.toLowerCase().includes(q))
      .sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base', numeric: true }))
  }, [mangas, search, openId])

  // Sans partage, « À qui ? » n'est pas proposé : un choix fait avant l'arrêt du partage ne compte plus
  const owner = partner ? filter.owner : 'all'
  const { state } = filter
  const activeFilters = [
    owner !== 'all' && { key: 'owner', text: `À qui : ${ownerOptions(partner.name).find(([id]) => id === owner)[1]}` },
    state !== 'all' && { key: 'state', text: STATES.find(([id]) => id === state)[1] },
  ].filter(Boolean)
  const filtered = useMemo(() => found.filter(m => m.mal_id === openId || matchesFilter(m, { owner, state })), [found, openId, owner, state])

  const onWall = useMemo(() => [...mangas, ...elsewhere], [mangas, elsewhere])

  const categoryLabel = category === 'Mangas' ? 'manga' : category.toLowerCase()

  return (
    <div className="relative min-h-dvh bg-base overflow-x-clip">
      <div className="absolute -top-10 -left-10 w-64 h-64 rounded-full bg-[#c4b5fd] opacity-20 blur-3xl blob pointer-events-none" />
      <div className="absolute top-32 right-0 w-56 h-56 rounded-full bg-[#a5f3fc] opacity-10 blur-3xl blob pointer-events-none" />

      <AppHeader title="Collection" right={<ShareButton label="Partager la collection" shared={mangas.some(m => m.theirName)} onClick={() => setShareOpen(true)} />} />

      <main className="relative pt-[92px] pb-28 px-4 pc:px-8 pc:pb-10">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page">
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

          {/* Collection / Envies. PC : sélecteur, recherche et catégorie sur une seule ligne collante */}
          <div className="contents pc:flex pc:items-center pc:gap-3 pc:sticky pc:top-[92px] pc:z-20">
          <TopTabs label="Vue" value={viewMode} onChange={mode => { setViewMode(mode); scrollToTop() }} options={[['collection', 'Collection'], ['envies', 'Envies']]} />

          {/* Recherche + catégorie : restent sous le sélecteur quand on fait défiler */}
          <div className={`sticky ${UNDER_TOP_TABS} z-20 flex gap-2 pc:static pc:flex-1`}>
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
          </div>

          <ContentSwap id={viewMode === 'collection' ? `collection|${category}|${owner}|${state}` : `envies|${category}`} className="flex flex-col gap-3">
          {/* Filtres actifs : toucher pour retirer */}
          {viewMode === 'collection' && !loading && activeFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13px] text-muted mr-1">{filtered.length} série{filtered.length > 1 ? 's' : ''}</p>
              {activeFilters.map(({ key, text }) => (
                <button key={key} onClick={() => setFilter(f => ({ ...f, [key]: 'all' }))} aria-label={`Retirer le filtre ${text}`}
                  className="relative !min-h-0 h-8 pl-3 pr-2.5 max-w-full inline-flex items-center gap-1.5 rounded-full bg-soft border border-line text-[12px] font-medium text-dark after:absolute after:-inset-y-1.5 after:inset-x-0">
                  <span className="truncate">{text}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="shrink-0" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              ))}
            </div>
          )}
          {viewMode === 'collection' ? (
            loading ? (
              <div className="h-[120px] rounded-[24px] bg-surface border border-line animate-pulse" />
            ) : filtered.length === 0 && activeFilters.length > 0 && mangas.length > 0 ? (
              <div className="flex flex-col gap-3">
                <EmptyState kicker="Filtres" title="Aucune série" subtitle={search.trim() ? 'Aucune série ne correspond à la recherche et aux filtres.' : 'Aucune série ne correspond à ces filtres.'} />
                <button onClick={() => setFilter(NO_FILTER)} className="h-11 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark">Retirer les filtres</button>
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                kicker={search ? 'Recherche' : categoryLabel}
                title={search ? 'Aucun résultat' : 'Collection vide'}
                subtitle={search ? 'Essaie un autre titre.' : `Ajoute ta première série avec le bouton ${isPC() ? 'en haut' : 'en bas'}.`}
              />
            ) : (
              <div className="flex flex-col gap-3 pc:grid pc:grid-cols-2 xl:grid-cols-3 pc:items-start">
                {filtered.map((item, _idx) => (
                  <MangaCard key={item.mal_id} item={{ ...item, _decoIdx: _idx % 4 }} items={onWall} onPlace={handlePlace} onDelete={handleDelete} onVolume={handleVolumes} onEdit={handleEdit} onTotal={handleTotal} onCover={handleCover} added={item.mal_id === added?.id ? added.as : null} onOpened={() => setAdded(null)} onToggle={(id, isOpen) => setOpenId(cur => isOpen ? id : cur === id ? null : cur)} isCottagecore={isCottagecore} />
                ))}
              </div>
            )
          ) : (
            wishlistLoading ? (
              <div className="h-[64px] rounded-[20px] bg-surface border border-line animate-pulse" />
            ) : wishlist.length === 0 ? (
              <EmptyState kicker="Envies" title="Aucune envie" subtitle="Note ici les séries que tu veux acheter." />
            ) : (
              <div className="flex flex-col gap-2 pc:grid pc:grid-cols-2 xl:grid-cols-3 pc:gap-3 pc:items-start">
                {wishlist.map(item => (
                  <WishlistCard key={item.id} item={item} onDelete={handleDeleteWish} isCottagecore={isCottagecore} />
                ))}
              </div>
            )
          )}
          </ContentSwap>
        </div>
      </main>

      {/* Fixes en bas : ajout + filtres (à cet endroit à la demande de l'utilisateur) */}
      <div className="fixed bottom-4 left-4 right-4 z-10 flex gap-2 pc-action [--slot:104px]" style={{ height: 48 }}>
        <button
          onClick={() => setSheetOpen(true)}
          className={`flex-1 min-w-0 h-full bg-primary text-on-primary font-semibold text-[14px] rounded-full${isCottagecore ? ' cc-border border-2' : ''}`}
        >
          {viewMode === 'envies' ? `Ajouter une envie` : `Ajouter un ${categoryLabel}`}
        </button>
        {viewMode === 'collection' && (
          <button
            onClick={() => setFiltersOpen(true)}
            aria-label={activeFilters.length ? `Filtres (${activeFilters.length} actif${activeFilters.length > 1 ? 's' : ''})` : 'Filtres'}
            className={`relative w-12 h-12 shrink-0 rounded-full flex items-center justify-center border shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)] ${activeFilters.length ? 'bg-primary text-on-primary border-transparent' : 'bg-elevated text-dark border-line-strong'}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            {activeFilters.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-aurora text-black text-[11px] font-bold flex items-center justify-center">{activeFilters.length}</span>
            )}
          </button>
        )}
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
        <AddMangaSheet onClose={() => setSheetOpen(false)} onAdd={handleAdd} onOpen={(id, isNew) => { setSearch(''); setFilter(NO_FILTER); setAdded({ id, as: isNew ? 'new' : 'known' }) }} category={category} known={mangas} partner={partner} />
      )}
      {sheetOpen && viewMode === 'envies' && (
        <AddWishlistSheet onClose={() => setSheetOpen(false)} onSaved={fetchWishlist} category={category} />
      )}
      {filtersOpen && (
        <FilterSheet
          value={{ owner, state }}
          partner={partner}
          countFor={f => found.filter(m => matchesFilter(m, f)).length}
          onApply={f => { setFilter(f); scrollToTop() }}
          onClose={() => setFiltersOpen(false)}
        />
      )}
      {shareOpen && (
        <CollectionShareSheet user={user} onClose={() => setShareOpen(false)} onChange={fetchCollection} />
      )}
    </div>
  )
}
