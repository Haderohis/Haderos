import { createConnection } from './connection'
import { toDateStr } from './date'

// Google Fitbit (API Google Health) → pas, sommeil et fréquence cardiaque
export const fitbit = createConnection({
  fn: 'fitbit-sync',
  path: 'fitbit',
  params: () => ({ today: toDateStr(new Date()) }),
  messages: {
    no_key: 'Ajoute GOOGLE_HEALTH_CLIENT_ID et GOOGLE_HEALTH_CLIENT_SECRET dans les secrets Supabase.',
    no_table: 'Lance supabase/fitbit.sql dans Supabase.',
    api_disabled: 'Active « Google Health API » dans ton projet Google Cloud, puis réessaie dans quelques minutes.',
    missing_scope: 'Il manque un accès. Relance la connexion et coche toutes les cases (activité, sommeil, mesures de santé) sur l’écran de Google.',
    reconnect: 'Google demande une nouvelle autorisation. Reconnecte ta Fitbit.',
    busy: 'Google est occupé. Réessaie dans quelques minutes.',
    code_refused: 'Google a refusé la connexion. Relance-la ; si ça recommence, vérifie l’identifiant et le secret dans Supabase.',
    google: 'Google a refusé de donner tes données. Vérifie que ce compte Google est bien celui de ta Fitbit.',
    db: 'Les données n’ont pas pu être enregistrées. Vérifie que fitbit.sql, fitbit_sleep.sql et sport_heart.sql ont été lancés dans Supabase.',
  },
})
