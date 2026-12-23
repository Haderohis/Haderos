import { useCallback, useEffect, useState } from 'react'
import BottomSheet from './BottomSheet'
import PushOptIn from './PushOptIn'
import { ensurePushSubscription } from '../lib/push'
import MessageVisual, { MESSAGE_VISUALS, messageTextClass } from './MessageVisual'
import { useRemembered } from '../lib/remember'
import { toDateStr } from '../lib/date'
import { useBackClose } from '../hooks/useBackClose'
import {
  fetchGlobalShares, fetchDailyMessages, sendDailyMessage, deleteDailyMessage,
  personFirstName, personName, MESSAGE_MAX,
} from '../lib/globalShare'

const NOMIN = { minWidth: 0, minHeight: 0 }
const NO_MESSAGES = { received: [], sent: [] }

// Accueil : mots reçus aujourd'hui (carte décorée) + ligne pour en laisser un.
// Rien ne s'affiche sans partage global accepté. Le lendemain, tout repart de zéro.
export default function DailyMessage({ user, profile }) {
  const [partners, setPartners] = useRemembered('daily.partners', [], { persist: true })
  const [messages, setMessages] = useRemembered(`daily.messages.${toDateStr(new Date())}`, NO_MESSAGES, { persist: true })
  const [composeFor, setComposeFor] = useState(null) // id de la personne
  const [toast, setToast] = useState(null)

  const load = useCallback(async () => {
    if (!user) return
    const [{ shares, error }, next] = await Promise.all([fetchGlobalShares(user.id), fetchDailyMessages(user.id)])
    if (error) return
    const accepted = shares.filter(s => s.status === 'accepted').map(s => s.person)
    if (accepted.length && next.error) return
    setPartners(accepted); setMessages(accepted.length ? next : NO_MESSAGES)
  }, [user])

  // Relu au retour dans l'app et à minuit (remise à zéro du jour)
  useEffect(() => {
    load()
    const onVisible = () => { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('global-share-change', load)
    // Notification reçue pendant que l'app est ouverte (public/sw.js) : le mot apparaît tout de suite
    const onPush = (e) => { if (e.data?.type === 'daily-message') load() }
    navigator.serviceWorker?.addEventListener('message', onPush)
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2)
    const t = setTimeout(load, midnight - now)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('global-share-change', load)
      navigator.serviceWorker?.removeEventListener('message', onPush)
      clearTimeout(t)
    }
  }, [load])

  // Notifications déjà autorisées sur ce téléphone : s'assurer que l'appareil est bien enregistré
  const hasPartner = partners.length > 0
  useEffect(() => { if (hasPartner) ensurePushSubscription() }, [hasPartner])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(t)
  }, [toast])

  // Le mot est envoyé : dire si le téléphone de l'autre a été prévenu
  const onSent = async (push, person) => {
    setComposeFor(null); load()
    if (!push) return
    const name = personFirstName(person)
    const result = await push
    setToast(result === 'sent' ? `Mot envoyé, ${name} reçoit une notification`
      : result === 'no_device' ? `Mot envoyé. ${name} n’a pas encore activé les notifications`
      : 'Mot envoyé, mais la notification n’est pas partie')
  }

  useBackClose(composeFor != null, () => setComposeFor(null))

  if (!partners.length) return null

  const byId = (id) => partners.find(p => p.id === id)
  const received = messages.received.filter(m => byId(m.from_id))
  const sentTo = (id) => messages.sent.find(m => m.to_id === id)
  // Personnes sans carte reçue : la réponse se fait sur la carte, les autres par la ligne
  const others = partners.filter(p => !received.some(m => m.from_id === p.id))
  const lone = others.length === 1 ? others[0] : null
  const loneSent = lone && sentTo(lone.id)

  return (
    <>
      {received.map(m => {
        const from = byId(m.from_id)
        return (
          <MessageVisual key={m.id} visual={m.visual} className="rounded-[28px] border border-line">
            <div className="relative min-h-[200px] p-5 flex flex-col">
              <p className="text-[12px] font-medium text-white/85">Le mot de {personFirstName(from)}</p>
              <p className={`my-auto py-5 whitespace-pre-wrap break-words ${messageTextClass(m.body)}`} style={{ textShadow: '0 1px 14px rgba(0,0,0,.35)' }}>{m.body}</p>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] text-white/75">Visible jusqu’à minuit</span>
                <button onClick={() => setComposeFor(from.id)} style={NOMIN}
                  className="h-9 px-4 rounded-full bg-white/15 backdrop-blur-xl border border-white/25 text-[13px] font-semibold text-white">
                  {sentTo(from.id) ? 'Modifier mon mot' : 'Répondre'}
                </button>
              </div>
            </div>
          </MessageVisual>
        )
      })}

      {others.length > 0 && (
        <button onClick={() => setComposeFor((others.find(p => !sentTo(p.id)) ?? others[0]).id)}
          className="w-full text-left rounded-[24px] border border-line bg-surface p-3 flex items-center gap-3.5">
          <MessageVisual visual={loneSent?.visual ?? 'aurore'} small className="w-11 h-11 shrink-0 rounded-full">
            <svg className="absolute inset-0 m-auto" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={loneSent && loneSent.visual !== 'aurore' ? '#fff' : '#000'} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
            </svg>
          </MessageVisual>
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-semibold tracking-tight text-dark truncate">
              {loneSent ? `Ton mot pour ${personFirstName(lone)}` : lone ? `Laisser un mot à ${personFirstName(lone)}` : 'Laisser un mot du jour'}
            </span>
            <span className="block text-[12px] text-muted truncate">{loneSent ? loneSent.body : 'Sur son accueil jusqu’à minuit'}</span>
          </span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      )}

      <PushOptIn home name={partners.length === 1 ? personFirstName(partners[0]) : 'on'} />

      {toast && (
        <div className="fixed inset-x-0 bottom-6 z-40 px-4 flex justify-center pointer-events-none">
          <p key={toast} role="status" className="sync-toast rounded-[20px] bg-elevated border border-line-strong px-4 py-2.5 text-[13px] font-medium text-dark text-center">{toast}</p>
        </div>
      )}

      {composeFor && byId(composeFor) && (
        <ComposeSheet
          key={composeFor}
          user={user}
          myName={personFirstName(profile)}
          partners={partners}
          person={byId(composeFor)}
          current={sentTo(composeFor)}
          onPick={setComposeFor}
          onClose={() => setComposeFor(null)}
          onDone={() => { setComposeFor(null); load() }}
          onSent={onSent}
        />
      )}
    </>
  )
}

