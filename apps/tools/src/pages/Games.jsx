import { useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import EmptyState from '../components/EmptyState'
import chromeLiquide from '../assets/chrome-liquide.jpg'

// Onglet Jeux : liste des jeux disponibles. Chaque jeu a sa route /games/<slug>.
const GAMES = [
  {
    slug: 'sondage',
    title: 'Le Grand Sondage',
    kicker: 'Jeu en équipes',
    desc: 'On a demandé à 100 personnes… À vous de trouver leurs réponses les plus fréquentes.',
  },
]

export default function Games() {
  const navigate = useNavigate()
  return (
    <div className="min-h-dvh bg-base">
      <AppHeader title="Jeux" />
      <main className="relative pt-[92px] pb-16 px-4">
        <div className="max-w-xl mx-auto flex flex-col gap-4">
          {GAMES.map(g => (
            <button key={g.slug} onClick={() => navigate(`/games/${g.slug}`)}
              className="relative overflow-hidden text-left rounded-[24px] border border-line bg-surface min-h-[190px] p-5 flex flex-col justify-end">
              <div className="absolute inset-0 bg-cover bg-center opacity-80" style={{ backgroundImage: `url(${chromeLiquide})` }} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
              <div className="relative">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{g.kicker}</p>
                <p className="text-[26px] font-semibold tracking-tight text-dark leading-tight mt-1">{g.title}</p>
                <p className="text-[13px] text-muted mt-1 max-w-[85%]">{g.desc}</p>
                <span className="inline-flex mt-4 h-10 px-5 items-center rounded-full bg-primary text-on-primary text-[14px] font-semibold">Jouer</span>
              </div>
            </button>
          ))}
          <EmptyState size="sm" kicker="Bientôt" title="D’autres jeux arrivent" subtitle="Dis-moi lequel tu veux ensuite." />
        </div>
      </main>
    </div>
  )
}
