import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { useTheme } from '../contexts/ThemeContext'
import { useBackClose } from '../hooks/useBackClose'
import { useProfile } from '../hooks/useProfile'
import { Img, autoSharePhotos, isServerPhoto } from '../lib/photos'
import { notify, personFirstName, personInitials, personName, searchPeople } from '../lib/globalShare'
import {
  DUO_NAME_MAX, addDuoGame, deleteDuoGame, duoError, fetchDuoGames, fetchDuoPeople, fetchSuggestedPartners,
  notifyPartner, removeDuoPhoto, renameDuoGame, setDuoPhoto,
} from '../lib/duo'
import AnimatedNumber from './AnimatedNumber'
import BottomSheet from './BottomSheet'
import EmptyState from './EmptyState'
import HoloStamp, { useHoloShift } from './HoloStamp'
import { ICON_SCALE } from './GameLogo'
import { PhotoViewer } from '../pages/Timeline'
import chromeLiquide from '../assets/chrome-liquide.jpg'

// Objectif à deux : des jeux en polaroids (4 par ligne), chacun à compléter par une photo des deux personnes.
// Le tampon holographique porte les initiales de la personne qui a ajouté la photo.

const CORAL = '#FF5A5F'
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
            <stop offset="0" stopColor="#7FD4F0" /><stop offset="0.5" stopColor="#F3A6C8" /><stop offset="1" stopColor="#FF8A4C" />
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
  const { theme } = useTheme()
  const kaizen = theme === 'kaizen'
  const withPhoto = games.filter(g => g.photo)
  const last = [...withPhoto].sort((a, b) => (a.photo_at < b.photo_at ? 1 : -1)).slice(0, 3)
  const left = games.length - withPhoto.length
  return (
    <button
      onClick={onOpen}
      className={`relative w-full h-full text-left rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'bg-cover bg-center' : ''}`}
      style={{ minHeight: 184, ...(kaizen ? { backgroundImage: `url(${chromeLiquide})` } : {}) }}
    >
      {kaizen && <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
      <div className="relative p-5 flex flex-col h-full">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{goal.title}</p>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex-1 min-w-0">
            <p className="text-[44px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={withPhoto.length} /><span className="text-[16px] text-muted font-medium ml-1">/ {games.length}</span></p>
            <p className="text-[13px] text-muted mt-1">jeux avec votre photo</p>
          </div>
          {last.length ? (
            <div className="relative w-[116px] h-[80px] shrink-0">
              {last.map((g, i) => (
                <span key={g.id} className="polaroid absolute top-1 w-[56px] rounded-[4px] p-[4px] pb-[12px]" style={{ left: i * 28, transform: `rotate(${[-8, 3, 9][i]}deg)` }}>
                  <Img src={g.photo} thumb className="w-full aspect-square object-cover rounded-[2px]" />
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

// ─── Choix de l'autre personne ───────────────────────────────────────────────

const Avatar = ({ person, size = 36 }) => (
  <span className="shrink-0 rounded-full bg-elevated border border-line-strong flex items-center justify-center font-semibold text-dark" style={{ width: size, height: size, fontSize: size * 0.34 }}>
    {personInitials(person)}
  </span>
)

export function PartnerPicker({ user, value, onChange }) {
  const [q, setQ] = useState('')
  const [suggested, setSuggested] = useState([])
  const [found, setFound] = useState(null) // null = pas de recherche en cours
  useEffect(() => {
    let on = true
    fetchSuggestedPartners(user.id).then(p => on && setSuggested(p)).catch(() => {})
    return () => { on = false }
  }, [user.id])
  useEffect(() => {
    if (!q.trim()) { setFound(null); return }
    let on = true
    const t = setTimeout(() => searchPeople(user.id, q).then(p => on && setFound(p)), 300)
    return () => { on = false; clearTimeout(t) }
  }, [q, user.id])

  if (value) return (
    <div className="h-14 rounded-[14px] bg-soft border border-line px-3 flex items-center gap-3">
      <Avatar person={value} />
      <p className="flex-1 min-w-0 truncate text-[15px] font-semibold text-dark">{personName(value)}</p>
      <button type="button" onClick={() => onChange(null)} className="px-2 text-[12px] font-medium text-muted underline underline-offset-2">Changer</button>
    </div>
  )
  const list = found ?? suggested
  return (
    <div className="flex flex-col gap-2">
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher une personne" aria-label="Chercher une personne" className={INPUT} />
      {list.map(p => (
        <button key={p.id} type="button" onClick={() => { onChange(p); setQ('') }} className="h-14 rounded-[14px] border border-line px-3 flex items-center gap-3 text-left">
          <Avatar person={p} />
          <span className="flex-1 min-w-0 truncate text-[15px] text-dark">{personName(p)}</span>
          <span className="text-[12px] font-semibold text-muted">Choisir</span>
        </button>
      ))}
      {found?.length === 0 && <p className="text-[12px] text-muted px-1">Personne à ce nom. L’autre doit avoir un compte Haderos.</p>}
    </div>
  )
}

// ─── Écran de l'objectif ─────────────────────────────────────────────────────

export default function DuoAlbum({ goal, user, onGoalChange, onDeleted }) {
  const { theme } = useTheme()
  const kaizen = theme === 'kaizen'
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
    const todo = (games ?? []).filter(g => g.photo_by === user.id && isServerPhoto(g.photo) && !shared.current.has(key(g.photo))).map(g => g.photo)
    if (!todo.length) return
    todo.forEach(ref => shared.current.add(key(ref)))
    autoSharePhotos(todo, partnerId).catch(() => todo.forEach(ref => shared.current.delete(key(ref))))
  }, [games, partnerId, user.id])

  const put = (game) => setGames(list => list.map(g => (g.id === game.id ? game : g)))

  const addPhoto = async (game, file) => {
    const next = await setDuoPhoto(game, file, user.id)
    put(next)
    setStampedId(next.id)
    if (partnerId) notify(partnerId, 'duo_photo', `${personName(me)} a ajouté votre photo dans ${next.name}.`).then(() => {}, () => {})
    return next
  }
  const create = async (name, file) => {
    const game = await addDuoGame(goal.id, name)
    setGames(list => [...(list ?? []), game])
    setSheet(null)
    if (file) {
      try { await addPhoto(game, file) } catch { setError(`« ${game.name} » est ajouté, mais la photo n’est pas partie. Touche le polaroid pour réessayer.`) }
    }
  }

  const done = (games ?? []).filter(g => g.photo).length
  const open = games?.find(g => g.id === openId)

  return (
    <div ref={root} className="flex flex-col gap-5">
      <section className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'bg-cover bg-center' : ''}`} style={kaizen ? { backgroundImage: `url(${chromeLiquide})` } : {}}>
        {kaizen && <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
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
            <button onClick={() => setSheet('settings')} className="h-10 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark">Choisir avec qui partager</button>
          )}
        </div>
      </section>

      {error && <p role="alert" className="text-[13px] px-1" style={{ color: CORAL }}>{error}</p>}

      {games == null ? (
        <div className="grid grid-cols-4 gap-2">{[0, 1, 2, 3].map(i => <div key={i} className="aspect-[4/5] rounded-[6px] bg-surface animate-pulse" />)}</div>
      ) : games.length === 0 ? (
        !error && <EmptyState kicker="Album" title="Aucun jeu" subtitle="Ajoutez un jeu, puis une photo de vous deux dedans." />
      ) : (
        <div className="grid grid-cols-4 gap-x-2 gap-y-3">
          {games.map((g, i) => (
            <div key={g.id} data-cell={i} className="min-w-0">
              <Polaroid game={g} person={people[g.photo_by]} stamped={g.id === stampedId} onOpen={() => setOpenId(g.id)} />
            </div>
          ))}
        </div>
      )}

      <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto">
        <button onClick={() => setSheet('add')} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold">Ajouter un jeu</button>
      </div>

      {sheet === 'add' && <AddGameSheet games={games ?? []} onClose={() => setSheet(null)} onAdd={create} />}
      {sheet === 'settings' && (
        <DuoSettings goal={goal} user={user} me={me} games={games ?? []} partner={people[partnerId]} onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); onGoalChange() }} onDeleted={onDeleted} />
      )}
      {open && (
        <GameView
          key={open.id}
          game={open}
          person={people[open.photo_by]}
          mine={open.photo_by === user.id}
          onClose={() => { setOpenId(null); setStampedId(null) }}
          onPhoto={file => addPhoto(open, file)}
          onRename={async name => { await renameDuoGame(open.id, name); put({ ...open, name }) }}
          onRemovePhoto={async () => put(await removeDuoPhoto(open, user.id))}
          onDelete={async () => { await deleteDuoGame(open, user.id); setOpenId(null); setGames(list => list.filter(g => g.id !== open.id)) }}
        />
      )}
    </div>
  )
}

function Polaroid({ game, person, stamped, onOpen }) {
  const s = seed(game.id)
  return (
    <button onClick={onOpen} aria-label={game.photo ? game.name : `${game.name}, photo à ajouter`}
      className="polaroid relative block w-full rounded-[5px] p-[5px] pb-[4px] text-left" style={{ ...NOMIN, rotate: `${(s * 3.6 - 1.8).toFixed(2)}deg` }}>
      <span className="relative block">
        {game.photo
          ? <Img src={game.photo} thumb loading="lazy" decoding="async" className="w-full aspect-square object-cover rounded-[2px]" />
          : <span className="polaroid-hole w-full aspect-square rounded-[2px] flex items-center justify-center text-white/55"><Camera /></span>}
        {game.photo && <HoloStamp initials={personInitials(person)} size={28} phase={s} stamped={stamped} className="!absolute -right-[7px] -bottom-[7px]" style={{ rotate: '-12deg' }} />}
      </span>
      <span className="mt-[7px] h-[24px] flex items-center justify-center">
        <span className="text-[10px] leading-[12px] font-semibold text-center line-clamp-2 [overflow-wrap:anywhere]">{game.name}</span>
      </span>
    </button>
  )
}

const FileButton = ({ onFile, disabled, className, children, label }) => (
  <label aria-label={label} className={`${className} ${disabled ? 'pointer-events-none' : 'cursor-pointer'}`}>
    {children}
    <input type="file" accept="image/*" disabled={disabled} className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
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
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const preview = useFilePreview(file)
  useBackClose(true, onClose)
  const clean = name.trim()
  const exists = games.some(g => g.name.toLowerCase() === clean.toLowerCase())

  const submit = async (e) => {
    e.preventDefault()
    if (!clean || exists || saving) return
    setSaving(true); setError(null)
    try { await onAdd(clean, file) } catch (err) { setError(duoError(err)); setSaving(false) }
  }
  return (
    <BottomSheet onClose={saving ? () => {} : onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-[20px] font-semibold tracking-tight text-dark">Ajouter un jeu</p>
        <div className="flex gap-4 items-center">
          <FileButton label="Choisir une photo de vous deux" onFile={setFile} disabled={saving} className="polaroid shrink-0 w-[112px] rounded-[6px] p-[7px] pb-[6px] -rotate-2">
            {preview
              ? <img src={preview} alt="" className="w-full aspect-square object-cover rounded-[3px]" />
              : <span className="polaroid-hole w-full aspect-square rounded-[3px] flex flex-col items-center justify-center gap-1 text-white/70 text-[11px]"><Camera size={22} />Photo</span>}
            <span className="block h-[22px] mt-1 text-[11px] leading-[22px] font-semibold text-center truncate">{clean || '\u00a0'}</span>
          </FileButton>
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <label htmlFor="duo-name" className="text-[12px] font-medium text-muted">Nom du jeu</label>
            <input id="duo-name" autoFocus maxLength={DUO_NAME_MAX} value={name} onChange={e => setName(e.target.value)} className={INPUT} />
            <p className="text-[12px] text-muted">{exists ? 'Ce jeu est déjà dans l’album.' : 'La photo peut attendre.'}</p>
          </div>
        </div>
        {error && <p role="alert" className="text-[12px]" style={{ color: CORAL }}>{error}</p>}
        <button type="submit" disabled={!clean || exists || saving} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">{saving ? 'Ajout…' : 'Ajouter'}</button>
      </form>
    </BottomSheet>
  )
}

// Un jeu en grand : photo à ajouter, à voir en entier ou à changer, et nom modifiable sur le polaroid
function GameView({ game, person, mine, onClose, onPhoto, onRename, onRemovePhoto, onDelete }) {
  const [name, setName] = useState(game.name)
  const [pending, setPending] = useState(null) // fichier en cours d'envoi
  const [stamped, setStamped] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null) // 'photo' | 'game'
  const [zoom, setZoom] = useState(false)
  const [error, setError] = useState(null)
  const preview = useFilePreview(pending)
  const [editing, setEditing] = useState(false)
  const card = useRef(null)
  const nameInput = useRef(null)
  const savedName = useRef(game.name)
  useBackClose(zoom, () => setZoom(false))
  useHoloShift(card, { tilt: true })
  const who = personFirstName(person)

  const run = async (fn) => {
    setBusy(true); setError(null)
    try { await fn(); return true } catch (e) { setError(duoError(e)); return false } finally { setBusy(false) }
  }
  const send = async (file) => {
    setPending(file)
    if (await run(() => onPhoto(file))) setStamped(true)
    setPending(null)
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
    <div role="dialog" aria-modal="true" aria-label={game.name} data-animate-root className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md overflow-y-auto sheet-scrim">
      <button onClick={close} aria-label="Fermer" className="fixed top-4 right-4 z-10 w-11 h-11 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="min-h-full flex flex-col items-center justify-center gap-6 px-5 pt-20 pb-8" onClick={e => { if (e.target === e.currentTarget) close() }}>
        <div ref={card} data-animate className="w-full max-w-[360px]">
          <div className="polaroid polaroid-tilt rounded-[10px] p-[14px] pb-3">
            <div className="relative">
              {preview ? (
                <img src={preview} alt="" className="w-full min-h-[180px] max-h-[54dvh] object-cover rounded-[4px] opacity-60" />
              ) : game.photo ? (
                <button onClick={() => setZoom(true)} aria-label="Voir la photo en entier" className="block w-full">
                  <Img src={game.photo} alt={`Votre photo dans ${game.name}`} className="w-full min-h-[180px] max-h-[54dvh] object-cover rounded-[4px]" />
                </button>
              ) : (
                <FileButton onFile={send} disabled={busy} className="polaroid-hole w-full aspect-square rounded-[4px] flex flex-col items-center justify-center gap-3 text-white/80">
                  <Camera size={36} /><span className="text-[14px] font-semibold">Ajouter votre photo</span>
                </FileButton>
              )}
              {pending && <p role="status" className="absolute inset-0 flex items-center justify-center text-[14px] font-semibold text-white [text-shadow:0_1px_6px_#000]">Envoi de la photo…</p>}
              {game.photo && !pending && (
                <HoloStamp key={game.photo} initials={personInitials(person)} size={104} phase={seed(game.id)} stamped={stamped} label={`Photo ajoutée par ${who}`}
                  ring={`PLAY TOGETHER • ${ringDate(game.photo_at)} •`} className="!absolute -right-5 -bottom-9 pointer-events-none" style={{ rotate: '-12deg' }} />
              )}
            </div>
            <div className={`mt-3 flex items-center gap-1 ${game.photo ? 'pr-[84px]' : ''}`}>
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

        {game.photo && !pending && <p className="text-[13px] text-white/70">Ajoutée par {mine ? 'toi' : who} le {longDate(game.photo_at)}</p>}
        {error && <p role="alert" className="text-[13px] text-center" style={{ color: CORAL }}>{error}</p>}

        {confirm ? (
          <div className="w-full max-w-[360px] flex flex-col gap-3">
            <p className="text-[13px] text-white/80 text-center">{confirm === 'photo' ? 'Retirer cette photo ? Le jeu reste dans l’album.' : `Supprimer ce jeu${game.photo ? ' et sa photo' : ''} de l’album ?`}</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirm(null)} className="flex-1 h-11 rounded-full bg-white/10 text-white text-[13px] font-semibold">Annuler</button>
              <button disabled={busy} onClick={() => run(confirm === 'photo' ? onRemovePhoto : onDelete).then(() => setConfirm(null))} className="flex-1 h-11 rounded-full text-white text-[13px] font-semibold disabled:opacity-50" style={{ background: CORAL }}>
                {confirm === 'photo' ? 'Retirer' : 'Supprimer'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {game.photo && (
              <>
                <FileButton onFile={send} disabled={busy} className="h-11 px-4 rounded-full bg-white/10 border border-white/15 text-white text-[13px] font-semibold flex items-center">Changer la photo</FileButton>
                <button disabled={busy} onClick={() => setConfirm('photo')} className="h-11 px-4 rounded-full bg-white/10 border border-white/15 text-white text-[13px] font-semibold">Retirer la photo</button>
              </>
            )}
            <button disabled={busy} onClick={() => setConfirm('game')} className="h-11 px-4 rounded-full text-[13px] font-semibold" style={{ color: CORAL }}>Supprimer le jeu</button>
          </div>
        )}
      </div>
      {zoom && <PhotoViewer src={game.photo} name={game.name} onClose={() => setZoom(false)} />}
    </div>,
    document.body,
  )
}

function DuoSettings({ goal, user, me, games, partner, onClose, onSaved, onDeleted }) {
  const owner = goal.user_id === user.id
  const [title, setTitle] = useState(goal.title)
  const [chosen, setChosen] = useState(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  useBackClose(true, onClose)

  const run = async (request, after) => {
    setBusy(true); setError(null)
    const { error } = await request
    if (error) { setError(duoError(error)); setBusy(false); return }
    await after()
  }
  const save = () => {
    const name = title.trim() || goal.title
    run(supabase.from('goals').update({ title: name, ...(chosen ? { partner_id: chosen.id } : {}) }).eq('id', goal.id), async () => {
      if (chosen) await notifyPartner(chosen.id, personName(me), name)
      onSaved()
    })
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
      {partner && <p className="text-[13px] text-muted">Partagé avec {personName(partner)}.</p>}
      {owner && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-muted">Nom de l’objectif</span>
            <input value={title} onChange={e => setTitle(e.target.value)} className={INPUT} />
          </label>
          {!goal.partner_id && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-muted">Partager avec</span>
              <PartnerPicker user={user} value={chosen} onChange={setChosen} />
            </div>
          )}
          <button disabled={busy} onClick={save} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">Enregistrer</button>
        </>
      )}
      {error && <p role="alert" className="text-[12px]" style={{ color: CORAL }}>{error}</p>}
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