function ComposeSheet({ user, myName, partners, person, current, onPick, onClose, onDone, onSent }) {
  const [body, setBody] = useState(current?.body ?? '')
  const [visual, setVisual] = useState(current?.visual ?? 'aurore')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const fail = () => { setError('Ça n’a pas marché. Vérifie ta connexion et réessaie.'); setBusy(false) }
  const remove = async () => {
    setBusy(true); setError('')
    if (await deleteDailyMessage(current.id)) fail(); else onDone()
  }
  const send = async () => {
    setBusy(true); setError('')
    const { error, push } = await sendDailyMessage({ userId: user.id, myName, toId: person.id, body: text, visual, isNew: !current })
    if (error) fail(); else onSent(push, person)
  }
  const text = body.trim()

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[20px] font-semibold tracking-tight text-dark">Un mot pour {personFirstName(person)}</h2>

      {partners.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {partners.map(p => (
            <button key={p.id} onClick={() => onPick(p.id)} style={NOMIN}
              className={`h-9 px-3.5 shrink-0 rounded-full border text-[13px] font-medium ${p.id === person.id ? 'bg-primary text-on-primary border-transparent' : 'bg-soft border-line text-muted'}`}>
              {personName(p)}
            </button>
          ))}
        </div>
      )}

      {/* On écrit directement sur le décor : c'est l'aperçu */}
      <MessageVisual visual={visual} className="rounded-[24px]">
        <div className="relative p-5">
          <textarea value={body} maxLength={MESSAGE_MAX} rows={5} onChange={e => setBody(e.target.value)}
            placeholder="Écris ton mot ici" aria-label="Ton mot"
            className={`block w-full resize-none bg-transparent outline-none placeholder:text-white/65 ${messageTextClass(body)}`} />
          <p className="mt-2 text-right text-[12px] text-white/75">{body.length} / {MESSAGE_MAX}</p>
        </div>
      </MessageVisual>

      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Décor">
        {MESSAGE_VISUALS.map(v => (
          <button key={v.id} role="radio" aria-checked={visual === v.id} aria-label={v.label} onClick={() => setVisual(v.id)}
            className={`h-14 p-[3px] rounded-[16px] border-2 ${visual === v.id ? 'border-primary' : 'border-transparent'}`}>
            <MessageVisual visual={v.id} small className="w-full h-full rounded-[11px]" />
          </button>
        ))}
      </div>

      {error && <p className="text-[12px] text-danger" role="alert">{error}</p>}
      <div className="flex gap-2">
        {current && (
          <button disabled={busy} onClick={remove}
            className="h-12 px-5 rounded-full bg-soft border border-line text-[14px] font-semibold text-dark disabled:opacity-50">Effacer</button>
        )}
        <button disabled={busy || !text} onClick={send}
          className="h-12 flex-1 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-50">
          {busy ? 'Envoi…' : current ? 'Enregistrer' : 'Envoyer'}
        </button>
      </div>
    </BottomSheet>
  )
}
