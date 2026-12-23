import { supabase } from './supabase'
import { assignSpools, jobGrams } from './print3d'

// Compte Bambu Lab, par la fonction Supabase bambu-sync (la clé de connexion reste côté serveur).
// La fonction renvoie l'historique ; c'est l'app qui l'enregistre et choisit les bobines.

const MESSAGES = {
  unreachable: 'Connexion impossible pour le moment. Vérifie le réseau, ou que la fonction bambu-sync est bien déployée dans Supabase.',
  not_deployed: 'La fonction bambu-sync ne répond pas. Vérifie qu’elle est déployée dans Supabase.',
  no_table: 'Relance supabase/print3d.sql dans Supabase.',
  not_signed_in: 'Ta session HadeTools a expiré. Reconnecte-toi à l’app, puis réessaie.',
  reconnect: 'Bambu Lab demande de te reconnecter.',
  bad_email: 'Cette adresse e-mail n’est pas valide.',
  code_refused: 'Ce code n’est pas le bon.',
  code_expired: 'Ce code a expiré. Demandes-en un nouveau.',
  tfa: 'Ton compte Bambu Lab demande une double authentification, que l’app ne gère pas encore.',
  blocked: 'Bambu Lab a bloqué la demande du serveur. Réessaie plus tard.',
  busy: 'Bambu Lab reçoit trop de demandes. Réessaie dans quelques minutes.',
  no_printer: 'Aucune imprimante n’est reliée à ce compte Bambu Lab.',
  offline: 'L’imprimante ne répond pas. Vérifie qu’elle est allumée et connectée.',
  refused: 'L’imprimante a refusé la commande.',
}
export const bambuMessage = ({ error, message }) => {
  const text = MESSAGES[error] ?? 'La liaison avec Bambu Lab n’a pas marché.'
  return MESSAGES[error] && !message ? text : `${text} Détail : ${[error, message].filter(Boolean).join(' · ')}`
}

export async function bambu(action, body) {
  const { data, error } = await supabase.functions.invoke('bambu-sync', { body: { action, ...body } })
  if (error) return { error: error.name === 'FunctionsFetchError' ? 'unreachable' : 'not_deployed' }
  return data
}

export async function fetchCover(url) {
  const res = await bambu('cover', { url })
  if (!res.data) return null
  return new Blob([Uint8Array.from(atob(res.data), c => c.charCodeAt(0))], { type: res.type })
}

const near = (a, b, share) => Math.abs(a - b) <= Math.max(a, b) * share
const HALF_DAY = 12 * 3600 * 1000

/**
 * Impressions de Bambu Lab → ce qu'il faut enregistrer.
 * `jobs` : toutes les impressions, masquées comprises (une impression supprimée ne revient pas).
 * - `rows` : nouvelles impressions. Une bobine n'est débitée que si elle existait déjà au début de l'impression.
 * - `links` : impressions déjà ajoutées à la main (même moment, même poids, même durée), à relier au lieu de les doubler.
 */
export function planImport(tasks, jobs, spools) {
  const known = new Set(jobs.map(j => j.external_id).filter(Boolean))
  const manual = jobs.filter(j => !j.external_id && !j.hidden)
  const stock = spools.map(s => ({ ...s }))
  const rows = [], links = []
  for (const t of [...tasks].sort((a, b) => new Date(a.ended_at) - new Date(b.ended_at))) {
    if (known.has(t.id)) continue
    known.add(t.id)
    const grams = t.filaments.reduce((a, f) => a + f.grams, 0)
    const twin = manual.findIndex(j => Math.abs(new Date(j.printed_at) - new Date(t.ended_at)) < HALF_DAY && near(jobGrams(j), grams, 0.1) && near(j.duration_minutes, t.minutes, 0.2))
    if (twin >= 0) { links.push({ id: manual[twin].id, external_id: t.id }); manual.splice(twin, 1); continue }
    rows.push({
      external_id: t.id, title: t.title, printed_at: t.ended_at, duration_minutes: t.minutes, failed: t.failed, link: t.link,
      filaments: t.filaments.flatMap(f => {
        const known = (date) => stock.filter(s => new Date(s.created_at) <= new Date(date))
        const parts = assignSpools(f, known(t.started_at), known(t.ended_at))
        if (!parts.length) return { spool_id: null, material: f.material, color_name: null, color: f.color, grams: f.grams }
        return parts.map(({ spool, grams: g }) => {
          spool.left = Math.max(0, Math.round((spool.left - g) * 10) / 10)
          return { spool_id: spool.id, material: spool.material, color_name: spool.color_name, color: spool.color, grams: g }
        })
      }),
    })
  }
  return { rows, links }
}
