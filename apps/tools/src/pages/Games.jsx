import { useNavigate } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import { FOND } from '../lib/visuels'
import { selon } from '../lib/palette'

// Onglet Jeux : liste des jeux disponibles. Chaque jeu a sa route /games/<slug>.
const GAMES = [
  {
    slug: 'sondage',
    title: 'Le Grand Sondage',
    kicker: 'Jeu en équipes',
    desc: 'On a demandé à 100 personnes… À vous de trouver leurs réponses les plus fréquentes.',
  },
  {
    slug: 'flags',
    title: 'Red flag ou Green flag ?',
    kicker: 'Jeu de groupe',
    tint: selon('linear-gradient(120deg, rgba(255,90,95,0.9), transparent 50%, rgba(63,214,138,0.85))', 'linear-gradient(118deg, #5C3E3A 50%, #3C5449 50%)'),
    desc: '125 situations à juger ensemble : amour, amitié, quotidien, soirée, travail.',
  },
]

export default function Games() {
  const navigate = useNavigate()
  return (
    <div className="min-h-dvh bg-base">
      <AppHeader title="Jeux" />
      <main className="relative pt-[92px] pb-16 px-4 pc:px-8">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page pc:grid pc:grid-cols-2">
          {GAMES.map(g => (
            <button key={g.slug} onClick={() => navigate(`/games/${g.slug}`)}
              className="relative overflow-hidden text-left rounded-[24px] border border-line bg-surface min-h-[190px] p-5 flex flex-col justify-end">
              <div className="absolute inset-0 fond opacity-80" style={{ backgroundImage: `url(${FOND})` }} />
              {g.tint && <div className="absolute inset-0 mix-blend-color" style={{ background: g.tint }} />}
              <div className="voile absolute inset-0 bg-gradient-to-t pc:bg-gradient-to-r from-black/85 via-black/40 to-transparent" />
              <div className="relative">
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{g.kicker}</p>
                <p className="text-[26px] font-semibold tracking-tight text-dark leading-tight mt-1">{g.title}</p>
                <p className="text-[13px] text-muted mt-1 max-w-[85%]">{g.desc}</p>
                <span className="inline-flex mt-4 h-10 px-5 items-center rounded-full bg-primary text-on-primary text-[14px] font-semibold">Jouer</span>
              </div>
            </button>
          ))}
          {/* Emplacement « à venir » : volontairement discret (pointillés, sans image) pour ne pas ressembler à un jeu jouable */}
          <div className="rounded-[24px] border border-dashed border-line-strong p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 shrink-0 rounded-full border border-dashed border-line-strong flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Bientôt</p>
              <p className="mt-0.5 text-[14px] font-medium text-muted">D’autres jeux arriveront prochainement.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
