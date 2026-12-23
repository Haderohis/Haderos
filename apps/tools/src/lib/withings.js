import { createConnection } from './connection'

// Balance Withings → poids, muscle, graisse
export const withings = createConnection({
  fn: 'withings-sync',
  path: 'withings',
  messages: {
    no_key: 'Ajoute WITHINGS_CLIENT_ID et WITHINGS_CLIENT_SECRET dans les secrets Supabase.',
    no_table: 'Lance supabase/withings.sql dans Supabase.',
    reconnect: 'Withings demande une nouvelle autorisation. Reconnecte ta balance.',
    busy: 'Withings est occupé. Réessaie dans quelques minutes.',
    code_refused: 'Withings a refusé la connexion. Relance-la ; si ça recommence, vérifie l’identifiant, le secret et l’adresse de retour.',
    db: 'Les pesées n’ont pas pu être enregistrées. Vérifie que health_logs_add_columns.sql a été lancé dans Supabase.',
  },
})
