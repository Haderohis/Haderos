import { useEffect, useState } from 'react'
import { syncWithings, startWithings, disconnectWithings, withingsMessage } from '../lib/withings'

const NOMIN = { minWidth: 0, minHeight: 0 }

function lastSyncText(iso) {
  if (!iso) return 'Connectée'
  const d = new Date(iso)
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const day = d.toDateString() === new Date().toDateString() ? 'aujourd’hui' : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`
  return `Dernière synchro ${day} à ${time}`
}

// Balance Withings (Santé → Connexions) : connecter, actualiser, déconnecter. Chaque personne relie son propre compte.
export default function WithingsCard({ onSynced }) {
  const [state, setState] = useState(null) // dernière réponse de withings-sync
  const [busy, setBusy] = useState(true)
  const [confirm, setConfirm] = useState(false)

  const run = async (job) => {
    setBusy(true); setConfirm(false)
    const res = await job()
    setState(prev => ({ connected: prev?.connected, last_sync: prev?.last_sync, ...res, error: res.error }))
    if (res.days > 0) onSynced()
    if (!res.url) setBusy(false) // sinon la page Withings est en train de s'ouvrir
  }

  useEffect(() => { run(() => syncWithings()) }, [])

  const connected = state?.connected && state.error !== 'reconnect'
  const text = !state ? 'Vérification…'
    : state.error ? withingsMessage(state.error)
    : connected ? lastSyncText(state.last_sync)
    : 'Poids, muscle et graisse se remplissent tout seuls'

  return (
    <section className="rounded-[24px] bg-surface border border-line p-5 flex flex-col gap-3">
      <div>
        <p className="text-[15px] font-semibold tracking-tight text-dark">Balance Withings</p>
        <p role={state?.error ? 'alert' : undefined} className={`text-[12px] mt-0.5 ${state?.error ? 'text-[#FF5A5F]' : 'text-muted'}`}>{text}</p>
      </div>
      {state && (connected ? (
        <div className="flex gap-2">
          <button onClick={() => run(() => syncWithings(true))} disabled={busy}
            className="flex-1 h-11 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-50">
            {busy ? 'Un instant…' : 'Actualiser'}
          </button>
          <button onClick={() => (confirm ? run(disconnectWithings) : setConfirm(true))} disabled={busy} style={NOMIN}
            className={`h-11 px-4 rounded-full border text-[13px] font-medium disabled:opacity-50 ${confirm ? 'border-[#FF5A5F]/60 text-[#FF5A5F]' : 'border-line text-muted'}`}>
            {confirm ? 'Confirmer' : 'Déconnecter'}
          </button>
        </div>
      ) : (
        <button onClick={() => run(startWithings)} disabled={busy}
          className="h-11 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-50">
          {busy ? 'Un instant…' : 'Connecter ma balance'}
        </button>
      ))}
    </section>
  )
}
