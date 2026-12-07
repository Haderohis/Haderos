import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY manquantes. ' +
    'Copier .env.example en .env.local (dans le dossier de l\'app) et renseigner vos valeurs.'
  )
}

/**
 * Client Supabase unique pour toutes les apps Haderos.
 *
 * Pourquoi la session est partagée : portfolio, tools et party sont servis sur
 * le MÊME domaine (haderos.fr/, /tools/, /party/). Le localStorage est lié à
 * l'origine (protocole + domaine), pas au chemin, donc toutes les apps lisent
 * et écrivent la même clé de session `sb-<ref>-auth-token`.
 *
 * Ne pas changer `storageKey` : cela déconnecterait tous les utilisateurs.
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

/** URL publique de l'app courante (ex. https://haderos.fr/party/), sans slash final. */
export function appUrl() {
  const base = import.meta.env.VITE_APP_URL ?? (window.location.origin + import.meta.env.BASE_URL)
  return base.replace(/\/$/, '')
}
