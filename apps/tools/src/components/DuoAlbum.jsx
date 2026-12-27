import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { useTheme } from '../contexts/ThemeContext'
import { useBackClose } from '../hooks/useBackClose'
import { useProfile } from '../hooks/useProfile'
import { Img, autoSharePhotos, isServerPhoto } from '../lib/photos'
import { notify, personFirstName, personInitials, personName } from '../lib/globalShare'
import {
  DUO_NAME_MAX, addDuoGame, addDuoPhoto, deleteDuoGame, duoError, duoTaken, fetchDuoGames, fetchDuoGoals, fetchDuoPeople,
  notifyPartner, removeDuoPhoto, renameDuoGame, setDuoPhotoDate,
} from '../lib/duo'
import { toDateStr } from '../lib/date'
import { useSharePeople } from '../lib/shares'
import AnimatedNumber from './AnimatedNumber'
import { DisableGoal } from './GoalOff'
import BottomSheet from './BottomSheet'
import { ShareSheet } from './Share'
import EmptyState from './EmptyState'
import HoloStamp, { useHoloShift, useTilt } from './HoloStamp'
import { ICON_SCALE } from './GameLogo'
import { PhotoViewer } from '../pages/Timeline'
import { FOND_BAS } from '../lib/visuels'
import { AURORE, teinte } from '../lib/palette'

// Objectif à deux : des jeux en polaroids (4 par ligne), chacun à compléter par une ou plusieurs photos des deux personnes.
// Le tampon holographique porte les initiales de la personne qui a ajouté la photo.

const CORAL = teinte('#FF5A5F')
const NOMIN = { minWidth: 0, minHeight: 0 }
const INPUT = 'h-12 w-full rounded-[14px] bg-soft border border-line px-3.5 text-[15px] text-dark outline-none placeholder:text-muted/50'

// Petit décalage propre à chaque jeu : angle du polaroid, reflets du tampon
const seed = (id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997
const longDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const ringDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.')
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`

const Camera = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.4" />
  </svg>
)

export function DuoIcon({ size = 44 }) {
  const id = `duo-${size}`
  const inner = size * ICON_SCALE
  return (
    <div className="shrink-0 rounded-full bg-surface border border-line flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={inner} height={inner} viewBox="1 1 22 22" fill="none" stroke={`url(#${id})`} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
            <stop offset="0" stopColor={AURORE[0]} /><stop offset="0.5" stopColor={AURORE[2]} /><stop offset="1" stopColor={AURORE[3]} />
          </linearGradient>
        </defs>
        <rect x="3" y="2" width="18" height="20" rx="2.4" />
        <path d="M3 17h18" />
        <circle cx="8.8" cy="8" r="1.9" /><circle cx="15.2" cy="8" r="1.9" />
        <path d="M5.8 13.8a3 3 0 0 1 6 0M12.2 13.8a3 3 0 0 1 6 0" />
      </svg>
    </div>
  )
}

// ─── Carte de l'accueil ──────────────────────────────────────────────────────

