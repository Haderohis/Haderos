import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import { useAuth } from '../hooks/useAuth'
import { finishWithings, withingsMessage } from '../lib/withings'

// Retour de la page d'autorisation Withings. Le code ne sert qu'une fois : l'échange n'est lancé
// qu'une fois par chargement, même si React monte la page deux fois.
let exchange = null

export default function Withings() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (loading) return
    if (!user) { navigate('/login', { replace: true }); return }
    let alive = true
    exchange ??= finishWithings(window.location.search)
    exchange.then(r => { if (alive) setResult(r) })
    return () => { alive = false }
  }, [user, loading])

  const leave = () => { exchange = null; navigate('/health', { replace: true }) }
  const failed = !!result?.error

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-base">
      <AppHeader title="Balance Withings" />
      <main className="absolute inset-0 overflow-y-auto">
        <div className="px-4 pt-[92px] pb-10 max-w-xl mx-auto">
          <section key={result ? 'fin' : 'attente'} className="rounded-[24px] bg-surface border border-line p-5 flex flex-col gap-4" aria-live="polite">
            <div>
              <h2 className="text-[20px] font-semibold tracking-tight text-dark">
                {!result ? 'Import de tes pesées…' : failed ? 'Connexion non terminée' : 'Ta balance est connectée'}
              </h2>
              <p className="text-[13px] text-muted mt-1">
                {!result ? 'Ça prend quelques secondes.'
                  : failed ? withingsMessage(result.error)
                  : result.days > 0 ? `${result.days} jour${result.days > 1 ? 's' : ''} de pesées récupéré${result.days > 1 ? 's' : ''}. Les prochaines arriveront à l’ouverture de l’app.`
                  : 'Aucune pesée trouvée sur la dernière année. Les prochaines arriveront à l’ouverture de l’app.'}
              </p>
            </div>
            {result && (
              <button onClick={leave} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold">
                Voir ma santé
              </button>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
