import { useEffect, useMemo, useState } from 'react'
import RevealText from '../components/RevealText'
import { useNavigate } from 'react-router-dom'
import { FLAG_CARDS, FLAG_CATEGORIES } from '../lib/flagCards'
import { teinte } from '../lib/palette'

// « Red flag ou Green flag ? » : jeu de groupe sur un seul téléphone.
// Une situation s'affiche, le groupe débat puis vote en même temps (pouce en bas = red, en haut = green).
// L'animateur compte les votes avec les boutons, révèle le verdict, puis passe à la carte suivante.
// Pioche sans répétition (survit d'une partie à l'autre) ; partie en cours gardée sur l'appareil.

const NOMIN = { minWidth: 0, minHeight: 0 }
const RED = teinte('#FF5A5F')
const GREEN = teinte('#3FD68A')
const LS_GAME = 'flags_game'
const LS_PLAYED = 'flags_played'

function loadJSON(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback } catch { return fallback }
}
function saveJSON(key, v) {
  try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)) } catch { /* quota */ }
}
function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
function pickCards(pool, n) {
  const played = new Set(loadJSON(LS_PLAYED, []))
  let fresh = pool.filter(c => !played.has(c.text))
  if (fresh.length < n) { for (const c of pool) played.delete(c.text); fresh = pool }
  const cards = shuffle(fresh).slice(0, n)
  cards.forEach(c => played.add(c.text))
  saveJSON(LS_PLAYED, [...played])
  return cards
}
function verdict(red, green) {
  const total = red + green
  if (!total) return null
  const r = red / total
  if (r === 0.5) return { key: 'tie', label: 'Le groupe est divisé', color: 'rgb(var(--color-dark))' }
  if (r > 0.5) return { key: 'red', label: r === 1 ? 'Red flag unanime' : 'Red flag', color: RED }
  return { key: 'green', label: r === 0 ? 'Green flag unanime' : 'Green flag', color: GREEN }
}

export default function FlagGame() {
  const navigate = useNavigate()
  const [game, setGame] = useState(() => loadJSON(LS_GAME, null))
  useEffect(() => saveJSON(LS_GAME, game), [game])

  return (
    <div className="min-h-dvh bg-base">
      <header className="fixed top-0 inset-x-0 z-30 h-[76px] flex items-center px-4 glass-header pc:left-side pc:px-gut">
        <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/games'))} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark pc:static pc:translate-x-0 pc:ml-4 pc:text-[24px] whitespace-nowrap overflow-hidden"><RevealText text="Red flag ou Green flag ?" /></h1>
        {game && (
          <button onClick={() => setGame(null)} style={NOMIN} className="ml-auto h-9 px-3 rounded-full bg-surface border border-line text-[12px] font-semibold text-muted">Quitter</button>
        )}
      </header>
      <main className="pt-[92px] pb-10 px-4 pc:px-8">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc:max-w-3xl">
          {!game ? <Setup onStart={setGame} />
            : game.index >= game.cards.length ? <EndScreen game={game} onQuit={() => setGame(null)} />
            : <CardRound game={game} setGame={setGame} />}
        </div>
      </main>
    </div>
  )
}

function FlagMark({ color, size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" fill={color} fillOpacity="0.9" />
    </svg>
  )
}