export function DuoTile({ goal, games, onOpen }) {
  const { dark: kaizen } = useTheme()
  const withPhoto = games.filter(g => g.photos.length)
  const last = games.flatMap(g => g.photos).sort((a, b) => (a.photo_at < b.photo_at ? 1 : -1)).slice(0, 3)
  const left = games.length - withPhoto.length
  return (
    <button
      onClick={onOpen}
      className={`relative w-full h-full text-left rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'fond fond-bas' : ''}`}
      style={{ minHeight: 184, ...(kaizen ? { backgroundImage: `url(${FOND_BAS})` } : {}) }}
    >
      {kaizen && <div className="voile absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
      <div className="relative p-5 flex flex-col h-full">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit max-w-full truncate">{goal.title}{goal.partner ? ` · avec ${personFirstName(goal.partner)}` : ''}</p>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex-1 min-w-0">
            <p className="text-[44px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={withPhoto.length} /><span className="text-[16px] text-muted font-medium ml-1">/ {games.length}</span></p>
            <p className="text-[13px] text-muted mt-1">jeux avec votre photo</p>
          </div>
          {last.length ? (
            <div className="relative w-[116px] h-[80px] shrink-0">
              {last.map((p, i) => (
                <span key={p.photo} className="polaroid absolute top-1 w-[56px] rounded-[4px] p-[4px] pb-[12px]" style={{ left: i * 28, transform: `rotate(${[-8, 3, 9][i]}deg)` }}>
                  <Img src={p.photo} thumb className="w-full aspect-square object-cover rounded-[2px]" />
                </span>
              ))}
            </div>
          ) : <DuoIcon size={72} />}
        </div>
        <div className="mt-auto pt-4">
          <Progress done={withPhoto.length} total={games.length} />
          <p className="text-[11px] text-muted mt-1.5">{!games.length ? 'Ajoutez votre premier jeu' : left ? `${plural(left, 'photo')} à prendre` : 'Toutes les photos sont là'}</p>
        </div>
      </div>
    </button>
  )
}

const Progress = ({ done, total }) => (
  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
    <div className="bar-fill h-full rounded-full bg-aurora" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
  </div>
)

// ─── L'autre personne ───────────────────────────────────────────────

const Avatar = ({ person, size = 36 }) => (
  <span className="shrink-0 rounded-full bg-elevated border border-line-strong flex items-center justify-center font-semibold text-dark" style={{ width: size, height: size, fontSize: size * 0.34 }}>
    {personInitials(person)}
  </span>
)

// Même fenêtre de partage que partout, à une seule personne. Règles inchangées : le créateur choisit la personne,
// elle seule peut arrêter (quitter l'album) ; le créateur, lui, peut supprimer l'objectif.
export function DuoShareSheet({ goal, user, onClose, onGoalChange, onLeft }) {
  const me = useProfile(user)
  const owner = goal.user_id === user.id
  const other = owner ? goal.partner_id : goal.user_id
  const shares = useSharePeople(other ? [other] : [])
  return (
    <ShareSheet title={`Partager ${goal.title}`} onClose={onClose} userId={user.id} shares={shares} max={1} canStop={!owner}
      stopNote="Tu ne verras plus cet objectif. Les photos que tu as ajoutées restent dans l’album."
      onAdd={async person => {
        const no = duoTaken(await fetchDuoGoals(), person, user.id)
        if (no) return no
        const { error } = await supabase.from('goals').update({ partner_id: person.id }).eq('id', goal.id)
        if (error) return duoError(error)
        await notifyPartner(person.id, personName(me), goal.title)
        await onGoalChange()
      }}
      onStop={async () => {
        const { error } = await supabase.rpc('leave_duo_goal', { p_goal: goal.id })
        if (error) return duoError(error)
        onLeft()
      }} />
  )
}

// ─── Écran de l'objectif ─────────────────────────────────────────────────────

export default function DuoAlbum({ goal, user, onGoalChange, onShare, onDeleted }) {
  const { dark: kaizen } = useTheme()
  const me = useProfile(user)
  const [games, setGames] = useState(null)
  const [people, setPeople] = useState({})
  const [error, setError] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [sheet, setSheet] = useState(null) // 'add' | 'settings'
  const [stampedId, setStampedId] = useState(null) // tampon qu'on vient de poser
  const root = useRef(null)
  useHoloShift(root)

  const load = useCallback(async () => {
    const r = await fetchDuoGames([goal.id])
    if (r.error) { setError(duoError(r.error)); setGames(g => g ?? []); return }
    setError(null)
    setGames(r.games)
  }, [goal.id])
  useEffect(() => { load() }, [load])
  useEffect(() => { fetchDuoPeople(goal).then(setPeople) }, [goal])
  // L'autre personne a pu ajouter quelque chose entre-temps
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  const partnerId = goal.user_id === user.id ? goal.partner_id : goal.user_id

  // Mes photos de l'album arrivent aussi dans l'onglet Photos de l'autre personne (partagées).
  // Refait à l'ouverture : rattrape celles d'avant, ou un partage qui n'est pas passé.
  const shared = useRef(new Set())
  useEffect(() => {
    if (!partnerId) return
    const key = (ref) => `${partnerId}|${ref}`
    const todo = (games ?? []).flatMap(g => g.photos).filter(p => p.photo_by === user.id && isServerPhoto(p.photo) && !shared.current.has(key(p.photo))).map(p => p.photo)
    if (!todo.length) return
    todo.forEach(ref => shared.current.add(key(ref)))
    autoSharePhotos(todo, partnerId).catch(() => todo.forEach(ref => shared.current.delete(key(ref))))
  }, [games, partnerId, user.id])

  const put = (game) => setGames(list => list.map(g => (g.id === game.id ? game : g)))

  // Une ou plusieurs photos, envoyées l'une après l'autre ; une seule notification pour le lot.
  // En cas d'échec, celles déjà passées restent dans l'album.
  const addPhotos = async (game, files, onStep = () => {}) => {
    let next = game
    let sent = 0
    try {
      for (const [i, file] of files.entries()) {
        onStep(i)
        next = await addDuoPhoto(next, file, user.id)
        sent++
        put(next)
      }
    } finally {
      if (sent) setStampedId(game.id)
      if (sent && partnerId) notify(partnerId, 'duo_photo', `${personName(me)} a ajouté ${sent > 1 ? `${sent} photos` : 'une photo'} de vous deux dans ${game.name}.`).then(() => {}, () => {})
    }
  }
  const create = async (name, files) => {
    const game = await addDuoGame(goal.id, name)
    setGames(list => [...(list ?? []), game])
    setSheet(null)
    if (files.length) {
      try { await addPhotos(game, files) } catch { setError(`« ${game.name} » est ajouté, mais ${files.length > 1 ? 'toutes les photos ne sont pas parties' : 'la photo n’est pas partie'}. Touche le polaroid pour réessayer.`) }
    }
  }

  const done = (games ?? []).filter(g => g.photos.length).length
  const open = games?.find(g => g.id === openId)

  return (
    <div ref={root} className="flex flex-col gap-5">
      <section className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'fond fond-bas' : ''}`} style={kaizen ? { backgroundImage: `url(${FOND_BAS})` } : {}}>
        {kaizen && <div className="voile absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
        <div className="relative p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[44px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={done} /><span className="text-[16px] text-muted font-medium ml-1">/ {games?.length ?? 0}</span></p>
              <p className="text-[13px] text-muted mt-1">jeux avec votre photo</p>
            </div>
            <button onClick={() => setSheet('settings')} className="w-9 h-9 -mr-1 rounded-full bg-black/30 border border-line flex items-center justify-center text-dark" style={NOMIN} aria-label="Réglages de l’objectif">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
            </button>
          </div>
          <Progress done={done} total={games?.length ?? 0} />
          {partnerId ? (
            <div className="flex items-center gap-2">
              <span className="flex -space-x-2"><Avatar person={people[user.id]} size={28} /><Avatar person={people[partnerId]} size={28} /></span>
              <p className="text-[13px] text-dark truncate">Toi et {personFirstName(people[partnerId])}</p>
            </div>
          ) : (
            <button onClick={onShare} className="h-10 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark">Choisir avec qui partager</button>
          )}
        </div>
      </section>

      {error && <p role="alert" className="text-[13px] px-1" style={{ color: CORAL }}>{error}</p>}

      {games == null ? (
        <div className="grid grid-cols-4 pc:grid-cols-6 xl:grid-cols-8 gap-2 pc:gap-4">{[0, 1, 2, 3].map(i => <div key={i} className="aspect-[4/5] rounded-[6px] bg-surface animate-pulse" />)}</div>
      ) : games.length === 0 ? (
        !error && <EmptyState kicker="Album" title="Aucun jeu" subtitle="Ajoutez un jeu, puis une photo de vous deux dedans." />
      ) : (
        <div className="grid grid-cols-4 pc:grid-cols-6 xl:grid-cols-8 gap-x-2 gap-y-3 pc:gap-4">
          {games.map((g, i) => (
            <div key={g.id} data-cell={i} className="min-w-0">
              <Polaroid game={g} person={people[g.photos[0]?.photo_by]} stamped={g.id === stampedId} onOpen={() => setOpenId(g.id)} />
            </div>
          ))}
        </div>
      )}

      <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto pc-action">
        <button onClick={() => setSheet('add')} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold">Ajouter un jeu</button>
      </div>

      {sheet === 'add' && <AddGameSheet games={games ?? []} onClose={() => setSheet(null)} onAdd={create} />}
      {sheet === 'settings' && (
        <DuoSettings goal={goal} user={user} games={games ?? []} onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); onGoalChange() }} onDeleted={onDeleted} />
      )}
      {open && (
        <GameView
          key={open.id}
          game={open}
          people={people}
          userId={user.id}
          onClose={() => { setOpenId(null); setStampedId(null) }}
          onPhotos={(files, onStep) => addPhotos(open, files, onStep)}
          onRename={async name => { await renameDuoGame(open.id, name); put({ ...open, name }) }}
          onDate={async (item, day) => { const next = await setDuoPhotoDate(open, item, day); put(next); return next }}
          onRemovePhoto={async item => put(await removeDuoPhoto(open, item, user.id))}
          onDelete={async () => { await deleteDuoGame(open, user.id); setOpenId(null); setGames(list => list.filter(g => g.id !== open.id)) }}
        />
      )}
    </div>
  )
}

function Polaroid({ game, person, stamped, onOpen }) {
  const s = seed(game.id)
  const n = game.photos.length
  const tilt = s * 3.6 - 1.8
  return (
    <span className="relative block">
      {/* Plusieurs photos : un deuxième polaroid dépasse derrière, et leur nombre est affiché */}
      {n > 1 && <span aria-hidden="true" className="polaroid absolute inset-0 rounded-[5px]" style={{ rotate: `${(tilt + 5).toFixed(2)}deg`, filter: 'brightness(.82)' }} />}
      <button onClick={onOpen} aria-label={!n ? `${game.name}, photo à ajouter` : n > 1 ? `${game.name}, ${n} photos` : game.name}
        className="polaroid relative block w-full rounded-[5px] p-[5px] pb-[4px] text-left" style={{ ...NOMIN, rotate: `${tilt.toFixed(2)}deg` }}>
        <span className="relative block">
          {n
            ? <Img src={game.photos[0].photo} thumb loading="lazy" decoding="async" className="w-full aspect-square object-cover rounded-[2px]" />
            : <span className="polaroid-hole w-full aspect-square rounded-[2px] flex items-center justify-center text-white/55"><Camera /></span>}
          {n > 1 && (
            <span aria-hidden="true" className="absolute top-1 right-1 h-[18px] pl-[5px] pr-[6px] rounded-full bg-black/65 text-white text-[10px] font-semibold flex items-center gap-[3px]">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round"><rect x="8" y="3" width="13" height="13" rx="2" /><path d="M4 8v11a2 2 0 0 0 2 2h11" strokeLinecap="round" /></svg>
              {n}
            </span>
          )}
          {n > 0 && <HoloStamp initials={personInitials(person)} size={28} phase={s} stamped={stamped} className="!absolute -right-[7px] -bottom-[7px]" style={{ rotate: '-12deg' }} />}
        </span>
        <span className="mt-[7px] h-[24px] flex items-center justify-center">
          <span className="text-[10px] leading-[12px] font-semibold text-center line-clamp-2 [overflow-wrap:anywhere]">{game.name}</span>
        </span>
      </button>
    </span>
  )
}

const FileButton = ({ onFiles, disabled, className, children, label }) => (
  <label aria-label={label} className={`${className} ${disabled ? 'pointer-events-none' : 'cursor-pointer'}`}>
    {children}
    <input type="file" accept="image/*" multiple disabled={disabled} className="sr-only" onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) onFiles(files) }} />
  </label>
)

// Aperçu local d'un fichier choisi, libéré quand il change
function useFilePreview(file) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!file) { setUrl(null); return }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url
}

function AddGameSheet({ games, onClose, onAdd }) {
  const [name, setName] = useState('')
  const [files, setFiles] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const preview = useFilePreview(files[0])
  const clean = name.trim()
  const exists = games.some(g => g.name.toLowerCase() === clean.toLowerCase())

  const submit = async (e) => {
    e.preventDefault()
    if (!clean || exists || saving) return
    setSaving(true); setError(null)
    try { await onAdd(clean, files) } catch (err) { setError(duoError(err)); setSaving(false) }
  }
  return (
    <BottomSheet onClose={saving ? () => {} : onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-[20px] font-semibold tracking-tight text-dark">Ajouter un jeu</p>
        <div className="flex gap-4 items-center">
          <FileButton label="Choisir des photos de vous deux" onFiles={setFiles} disabled={saving} className="polaroid shrink-0 w-[112px] rounded-[6px] p-[7px] pb-[6px] -rotate-2">
            {preview
              ? <img src={preview} alt="" className="w-full aspect-square object-cover rounded-[3px]" />
              : <span className="polaroid-hole w-full aspect-square rounded-[3px] flex flex-col items-center justify-center gap-1 text-white/70 text-[11px]"><Camera size={22} />Photo</span>}
            <span className="block h-[22px] mt-1 text-[11px] leading-[22px] font-semibold text-center truncate">{clean || '\u00a0'}</span>
          </FileButton>
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <label htmlFor="duo-name" className="text-[12px] font-medium text-muted">Nom du jeu</label>
            <input id="duo-name" autoFocus maxLength={DUO_NAME_MAX} value={name} onChange={e => setName(e.target.value)} className={INPUT} />
            <p className="text-[12px] text-muted">{exists ? 'Ce jeu est déjà dans l’album.' : files.length > 1 ? `${files.length} photos choisies.` : 'Les photos peuvent attendre.'}</p>
          </div>
        </div>
        {error && <p role="alert" className="text-[12px]" style={{ color: CORAL }}>{error}</p>}
        <button type="submit" disabled={!clean || exists || saving} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">{saving ? 'Ajout…' : 'Ajouter'}</button>
      </form>
    </BottomSheet>
  )
}

// Photos d'un jeu, l'une à côté de l'autre : on passe de l'une à l'autre en glissant.
// La hauteur suit la photo affichée (elles n'ont pas toutes le même format).
function PhotoTrack({ track, game, preview, active, onActive, onOpen }) {
  const [height, setHeight] = useState(null)
  const count = game.photos.length + (preview ? 1 : 0)
  useLayoutEffect(() => {
    const slide = track.current?.children[active]
    if (!slide) return
    const ro = new ResizeObserver(() => setHeight(slide.offsetHeight))
    ro.observe(slide)
    return () => ro.disconnect()
  }, [active, count, track])
  // Une photo ajoutée est montrée tout de suite
  const before = useRef(count)
  useEffect(() => {
    if (count > before.current) track.current?.scrollTo({ left: track.current.scrollWidth, behavior: before.current ? 'smooth' : 'instant' })
    before.current = count
  }, [count, track])
  const photo = 'w-full min-h-[180px] max-h-[54dvh] object-cover'
  return (
    <div ref={track} onScroll={e => onActive(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      className="flex items-start overflow-x-auto overflow-y-hidden overscroll-x-contain snap-x snap-mandatory rounded-[4px] transition-[height] duration-300 ease-app [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={height ? { height } : undefined}>
      {game.photos.map((p, i) => (
        <button key={p.photo} onClick={onOpen} tabIndex={i === active ? 0 : -1} aria-label="Voir la photo en entier" className="block w-full shrink-0 snap-center snap-always">
          <Img src={p.photo} alt={`Votre photo ${i + 1} dans ${game.name}`} draggable={false} className={photo} />
        </button>
      ))}
      {preview && <img src={preview} alt="" className={`${photo} shrink-0 snap-center snap-always opacity-60`} />}
    </div>
  )
}

const Arrow = ({ dir, onClick }) => (
  <button onClick={onClick} aria-label={dir < 0 ? 'Photo précédente' : 'Photo suivante'} style={NOMIN}
    className={`absolute top-1/2 -translate-y-1/2 ${dir < 0 ? 'left-2' : 'right-2'} w-9 h-9 rounded-full bg-black/55 text-white hidden [@media(hover:hover)]:flex items-center justify-center`}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={dir < 0 ? 'M15 18l-6-6 6-6' : 'M9 6l6 6-6 6'} /></svg>
  </button>
)

// Un jeu en grand : photos à ajouter, à faire défiler, à voir en entier, et nom modifiable sur le polaroid
function GameView({ game, people, userId, onClose, onPhotos, onRename, onDate, onRemovePhoto, onDelete }) {
  const [name, setName] = useState(game.name)
  const [pending, setPending] = useState(null) // envoi en cours : { file, step, total }
  const [stamped, setStamped] = useState(null) // photo dont le tampon vient d'être posé
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null) // 'photo' | 'game' | 'date'
  const [day, setDay] = useState('') // date en cours de modification
  const [zoom, setZoom] = useState(false)
  const [error, setError] = useState(null)
  const preview = useFilePreview(pending?.file)
  const [editing, setEditing] = useState(false)
  const card = useRef(null)
  const nameInput = useRef(null)
  const savedName = useRef(game.name)
  useHoloShift(card)
  useTilt(card)
  const track = useRef(null)
  const photos = game.photos
  const n = photos.length
  const sending = !!pending && !!preview
  const active = Math.min(index, n - 1 + (sending ? 1 : 0))
  const shown = photos[active] // absent sur l'aperçu d'une photo qui part
  const person = people[shown?.photo_by]
  const who = personFirstName(person)
  const go = (i, behavior = 'smooth') => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior })

  const run = async (fn) => {
    setBusy(true); setError(null)
    try { await fn(); return true } catch (e) { setError(duoError(e)); return false } finally { setBusy(false) }
  }
  const send = async (files) => {
    const total = files.length
    setPending({ file: files[0], step: 1, total })
    if (await run(() => onPhotos(files, i => setPending({ file: files[i], step: i + 1, total })))) setStamped(n + total - 1)
    setPending(null)
  }
  const today = toDateStr(new Date())
  const saveDate = async (e) => {
    e.preventDefault()
    let at = active
    setStamped(null)
    if (await run(async () => { at = (await onDate(shown, day)).photos.findIndex(p => p.photo === shown.photo) })) {
      setConfirm(null)
      requestAnimationFrame(() => go(at, 'instant')) // les photos sont rangées par date : on reste sur la même
    }
  }
  // Les deux personnes peuvent renommer un jeu, même ajouté par l'autre
  const saveName = () => {
    const clean = name.trim()
    if (!clean) { setName(savedName.current); return }
    if (clean === savedName.current) return
    const before = savedName.current
    savedName.current = clean
    run(() => onRename(clean)).then(ok => { if (!ok) { savedName.current = before; setName(before) } })
  }
  const rename = () => { nameInput.current?.focus(); nameInput.current?.select() }
  const close = () => { saveName(); onClose() } // retour du téléphone : le champ n'a pas encore été quitté
  useBackClose(true, close)

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={game.name} data-animate-root className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md overflow-y-auto overflow-x-hidden overscroll-contain sheet-scrim">
      <button onClick={close} aria-label="Fermer" className="fixed top-4 right-4 z-10 w-11 h-11 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="min-h-full flex flex-col items-center justify-center gap-6 px-5 pt-20 pb-8" onClick={e => { if (e.target === e.currentTarget) close() }}>
        <div ref={card} data-animate className="w-full max-w-[360px]">
          <div className="polaroid polaroid-tilt rounded-[10px] p-[14px] pb-3">
            <div className="relative [transform-style:preserve-3d]">
              {n || sending ? (
                <PhotoTrack track={track} game={game} preview={sending ? preview : null} active={active} onActive={i => { if (i !== active) setConfirm(c => (c === 'date' ? null : c)); setIndex(i) }} onOpen={() => setZoom(true)} />
              ) : (
                <FileButton onFiles={send} disabled={busy} className="polaroid-hole w-full aspect-square rounded-[4px] flex flex-col items-center justify-center gap-3 text-white/80">
                  <Camera size={36} /><span className="text-[14px] font-semibold">Ajouter vos photos</span>
                </FileButton>
              )}
              {n > 1 && <span className="absolute top-2 right-2 h-6 px-2.5 rounded-full bg-black/60 text-white text-[12px] font-semibold flex items-center pointer-events-none">{Math.min(active + 1, n)} / {n}</span>}
              {n > 1 && !pending && active > 0 && <Arrow dir={-1} onClick={() => go(active - 1)} />}
              {n > 1 && !pending && active < n - 1 && <Arrow dir={1} onClick={() => go(active + 1)} />}
              {pending && <p role="status" className="absolute inset-0 flex items-center justify-center text-[14px] font-semibold text-white pointer-events-none [text-shadow:0_1px_6px_#000]">{pending.total > 1 ? `Envoi ${pending.step} / ${pending.total}…` : 'Envoi de la photo…'}</p>}
              {shown && !pending && (
                <HoloStamp key={shown.photo} initials={personInitials(person)} size={104} phase={seed(shown.photo)} stamped={stamped === active} label={`Photo ajoutée par ${who}`}
                  ring={`PLAY TOGETHER • ${ringDate(shown.photo_at)} •`} className="!absolute -right-5 -bottom-9 pointer-events-none" style={{ rotate: '-12deg', translate: '0 0 40px' }} />
              )}
            </div>
            <div className={`mt-3 flex items-center gap-1 ${n ? 'pr-[84px]' : ''}`}>
              <input ref={nameInput} value={name} maxLength={DUO_NAME_MAX} aria-label="Nom du jeu" enterKeyHint="done"
                onChange={e => setName(e.target.value)} onFocus={() => setEditing(true)} onBlur={() => { setEditing(false); saveName() }}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
                className={`h-11 flex-1 min-w-0 bg-transparent border-b-2 text-[20px] font-semibold tracking-tight text-ellipsis outline-none transition-colors ${editing ? 'border-[#211738]' : 'border-transparent'}`} />
              <button type="button" onPointerDown={e => e.preventDefault()} onClick={() => (editing ? nameInput.current?.blur() : rename())}
                aria-label={editing ? 'Valider le nom' : 'Renommer le jeu'} className="w-11 h-11 shrink-0 -mr-2 rounded-full flex items-center justify-center text-[#211738]/70">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {editing ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20zM14.5 6l3.5 3.5" />}
                </svg>
              </button>
            </div>
          </div>
        </div>

        {n > 1 && n <= 10 && (
          <div aria-hidden="true" className="flex -my-2">
            {photos.map((p, i) => (
              <span key={p.photo} onClick={() => go(i)} className="px-[3px] py-2 cursor-pointer">
                <span className={`block h-1.5 rounded-full transition-all duration-300 ${i === active ? 'w-4 bg-white' : 'w-1.5 bg-white/35'}`} />
              </span>
            ))}
          </div>
        )}
        {shown && !pending && confirm !== 'date' && (
          <button disabled={busy} onClick={() => { setDay(toDateStr(new Date(shown.photo_at))); setError(null); setConfirm('date') }} aria-label={`Ajoutée le ${longDate(shown.photo_at)}, modifier la date`}
            className="-my-3 h-11 px-3 text-[13px] text-white/70 flex items-center gap-1.5">
            Ajoutée par {shown.photo_by === userId ? 'toi' : who} le {longDate(shown.photo_at)}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20zM14.5 6l3.5 3.5" /></svg>
          </button>
        )}
        {error && <p role="alert" className="text-[13px] text-center" style={{ color: CORAL }}>{error}</p>}

        {confirm === 'date' && shown ? (
          <form onSubmit={saveDate} className="w-full max-w-[360px] flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-[13px] text-white/80">Date de la photo
              <input type="date" required value={day} max={today} onChange={e => setDay(e.target.value)}
                className="h-12 w-full rounded-[14px] bg-white/10 border border-white/15 px-3.5 text-[15px] text-white outline-none [color-scheme:dark]" />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setConfirm(null); setError(null) }} className="flex-1 h-11 rounded-full bg-white/10 text-white text-[13px] font-semibold">Annuler</button>
              <button type="submit" disabled={busy || !day || day > today} className="flex-1 h-11 rounded-full bg-white text-black text-[13px] font-semibold disabled:opacity-50">Enregistrer</button>
            </div>
          </form>
        ) : confirm && confirm !== 'date' ? (
          <div className="w-full max-w-[360px] flex flex-col gap-3">
            <p className="text-[13px] text-white/80 text-center">{confirm === 'photo' ? 'Retirer la photo affichée ? Le jeu reste dans l’album.' : `Supprimer ce jeu${n > 1 ? ` et ses ${n} photos` : n ? ' et sa photo' : ''} de l’album ?`}</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirm(null)} className="flex-1 h-11 rounded-full bg-white/10 text-white text-[13px] font-semibold">Annuler</button>
              <button disabled={busy} onClick={() => run(confirm === 'photo' ? () => onRemovePhoto(shown) : onDelete).then(() => setConfirm(null))} className="flex-1 h-11 rounded-full text-white text-[13px] font-semibold disabled:opacity-50" style={{ background: CORAL }}>
                {confirm === 'photo' ? 'Retirer' : 'Supprimer'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {n > 0 && (
              <>
                <FileButton onFiles={send} disabled={busy} className="h-11 px-4 rounded-full bg-white/10 border border-white/15 text-white text-[13px] font-semibold flex items-center">Ajouter des photos</FileButton>
                <button disabled={busy || !shown} onClick={() => { setStamped(null); setConfirm('photo') }} className="h-11 px-4 rounded-full bg-white/10 border border-white/15 text-white text-[13px] font-semibold">Retirer cette photo</button>
              </>
            )}
            <button disabled={busy} onClick={() => setConfirm('game')} className="h-11 px-4 rounded-full text-[13px] font-semibold" style={{ color: CORAL }}>Supprimer le jeu</button>
          </div>
        )}
      </div>
      {zoom && shown && (
        <PhotoViewer src={shown.photo} name={n > 1 ? `${game.name} ${active + 1}` : game.name} onClose={() => setZoom(false)}
          onPrev={active > 0 ? () => go(active - 1, 'instant') : null} onNext={active < n - 1 ? () => go(active + 1, 'instant') : null} />
      )}
    </div>,
    document.body,
  )
}

function DuoSettings({ goal, user, games, onClose, onSaved, onDeleted }) {
  const owner = goal.user_id === user.id
  const [title, setTitle] = useState(goal.title)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const run = async (request, after) => {
    setBusy(true); setError(null)
    const { error } = await request
    if (error) { setError(duoError(error)); setBusy(false); return }
    await after()
  }
  const save = () => {
    const name = title.trim() || goal.title
    run(supabase.from('goals').update({ title: name }).eq('id', goal.id), onSaved)
  }
  const leave = () => run(
    owner ? supabase.from('goals').delete().eq('id', goal.id) : supabase.rpc('leave_duo_goal', { p_goal: goal.id }),
    onDeleted,
  )
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-3">
        <DuoIcon size={40} />
        <p className="text-[20px] font-semibold tracking-tight text-dark">Réglages</p>
      </div>
      {owner && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-muted">Nom de l’objectif</span>
            <input value={title} onChange={e => setTitle(e.target.value)} className={INPUT} />
          </label>
          <button disabled={busy} onClick={save} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">Enregistrer</button>
        </>
      )}
      {error && <p role="alert" className="text-[12px]" style={{ color: CORAL }}>{error}</p>}
      <DisableGoal goal={goal} onDone={onDeleted} />
      {confirm ? (
        <>
          <p className="text-[13px] text-dark">{owner
            ? `L’album (${plural(games.length, 'jeu').replace('jeus', 'jeux')}) disparaît pour vous deux. Les photos restent dans l’onglet Photos de la personne qui les a ajoutées.`
            : 'Tu ne verras plus cet objectif. Les photos que tu as ajoutées restent dans l’album.'}</p>
          <div className="flex gap-2">
            <button onClick={() => setConfirm(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
            <button disabled={busy} onClick={leave} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white disabled:opacity-50" style={{ background: CORAL }}>{owner ? 'Supprimer' : 'Quitter'}</button>
          </div>
        </>
      ) : (
        <button onClick={() => setConfirm(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>{owner ? 'Supprimer l’objectif' : 'Quitter l’objectif'}</button>
      )}
    </BottomSheet>
  )
}
