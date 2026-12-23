import ConnectionReturn from '../components/ConnectionReturn'
import { withings } from '../lib/withings'

const TEXTS = {
  loading: 'Import de tes pesées…',
  done: 'Ta balance est connectée',
  days: (n) => `${n} jour${n > 1 ? 's' : ''} de pesées récupéré${n > 1 ? 's' : ''}. Les prochaines arriveront à l’ouverture de l’app.`,
  none: 'Aucune pesée trouvée sur la dernière année. Les prochaines arriveront à l’ouverture de l’app.',
}

export default function Withings() {
  return <ConnectionReturn title="Balance Withings" service={withings} texts={TEXTS} />
}
