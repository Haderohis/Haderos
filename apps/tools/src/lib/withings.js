import { supabase, appUrl } from '@haderos/auth'

// Balance Withings (fonction Supabase « withings-sync »). Les jetons restent côté serveur.
const STATE_KEY = 'withings_state'
const redirectUri = () => `${appUrl()}/withings` // à déclarer à l'identique dans l'app Withings

async function call(action, params) {
  const { data, error } = await supabase.functions.invoke('withings-sync', { body: { action, ...params } })
  if (error) return { error: error.name === 'FunctionsFetchError' ? 'unreachable' : 'not_deployed' }
  return data
}

// Synchro automatique : accueil et Santé la demandent à chaque affichage. Un seul appel part à la fois,
// et la dernière réponse sert pendant 10 min (même pour un compte sans balance).
const AUTO_EVERY = 10 * 60 * 1000
let pending = null
let last = null // { at, res }
export function syncWithings(force = false) {
  if (!force && last && Date.now() - last.at < AUTO_EVERY) return Promise.resolve({ ...last.res, days: 0 })
  pending ??= call('sync', { force })
    .then(res => { last = res.error ? null : { at: Date.now(), res }; return res })
    .finally(() => { pending = null })
  return pending
}

export async function disconnectWithings() {
  last = null
  return call('disconnect')
}

// Ouvre la page d'autorisation Withings ; renvoie une erreur si elle n'a pas pu s'ouvrir
export async function startWithings() {
  // Withings revient toujours sur haderos.com : la session et `state` de www.haderos.com n'y existent pas
  if (window.location.hostname.startsWith('www.')) return { error: 'www' }
  const state = crypto.randomUUID()
  const res = await call('start', { redirect_uri: redirectUri(), state })
  if (!res.url) return res
  localStorage.setItem(STATE_KEY, state)
  window.location.assign(res.url)
  return res
}

// Retour de Withings sur /withings?code=…&state=… (le code n'est valable que 30 s, une seule fois)
export async function finishWithings(search) {
  const q = new URLSearchParams(search)
  const expected = localStorage.getItem(STATE_KEY)
  localStorage.removeItem(STATE_KEY)
  if (!q.get('code')) return { error: 'cancelled' }
  if (!expected || q.get('state') !== expected) return { error: 'bad_state' }
  last = null
  return call('connect', { code: q.get('code'), redirect_uri: redirectUri() })
}

const MESSAGES = {
  unreachable: 'Connexion impossible pour le moment. Vérifie le réseau, ou que la fonction withings-sync est bien déployée dans Supabase.',
  not_deployed: 'La fonction withings-sync ne répond pas. Vérifie qu’elle est déployée dans Supabase.',
  www: 'Ouvre l’app depuis haderos.com/tools (sans www), puis réessaie.',
  no_key: 'Ajoute WITHINGS_CLIENT_ID et WITHINGS_CLIENT_SECRET dans les secrets Supabase.',
  no_table: 'Lance supabase/withings.sql dans Supabase.',
  reconnect: 'Withings demande une nouvelle autorisation. Reconnecte ta balance.',
  busy: 'Withings est occupé. Réessaie dans quelques minutes.',
  cancelled: 'Tu n’as pas autorisé l’accès.',
  bad_state: 'Cette demande a expiré. Relance la connexion.',
  code_refused: 'Withings a refusé la connexion. Relance-la ; si ça recommence, vérifie l’identifiant, le secret et l’adresse de retour.',
  db: 'Les pesées n’ont pas pu être enregistrées. Vérifie que health_logs_add_columns.sql a été lancé dans Supabase.',
}
export const withingsMessage = (error) => MESSAGES[error] ?? 'La synchronisation n’a pas marché. Réessaie plus tard.'
