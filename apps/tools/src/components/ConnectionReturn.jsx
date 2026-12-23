import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppHeader from './AppHeader'
import { useAuth } from '../hooks/useAuth'

// Retour de la page d'autorisation d'un service (Withings, Google). Le code ne sert qu'une fois :
// l'échange n'est lancé qu'une fois par chargement, même si React monte la page deux fois.
let exchange = null

/** `texts` : { loading, done, days(n), none } */
export default function ConnectionReturn({ title, service, texts }) {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (loading) return
    if (!user) { navigate('/login', { replace: true }); return }
    let alive = true
    exchange ??= service.finish(window.location.search)
    exchange.then(r => { if (alive) setResult(r) })
    return () => { alive = false }
  }, [user, loading])

  const leave = () => { exchange = null; navigate('/health', { replace: true }) }
  const failed = !!result?.error

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-base">
      <AppHeader title={title} />
      <main className="absolute inset-0 overflow-y-auto">
        <div className="px-4 pt-[92px] pb-10 max-w-xl mx-auto">
          <section key={result ? 'fin' : 'attente'} className="rounded-[24px] bg-surface border border-line p-5 flex flex-col gap-4" aria-live="polite">
            <div>
              <h2 className="text-[20px] font-semibold tracking-tight text-dark">
                {!result ? texts.loading : failed ? 'Connexion non terminée' : texts.done}
              </h2>
              <p className="text-[13px] text-muted mt-1 break-words">
                {!result ? 'Ça prend quelques secondes.'
                  : failed ? service.message(result)
                  : result.days > 0 ? texts.days(result.days) : texts.none}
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
