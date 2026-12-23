import { useEffect, useState } from 'react'
import BottomSheet from './BottomSheet'
import { useBackClose } from '../hooks/useBackClose'
import { supabase } from '../lib/supabase'
import { clockOf, whenText } from '../lib/sessionTime'
import { withings } from '../lib/withings'
import { fitbit } from '../lib/fitbit'

const NOMIN = { minWidth: 0, minHeight: 0 }

function ScaleGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="5" /><path d="M8.5 9a5 5 0 0 1 7 0M12 9l1.2-1.6" />
    </svg>
  )
}

function WatchGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6" y="6.5" width="12" height="11" rx="3.5" /><path d="M9 6.5 9.6 2.5h4.8l.6 4M9 17.5l.6 4h4.8l.6-4M12 10v2.2l1.4.9" />
    </svg>
  )
}

const dayText = (ds) => new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

// Dernière donnée arrivée : la plus récente pour l'app ne veut pas dire que l'appareil vient de l'envoyer
function lastDataText(id, state, days) {
  if (id === 'withings') return days.weight_kg && `Dernière pesée : ${dayText(days.weight_kg)}`
  if (state.latest?.at) return `Dernière mesure de la montre : ${whenText(state.latest.at)}`
  return days.steps && `Derniers pas reçus : ${dayText(days.steps)}`
}

const SERVICES = [
  { id: 'withings', name: 'Balance Withings', Icon: ScaleGlyph, api: withings, pitch: 'Poids, muscle et graisse se remplissent tout seuls' },
  { id: 'fitbit', name: 'Google Fitbit', Icon: WatchGlyph, api: fitbit, pitch: 'Pas, sommeil et fréquence cardiaque se remplissent tout seuls' },
]

// État et actions d'une connexion. Chaque personne relie son propre compte.
function useService({ api, pitch, ...service }, onSynced, days) {
  const [state, setState] = useState(null) // dernière réponse de la fonction de synchro
  const [busy, setBusy] = useState(true)
  const run = async (job, manual = false) => {
    setBusy(true)
    const res = await job()
    setState(prev => ({ connected: prev?.connected, last_sync: prev?.last_sync, ...res, error: res.error }))
    if (res.days > 0 || (manual && !res.error)) onSynced()
    if (!res.url) setBusy(false) // sinon la page d'autorisation est en train de s'ouvrir
  }
  useEffect(() => { run(() => api.sync()) }, [])

  // « reconnect » : le compte était relié mais le service redemande l'accord → toujours dans « Actuelles », avec un bouton
  const expired = state?.error === 'reconnect'
  return {
    ...service,
    connected: !!state?.connected || expired,
    expired,
    failed: !!state?.error,
    busy,
    text: !state ? 'Vérification…' : state.error ? api.message(state) : state.connected ? (state.last_sync ? `Mise à jour ${whenText(state.last_sync)}` : 'Connectée') : pitch,
    lastSync: state?.last_sync,
    lastData: state?.connected ? lastDataText(service.id, state, days) : null,
    connect: () => run(api.start),
    refresh: () => run(() => api.sync(true), true),
    disconnect: () => run(api.disconnect),
  }
}

