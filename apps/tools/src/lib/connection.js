import { supabase, appUrl } from '@haderos/auth'

// Connexion d'un compte santé (Withings, Fitbit) par une fonction Supabase. Les jetons restent côté serveur.
// Synchro automatique : accueil et Santé la demandent à chaque affichage. Un seul appel part à la fois,
// et la dernière réponse sert pendant 10 min (même pour quelqu'un qui n'a rien relié).
const AUTO_EVERY = 10 * 60 * 1000

/**
 * `fn` : fonction Supabase · `path` : page de retour, à déclarer à l'identique chez le service ·
 * `params()` : envoyé à chaque synchro · `messages` : texte par code d'erreur.
 */
export function createConnection({ fn, path, params = () => ({}), messages }) {
  const stateKey = `${path}_state`
  const redirectUri = () => `${appUrl()}/${path}`
  let pending = null
  let last = null // { at, res }

  async function call(action, body) {
    const { data, error } = await supabase.functions.invoke(fn, { body: { action, ...body } })
    if (error) return { error: error.name === 'FunctionsFetchError' ? 'unreachable' : 'not_deployed' }
    return data
  }

  const MESSAGES = {
    unreachable: `Connexion impossible pour le moment. Vérifie le réseau, ou que la fonction ${fn} est bien déployée dans Supabase.`,
    not_deployed: `La fonction ${fn} ne répond pas. Vérifie qu’elle est déployée dans Supabase.`,
    www: 'Ouvre l’app depuis haderos.com/tools (sans www), puis réessaie.',
    cancelled: 'Tu n’as pas autorisé l’accès.',
    bad_state: 'Cette demande a expiré. Relance la connexion.',
    not_signed_in: 'Ta session HadeTools a expiré. Déconnecte-toi de l’app, reconnecte-toi, puis réessaie.',
    ...messages,
  }

  return {
    sync(force = false) {
      if (!force && last && Date.now() - last.at < AUTO_EVERY) return Promise.resolve({ ...last.res, days: 0 })
      pending ??= call('sync', { force, ...params() })
        .then(res => { last = res.error ? null : { at: Date.now(), res }; return res })
        .finally(() => { pending = null })
      return pending
    },

    async disconnect() {
      last = null
      return call('disconnect')
    },

    // Ouvre la page d'autorisation du service ; renvoie une erreur si elle n'a pas pu s'ouvrir
    async start() {
      // Le service revient toujours sur haderos.com : la session et `state` de www.haderos.com n'y existent pas
      if (window.location.hostname.startsWith('www.')) return { error: 'www' }
      const state = crypto.randomUUID()
      const res = await call('start', { redirect_uri: redirectUri(), state })
      if (!res.url) return res
      localStorage.setItem(stateKey, state)
      window.location.assign(res.url)
      return res
    },

    // Retour du service sur /<path>?code=…&state=… (le code expire vite et ne sert qu'une fois)
    async finish(search) {
      const q = new URLSearchParams(search)
      const expected = localStorage.getItem(stateKey)
      localStorage.removeItem(stateKey)
      if (!q.get('code')) return { error: 'cancelled' }
      if (!expected || q.get('state') !== expected) return { error: 'bad_state' }
      last = null
      return call('connect', { code: q.get('code'), redirect_uri: redirectUri(), ...params() })
    },

    // `res` : réponse de la fonction. La cause exacte est toujours affichée quand il y en a une, ou quand l'erreur est inconnue.
    message({ error, status, message }) {
      const known = MESSAGES[error]
      const detail = [error, status, message].filter(Boolean).join(' · ').slice(0, 300)
      const text = known ?? 'La synchronisation n’a pas marché.'
      return known && !status && !message ? text : `${text} Détail : ${detail}`
    },
  }
}
