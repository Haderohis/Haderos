import ConnectionReturn from '../components/ConnectionReturn'
import { fitbit } from '../lib/fitbit'

const TEXTS = {
  loading: 'Import de tes pas et de tes nuits…',
  done: 'Ta Fitbit est connectée',
  days: (n) => `${n} jour${n > 1 ? 's' : ''} récupéré${n > 1 ? 's' : ''}. La suite arrivera à l’ouverture de l’app.`,
  none: 'Aucune nouvelle donnée sur la dernière année. La suite arrivera à l’ouverture de l’app.',
}

export default function Fitbit() {
  return <ConnectionReturn title="Google Fitbit" service={fitbit} texts={TEXTS} />
}