// Bandeau fin en haut de Santé : un cercle par connexion actuelle ; au toucher, la fenêtre des
// connexions actuelles et possibles. Nouveau service = une ligne de plus dans SERVICES.
export default function ConnectionsBar({ user, onSynced }) {
  const [days, setDays] = useState({}) // dernier jour rempli, par colonne de health_logs
  const loadDays = () => {
    if (!user) return
    for (const col of ['weight_kg', 'steps']) {
      supabase.from('health_logs').select('log_date').eq('user_id', user.id).not(col, 'is', null)
        .order('log_date', { ascending: false }).limit(1)
        .then(({ data }) => setDays(prev => ({ ...prev, [col]: data?.[0]?.log_date })))
    }
  }
  useEffect(loadDays, [user])
  const services = SERVICES.map(s => useService(s, () => { onSynced(); loadDays() }, days)) // liste fixe : l'ordre des hooks ne change jamais
  const [open, setOpen] = useState(false)
  useBackClose(open, () => setOpen(false))
  const current = services.filter(s => s.connected)
  const updated = current.map(s => s.lastSync).filter(Boolean).sort().at(-1)
  const available = services.filter(s => !s.connected)

  return (
    <>
      <button onClick={() => setOpen(true)} style={NOMIN}
        aria-label={current.length ? `Connexions : ${current.map(s => s.name).join(', ')}` : 'Connexions : aucune'}
        className="w-full h-11 shrink-0 rounded-[22px] bg-surface border border-line pl-4 pr-2 flex items-center gap-2 text-left">
        <span className="flex-1 min-w-0 truncate text-[12px] text-muted">
          Connexions{updated && <span className="text-accent"> · mis à jour {new Date(updated).toDateString() === new Date().toDateString() ? `à ${clockOf(updated)}` : whenText(updated)}</span>}
        </span>
        {/* Cercles qui se chevauchent un peu, logos entièrement visibles (demande utilisateur) */}
        <span className="flex -space-x-1.5">
          {current.map(s => (
            <span key={s.id} className="relative w-7 h-7 rounded-full bg-elevated border border-line-strong ring-1 ring-surface text-dark flex items-center justify-center">
              <s.Icon />
              {s.failed && <span className="absolute -top-0.5 right-1 w-2 h-2 rounded-full bg-[#FF5A5F]" />}
            </span>
          ))}
        </span>
        {!current.length && (
          <span className="w-7 h-7 rounded-full border border-dashed border-line-strong text-muted flex items-center justify-center">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
        )}
      </button>

      {open && (
        <BottomSheet onClose={() => setOpen(false)}>
          <h2 className="text-[20px] font-semibold tracking-tight text-dark">Connexions</h2>
          <ServiceList title="Actuelles" empty="Aucune connexion pour le moment" services={current} />
          <ServiceList title="Possibles" empty="Tout est déjà connecté" services={available} />
          <p className="text-[12px] text-muted">
            Tes données servent seulement à remplir tes encarts Santé. Elles ne sont ni vendues, ni visibles par les autres.{' '}
            <a href="/confidentialite/" target="_blank" rel="noopener" className="text-dark underline">Confidentialité</a>
          </p>
        </BottomSheet>
      )}
    </>
  )
}

function ServiceList({ title, empty, services }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[12px] text-muted">{title}</h3>
      {services.length ? services.map(s => <ServiceRow key={s.id} service={s} />) : <p className="text-[13px] text-accent py-2">{empty}</p>}
    </section>
  )
}

function ServiceRow({ service: s }) {
  const [confirm, setConfirm] = useState(false)
  const needsConnect = !s.connected || s.expired
  return (
    <div className="rounded-[20px] bg-surface border border-line p-4 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 shrink-0 rounded-full bg-soft text-dark flex items-center justify-center"><s.Icon size={18} /></span>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold tracking-tight text-dark">{s.name}</p>
          <p role={s.failed ? 'alert' : undefined} className={`text-[12px] break-words ${s.failed ? 'text-[#FF5A5F]' : 'text-muted'}`}>{s.text}</p>
          {s.lastData && <p className="text-[12px] text-muted">{s.lastData}</p>}
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={needsConnect ? s.connect : s.refresh} disabled={s.busy}
          className="flex-1 h-11 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-50">
          {s.busy ? 'Un instant…' : s.expired ? 'Reconnecter' : needsConnect ? 'Connecter' : 'Actualiser'}
        </button>
        {s.connected && (
          <button onClick={() => (confirm ? s.disconnect() : setConfirm(true))} disabled={s.busy} style={NOMIN}
            className={`h-11 px-4 rounded-full border text-[13px] font-medium disabled:opacity-50 ${confirm ? 'border-[#FF5A5F]/60 text-[#FF5A5F]' : 'border-line text-muted'}`}>
            {confirm ? 'Confirmer' : 'Déconnecter'}
          </button>
        )}
      </div>
    </div>
  )
}
