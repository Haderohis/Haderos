import { useEffect, useState } from 'react'
import BottomSheet from './BottomSheet'
import { useBackClose } from '../hooks/useBackClose'
import { supabase } from '../lib/supabase'
import { clockOf, whenText } from '../lib/sessionTime'
import { withings } from '../lib/withings'
import { fitbit } from '../lib/fitbit'
import withingsLogo from '../assets/logos/services/withings-blanc.png'
import googleHealthLogo from '../assets/logos/services/google-health.png'

const NOMIN = { minWidth: 0, minHeight: 0 }

// Logos officiels, jamais recolorés, déformés ni redessinés (règles des deux marques, voir CLAUDE.md « Page Santé »).
// Withings n'a qu'un logo en toutes lettres : il est dans une capsule de même hauteur que les cercles.
function ServiceLogo({ logo, large = false, className = '' }) {
  const size = logo.wide
    ? (large ? 'h-10 px-3' : 'h-7 px-2.5')
    : (large ? 'w-10 h-10' : 'w-7 h-7')
  const img = logo.wide
    ? (large ? 'w-[72px]' : 'w-[56px]')
    : (large ? 'w-8' : 'w-6')
  return (
    <span className={`relative shrink-0 rounded-full flex items-center justify-center ${size} ${className}`}>
      <img src={logo.src} alt="" className={`${img} h-auto max-w-none`} />
    </span>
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
  { id: 'withings', name: 'Balance Withings', logo: { src: withingsLogo, wide: true }, api: withings, pitch: 'Poids, muscle et graisse se remplissent tout seuls' },
  { id: 'fitbit', name: 'Google Health', logo: { src: googleHealthLogo }, api: fitbit, pitch: 'Pas, sommeil et fréquence cardiaque de ta Fitbit se remplissent tout seuls' },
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

// Bandeau fin en haut de Santé : un logo par connexion actuelle ; au toucher, la fenêtre des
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
            <span key={s.id} className="relative">
              <ServiceLogo logo={s.logo} className="bg-elevated border border-line-strong ring-1 ring-surface" />
              {s.failed && <span className="absolute z-10 -top-1 -right-0.5 w-2 h-2 rounded-full bg-danger" />}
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
        <ServiceLogo logo={s.logo} large className="bg-soft" />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold tracking-tight text-dark">{s.name}</p>
          <p role={s.failed ? 'alert' : undefined} className={`text-[12px] break-words ${s.failed ? 'text-danger' : 'text-muted'}`}>{s.text}</p>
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
            className={`h-11 px-4 rounded-full border text-[13px] font-medium disabled:opacity-50 ${confirm ? 'border-danger/60 text-danger' : 'border-line text-muted'}`}>
            {confirm ? 'Confirmer' : 'Déconnecter'}
          </button>
        )}
      </div>
    </div>
  )
}
