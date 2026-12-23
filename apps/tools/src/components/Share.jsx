import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackClose } from '../hooks/useBackClose'
import { personFirstName, personInitials, personName, searchPeople } from '../lib/globalShare'
import BottomSheet from './BottomSheet'

// Partage : la même icône et la même fenêtre partout (demande utilisateur 2026-12-23).
// Recherche d'une personne en haut, partages en cours dessous avec « Arrêter ».
// Ce que chaque partage ouvre, et ses règles, restent dans les écrans (données : lib/shares.js).

const NOMIN = { minWidth: 0, minHeight: 0 }

export const ShareIcon = ({ size = 17, strokeWidth = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" /><path d="M16 4.8a3.2 3.2 0 0 1 0 6.4M18.5 14.8c1.4.8 2.3 2.6 2.5 5.2" />
  </svg>
)

/** Bouton rond, en haut à droite de ce qu'on partage. shared : point aurore ; onPhoto : version posée sur une photo. */
export function ShareButton({ label, shared, onPhoto, onClick }) {
  return (
    <button type="button" onClick={onClick} style={NOMIN} aria-label={shared ? `${label} (déjà partagé)` : label}
      className={`relative shrink-0 rounded-full flex items-center justify-center ${onPhoto ? 'w-11 h-11 bg-white/10 backdrop-blur text-white' : 'w-9 h-9 bg-surface border border-line-strong text-dark'}`}>
      <ShareIcon size={onPhoto ? 19 : 17} />
      {shared && <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-aurora" />}
    </button>
  )
}

function Person({ person, sub, children }) {
  return (
    <div className="flex items-center gap-2 min-h-[52px] py-1.5">
      <div className="w-9 h-9 mr-1 shrink-0 rounded-full bg-elevated border border-line-strong flex items-center justify-center">
        <span className="text-[12px] font-semibold text-dark">{personInitials(person)}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-medium text-dark truncate">{personName(person)}</p>
        {sub && <p className="text-[12px] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  )
}

const Action = ({ primary, danger, ...props }) => (
  <button type="button" {...props} style={NOMIN}
    className={`h-9 px-3.5 shrink-0 rounded-full text-[12px] font-semibold disabled:opacity-50 ${
      primary ? 'bg-primary text-on-primary' : danger ? 'bg-danger/15 text-danger' : 'bg-soft border border-line text-dark'}`} />
)

const SUB = { pending: 'Invitation envoyée', declined: 'Invitation refusée' }

/**
 * Contenu de la fenêtre, aussi posé tel quel dans Paramètres et à la création d'un objectif à deux.
 * shares : null (chargement) ou [{ id, person, status: 'accepted'|'pending'|'declined', incoming }]
 * onAdd(personne), onStop(partage), onAccept(partage) : renvoient une erreur (texte affiché tel quel) ou rien.
 * addLabel : « Inviter » si l'autre doit accepter, « Partager » si l'effet est immédiat.
 * stopNote(partage) : ce que l'arrêt entraîne, dans la confirmation. draft : rien n'est encore enregistré, on retire sans confirmer.
 * max : nombre de personnes possible ; canStop : false si la personne ne peut pas être retirée.
 */
export function SharePanel({ userId, shares, failed, onRetry, onAdd, onStop, onAccept, addLabel = 'Partager', stopNote, draft = false, max = Infinity, canStop = true, progress }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState(null) // null = pas de recherche
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!q.trim() || !userId) { setResults(null); return }
    let on = true
    const t = setTimeout(async () => {
      const r = await searchPeople(userId, q)
      if (on) setResults(r)
    }, 300)
    return () => { on = false; clearTimeout(t) }
  }, [q, userId])

  const run = async (action) => {
    setBusy(true); setMsg('')
    let error
    try { error = await action() } catch (e) { error = e ?? true }
    if (error) setMsg(typeof error === 'string' ? error : 'Ça n’a pas marché. Vérifie ta connexion et réessaie.')
    else setQ('')
    setConfirm(null)
    setBusy(false)
  }

  if (failed) return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-[13px] text-muted">Les partages n’ont pas pu être chargés.</p>
      <Action onClick={onRetry}>Réessayer</Action>
    </div>
  )
  if (!shares) return <div className="h-12 rounded-[14px] bg-soft animate-pulse" />

  const known = new Set(shares.filter(s => s.status !== 'declined').map(s => s.person.id))
  const people = results?.filter(p => !known.has(p.id)) ?? []

  return (
    <div className="flex flex-col gap-2">
      {shares.length < max && (
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Prénom, nom ou pseudo" aria-label="Chercher une personne" autoComplete="off"
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
          className="w-full h-12 px-4 rounded-[14px] bg-soft border border-line text-[14px] text-dark outline-none focus:border-line-strong placeholder:text-accent" />
      )}
      {shares.length < max && q.trim() && results && (
        <div>
          {people.map(p => (
            <Person key={p.id} person={p}>
              <Action primary disabled={busy} onClick={() => run(() => onAdd(p))}>{addLabel}</Action>
            </Person>
          ))}
          {results.length === 0 && <p className="px-1 py-2 text-[13px] text-muted">Personne à ce nom sur Haderos.</p>}
        </div>
      )}

      {shares.length > 0 && (
        <div>
          {shares.map(s => (
            <div key={s.id}>
              <Person person={s.person} sub={s.incoming && s.status === 'pending' ? 'T’invite' : SUB[s.status]}>
                {s.incoming && s.status === 'pending' ? (
                  <>
                    <Action disabled={busy} onClick={() => run(() => onStop(s))}>Refuser</Action>
                    <Action primary disabled={busy} onClick={() => run(() => onAccept(s))}>Accepter</Action>
                  </>
                ) : s.status !== 'accepted' ? (
                  <Action disabled={busy} onClick={() => run(() => onStop(s))}>{s.status === 'pending' ? 'Annuler' : 'Retirer'}</Action>
                ) : draft ? (
                  <Action onClick={() => run(() => onStop(s))}>Retirer</Action>
                ) : canStop && confirm !== s.id ? (
                  <Action disabled={busy} onClick={() => setConfirm(s.id)}>Arrêter</Action>
                ) : null}
              </Person>
              {confirm === s.id && (
                <div className="my-1.5 rounded-[16px] bg-soft border border-line p-3.5">
                  <p className="text-[13px] text-dark">Arrêter avec {personFirstName(s.person)} ?{stopNote ? ` ${stopNote}` : ''}</p>
                  <div className="flex gap-2 mt-3">
                    <Action disabled={busy} onClick={() => setConfirm(null)}>Garder</Action>
                    <Action danger disabled={busy} onClick={() => run(() => onStop(s))}>Arrêter le partage</Action>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {progress && <p className="px-1 text-[12px] text-muted" role="status">{progress}</p>}
      {msg && <p className="px-1 text-[12px] text-danger" role="alert">{msg}</p>}
    </div>
  )
}

/** La fenêtre. Posée au-dessus de tout (y compris d'une photo en plein écran ou d'une autre fenêtre). */
export function ShareSheet({ title, onClose, ...panel }) {
  useBackClose(true, onClose)
  return createPortal(
    <div className="relative z-[80]">
      <BottomSheet onClose={onClose}>
        <div role="dialog" aria-modal="true" aria-label={title} className="flex flex-col gap-4 min-h-[190px]">
          <div className="flex items-center gap-3">
            <span className="text-dark"><ShareIcon size={20} /></span>
            <p className="flex-1 min-w-0 truncate text-[18px] font-semibold tracking-tight text-dark">{title}</p>
            <button type="button" onClick={onClose} style={NOMIN} aria-label="Fermer" className="w-9 h-9 shrink-0 rounded-full bg-soft flex items-center justify-center text-muted">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <SharePanel {...panel} />
        </div>
      </BottomSheet>
    </div>,
    document.body,
  )
}

/** Dans un formulaire de création : ouvre la même fenêtre ; le partage part avec l'enregistrement. */
export function ShareRow({ title, userId, people, onChange }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full h-12 px-4 rounded-[14px] bg-soft border border-line flex items-center gap-3 text-left text-dark">
        <ShareIcon />
        <span className="text-[14px] font-medium">Partager</span>
        <span className="flex-1 min-w-0 truncate text-right text-[13px] text-muted">{people.map(personFirstName).join(', ')}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted"><path d="M9 6l6 6-6 6" /></svg>
      </button>
      {open && <ShareSheet title={title} onClose={() => setOpen(false)} userId={userId} draft shares={draftShares(people)}
        onAdd={p => onChange([...people, p])} onStop={s => onChange(people.filter(p => p.id !== s.id))} />}
    </>
  )
}

export const draftShares = (people) => people.map(p => ({ id: p.id, person: p, status: 'accepted' }))