function Setup({ onStart }) {
  const [cats, setCats] = useState(() => loadJSON(LS_GAME + '_cats', FLAG_CATEGORIES))
  const [count, setCount] = useState(15)
  const pool = useMemo(() => FLAG_CARDS.filter(c => cats.includes(c.cat)), [cats])
  const n = Math.min(count, pool.length)
  const toggle = (c) => setCats(cs => (cs.includes(c) ? cs.filter(x => x !== c) : [...cs, c]))

  return (
    <>
      <section className="relative overflow-hidden rounded-[24px] bg-surface border border-line p-5">
        <div className="voile absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(120deg, ${RED}26, transparent 45%, transparent 55%, ${GREEN}26)` }} />
        <div className="relative flex items-center gap-2">
          <FlagMark color={RED} /><FlagMark color={GREEN} />
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Jeu de groupe</p>
        </div>
        <p className="relative text-[22px] font-semibold tracking-tight text-dark leading-tight mt-2">Red flag ou green flag ?</p>
        <p className="relative text-[13px] text-muted mt-1.5">Une situation s’affiche. Débattez, puis tout le monde vote en même temps : pouce en bas pour red flag, pouce en haut pour green flag. Compte les votes et révèle le verdict.</p>
      </section>

      <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
        <p className="text-[12px] text-muted">Thèmes</p>
        <div className="flex flex-wrap gap-2">
          {FLAG_CATEGORIES.map(c => {
            const on = cats.includes(c)
            return (
              <button key={c} onClick={() => toggle(c)} style={NOMIN}
                className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold ${on ? 'bg-primary text-on-primary border-transparent' : 'bg-soft text-muted border-line'}`}>
                {c}
              </button>
            )
          })}
        </div>
        <div className="flex items-center justify-between pt-1">
          <p className="text-[12px] text-muted">Cartes <span className="text-accent">· {pool.length} dispo</span></p>
          <div className="flex items-center gap-2">
            <button onClick={() => setCount(c => Math.max(5, c - 5))} style={NOMIN} className="w-9 h-9 rounded-full bg-elevated border border-line text-dark text-[18px]">−</button>
            <span className="w-8 text-center text-[18px] font-semibold text-dark">{n}</span>
            <button onClick={() => setCount(c => Math.min(pool.length, c + 5))} style={NOMIN} className="w-9 h-9 rounded-full bg-elevated border border-line text-dark text-[18px]">+</button>
          </div>
        </div>
      </section>

      <button disabled={!n} onClick={() => { saveJSON(LS_GAME + '_cats', cats); onStart({ cards: pickCards(pool, n).map(c => ({ ...c, red: 0, green: 0, revealed: false })), index: 0 }) }}
        className="h-12 rounded-full bg-primary text-on-primary text-[15px] font-semibold disabled:opacity-40">Lancer la partie</button>
    </>
  )
}

function CardRound({ game, setGame }) {
  const card = game.cards[game.index]
  const total = card.red + card.green
  const v = verdict(card.red, card.green)
  const redPct = total ? Math.round((card.red / total) * 100) : 50

  const patch = (p) => setGame(g => ({ ...g, cards: g.cards.map((c, i) => (i === g.index ? { ...c, ...p } : c)) }))
  const vote = (k, d) => setGame(g => ({ ...g, cards: g.cards.map((c, i) => (i === g.index && !c.revealed ? { ...c, [k]: Math.max(0, c[k] + d) } : c)) }))
  const next = () => setGame(g => ({ ...g, index: g.index + 1 }))
  const prev = () => setGame(g => ({ ...g, index: Math.max(0, g.index - 1) }))

  return (
    <>
      <div className="flex items-center justify-between px-1">
        <p className="text-[12px] text-muted">Carte {game.index + 1} / {game.cards.length}</p>
        <div className="flex gap-1">
          {game.cards.map((c, i) => (
            <span key={i} className="h-1.5 rounded-full transition-all" style={{ width: i === game.index ? 14 : 6, background: i < game.index ? (verdict(c.red, c.green)?.color ?? 'rgb(var(--color-muted))') : i === game.index ? 'rgb(var(--color-dark))' : 'rgb(var(--color-dark) / 0.15)' }} />
          )).slice(Math.max(0, game.index - 8), game.index + 9)}
        </div>
      </div>

      <section key={game.index} className="relative overflow-hidden rounded-[28px] bg-surface border p-6 min-h-[240px] flex flex-col justify-center transition-colors"
        style={{ borderColor: card.revealed && v ? v.color + '88' : 'rgb(var(--color-dark) / 0.08)' }}>
        <div className="absolute inset-0 pointer-events-none transition-opacity"
          style={{ background: card.revealed && v ? `radial-gradient(120% 90% at 50% 0%, ${v.key === 'tie' ? 'rgb(var(--color-dark) / 0.08)' : v.color + '30'}, transparent 70%)` : `linear-gradient(135deg, ${RED}14, transparent 40%, transparent 60%, ${GREEN}14)` }} />
        <p className="relative text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{card.cat}</p>
        <p className="relative text-[23px] font-semibold tracking-tight text-dark leading-snug mt-2">{card.text}</p>
        {card.revealed && v && (
          <p className="relative mt-4 text-[13px] font-semibold uppercase tracking-[0.12em] flex items-center gap-2" style={{ color: v.color }}>
            {v.key !== 'tie' && <FlagMark color={v.color} />}{v.label}
          </p>
        )}
      </section>

      {/* Votes */}
      <section className="grid grid-cols-2 gap-3">
        {[['red', 'Red flag', RED], ['green', 'Green flag', GREEN]].map(([k, label, color]) => (
          <div key={k} className="rounded-[22px] border p-3 flex flex-col items-center gap-2" style={{ borderColor: color + '55', background: color + '12' }}>
            <div className="flex items-center gap-1.5"><FlagMark color={color} size={14} /><span className="text-[13px] font-semibold" style={{ color }}>{label}</span></div>
            <p className="text-[34px] font-semibold text-dark leading-none tabular-nums">{card[k]}</p>
            {!card.revealed && (
              <div className="flex items-center gap-2">
                <button onClick={() => vote(k, -1)} style={NOMIN} className="w-10 h-10 rounded-full bg-elevated border border-line text-dark text-[18px]" aria-label="Retirer un vote">−</button>
                <button onClick={() => vote(k, 1)} style={{ ...NOMIN, background: color }} className="w-14 h-10 rounded-full text-black text-[18px] font-semibold" aria-label="Ajouter un vote">+1</button>
              </div>
            )}
          </div>
        ))}
      </section>

      {card.revealed && total > 0 && (
        <div className="h-3 rounded-full overflow-hidden flex bg-elevated">
          <div className="h-full transition-all duration-700" style={{ width: `${redPct}%`, background: RED }} />
          <div className="h-full flex-1" style={{ background: GREEN }} />
        </div>
      )}

      {!card.revealed ? (
        <button disabled={!total} onClick={() => patch({ revealed: true })} className="h-12 rounded-full bg-primary text-on-primary text-[15px] font-semibold disabled:opacity-40">Révéler le verdict</button>
      ) : (
        <div className="flex gap-2">
          <button onClick={() => patch({ revealed: false })} className="h-12 px-4 rounded-full bg-elevated border border-line text-[13px] font-semibold text-muted">Modifier</button>
          <button onClick={next} className="flex-1 h-12 rounded-full bg-primary text-on-primary text-[15px] font-semibold">
            {game.index + 1 >= game.cards.length ? 'Voir le bilan' : 'Carte suivante'}
          </button>
        </div>
      )}
      <div className="flex justify-between">
        {game.index > 0 ? <button onClick={prev} style={NOMIN} className="h-9 px-3 text-[12px] text-muted">‹ Carte précédente</button> : <span />}
        {!card.revealed && <button onClick={next} style={NOMIN} className="h-9 px-3 text-[12px] text-muted">Passer ›</button>}
      </div>
    </>
  )
}

function EndScreen({ game, onQuit }) {
  const voted = game.cards.filter(c => c.red + c.green > 0)
  const reds = voted.filter(c => verdict(c.red, c.green)?.key === 'red').length
  const greens = voted.filter(c => verdict(c.red, c.green)?.key === 'green').length
  const divisive = [...voted].sort((a, b) => Math.abs(a.red / (a.red + a.green) - 0.5) - Math.abs(b.red / (b.red + b.green) - 0.5))[0]
  const worst = [...voted].sort((a, b) => b.red / (b.red + b.green) - a.red / (a.red + a.green))[0]
  return (
    <>
      <section className="relative overflow-hidden rounded-[24px] bg-surface border border-line p-6 text-center">
        <div className="voile absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(120deg, ${RED}22, transparent 45%, transparent 55%, ${GREEN}22)` }} />
        <p className="relative text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Bilan</p>
        <div className="relative flex items-center justify-center gap-8 mt-3">
          <div><p className="text-[44px] font-semibold leading-none" style={{ color: RED }}>{reds}</p><p className="text-[12px] text-muted mt-1">red flags</p></div>
          <div><p className="text-[44px] font-semibold leading-none" style={{ color: GREEN }}>{greens}</p><p className="text-[12px] text-muted mt-1">green flags</p></div>
        </div>
      </section>
      {divisive && (
        <section className="rounded-[24px] bg-surface border border-line p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Le plus de débat</p>
          <p className="text-[15px] font-semibold text-dark mt-1">{divisive.text}</p>
          <p className="text-[12px] text-muted mt-1">{divisive.red} red · {divisive.green} green</p>
        </section>
      )}
      {worst && worst.red > 0 && worst !== divisive && (
        <section className="rounded-[24px] bg-surface border p-4" style={{ borderColor: RED + '55' }}>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: RED }}>Le plus gros red flag</p>
          <p className="text-[15px] font-semibold text-dark mt-1">{worst.text}</p>
          <p className="text-[12px] text-muted mt-1">{worst.red} red · {worst.green} green</p>
        </section>
      )}
      <button onClick={onQuit} className="h-12 rounded-full bg-primary text-on-primary text-[15px] font-semibold">Nouvelle partie</button>
    </>
  )
}
