import { useMemo, useState } from 'react'
import '@fontsource/anton'
import EmptyState from './EmptyState'
import { AxisRow, HitZones, Marker, TipRow, labelIndices } from './ChartKit'
import { RankEmblem } from './RankedChallenge'
import { useTheme } from '../contexts/ThemeContext'
import { apexBase, rankName } from '../lib/ranked'
import { compareSides, rankCurves } from '../lib/rankedDuo'
import { FOND_BAS } from '../lib/visuels'
import { teinte } from '../lib/palette'
import { agentImage, mapImage } from '../lib/valorantVisuals'

// Onglet « Comparer » d'un challenge à deux (demande utilisateur 2026-12-27). Calculs : lib/rankedDuo.js.
// a = la personne connectée (« Toi »), b = l'autre ; une couleur chacun, la même dans tout l'écran.
// sync = le bouton « Synchroniser » (demande utilisateur 2026-12-28).

const COLOR = { a: teinte('#7FD4F0'), b: teinte('#FF8A4C') }
const CARD = 'rounded-[24px] bg-surface border border-line p-4'
const H2 = 'text-[15px] font-semibold tracking-tight text-dark'
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`
const shortDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')

const Dot = ({ who }) => <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: COLOR[who] }} />
const Legend = ({ name }) => (
  <div data-late className="flex items-center gap-3 text-[12px] text-muted min-w-0">
    <span className="flex items-center gap-1.5 shrink-0"><Dot who="a" />Toi</span>
    <span className="flex items-center gap-1.5 min-w-0"><Dot who="b" /><span className="truncate">{name}</span></span>
  </div>
)

const show = (d, v) => {
  if (v == null) return '–'
  const n = Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: d.digits ?? 0, maximumFractionDigits: d.digits ?? 0 })
  return `${v < 0 ? '−' : d.signed && v > 0 ? '+' : ''}${n}${d.suffix ?? ''}`
}

function Ranks({ def, a, b, name, gap, sync }) {
  const { dark } = useTheme()
  const side = (who, label, s) => (
    <div className="flex-1 min-w-0 flex flex-col items-center text-center">
      <RankEmblem def={def} tier={s.current?.tier} division={s.current?.division} size={72} />
      <p className="mt-2 max-w-full flex items-center gap-1.5 text-[13px] text-muted"><Dot who={who} /><span className="truncate">{label}</span></p>
      <p className="text-[15px] font-semibold text-dark">{s.current ? rankName(def, s.current, { lp: false }) : 'Rang inconnu'}</p>
      {s.current && <p className="text-[12px] text-muted">{s.current.lp ?? 0} {def.unit}</p>}
    </div>
  )
  return (
    <section className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${dark ? 'fond fond-bas' : ''}`} style={dark ? { backgroundImage: `url(${FOND_BAS})` } : undefined}>
      {dark && <div className="voile absolute inset-0 bg-black/70" />}
      <div className="relative p-5">
        <div className="flex items-start gap-3">
          {side('a', 'Toi', a)}
          <span className="mt-6 text-[13px] font-semibold text-muted">VS</span>
          {side('b', name, b)}
        </div>
        {gap != null && (
          <p className="mt-4 text-center text-[15px] font-semibold text-dark">
            {gap === 0 ? 'Vous êtes à égalité' : `${gap > 0 ? 'Tu as' : `${name} a`} ${Math.abs(gap)} ${def.unit} d’avance`}
          </p>
        )}
        {sync && <div className="mt-4 flex items-center justify-center gap-2">{sync}</div>}
      </div>
    </section>
  )
}

// Face à face inspiré des visuels « Alpha vs Omega » de Valorant, mais dans la charte du site (demandes utilisateur
// 2026-12-28 : la version menthe / vert / orange tranchait trop) : carte et couleurs du thème, on ne garde du jeu
// que les pans coupés, l'opposition gauche / droite et la police. Anton (licence libre) ressemble à celle du jeu.
const ANTON = { fontFamily: "'Anton', 'Arial Narrow', sans-serif" }
const CUT = 'polygon(0 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%)'
const SLANT = { a: 'polygon(0 0, 100% 0, calc(100% - 12px) 100%, 0 100%)', b: 'polygon(0 0, 100% 0, 100% 100%, 12px 100%)' }
// Trait plein au bord extérieur, puis la couleur de la personne qui s'efface vers le centre
const glow = (who) => {
  const c = COLOR[who]
  return `linear-gradient(${who === 'a' ? 90 : 270}deg, ${c} 0 3px, ${c}59 3px, ${c}14 100%)`
}

// Qui mène, en gros : son agent le plus joué devant la carte où il gagne le plus, en transparence (demande
// utilisateur 2026-12-28). À égalité, les deux agents, un de chaque côté.
const FADE = 'linear-gradient(90deg, transparent, #000 18%)' // les images larges sont rognées : bord intérieur fondu
const heroOf = (side) => side.topPicks.map(p => agentImage(p.name)).find(Boolean)
const mapOf = (maps, who) => {
  const wins = (m) => (who === 'b' ? 0 : m.a * (m.rateA ?? 0)) + (who === 'a' ? 0 : m.b * (m.rateB ?? 0))
  return maps.filter(m => mapImage(m.name)).sort((x, y) => wins(y) - wins(x))[0]
}

function Leader({ score, name, a, b, maps }) {
  const lead = score.a === score.b ? null : score.a > score.b ? 'a' : 'b'
  const top = Math.max(score.a, score.b), low = Math.min(score.a, score.b)
  const map = mapOf(maps, lead)
  const agent = (side, className) => {
    const src = heroOf(side)
    return src && <img src={src} alt="" className={`absolute bottom-0 h-[94%] object-cover object-top ${className}`} style={{ WebkitMaskImage: FADE, maskImage: FADE }} />
  }
  return (
    <div className="relative mt-3 h-[172px] overflow-hidden bg-soft text-dark" style={{ clipPath: CUT }}>
      {map && <img src={mapImage(map.name)} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />}
      <div className="absolute inset-0" style={{ background: lead ? `linear-gradient(90deg, ${COLOR[lead]} 0 3px, ${COLOR[lead]}73 3px, ${COLOR[lead]}00 75%)` : `linear-gradient(90deg, ${COLOR.a}59, transparent 45%, transparent 55%, ${COLOR.b}59)` }} />
      {lead ? agent(lead === 'a' ? a : b, 'right-0 w-[52%]') : <>{agent(a, 'left-0 w-[36%] -scale-x-100')}{agent(b, 'right-0 w-[36%]')}</>}
      <div className={`relative h-full flex flex-col justify-end pb-3 uppercase [text-shadow:0_2px_12px_rgb(0_0_0/0.6)] ${lead ? 'pl-4 w-[58%]' : 'items-center'}`} style={ANTON}>
        <p className="max-w-full text-[32px] leading-[1.2] tracking-[0.01em]">
          {lead === 'b' ? <><span className="block truncate pt-1">{name}</span>mène</> : lead ? 'Tu mènes' : 'Égalité'}
        </p>
        <p className="text-[44px] leading-[1.25]" aria-label={`${top} à ${low}`}>{top}<span className="mx-1.5 opacity-60">-</span>{low}</p>
      </div>
    </div>
  )
}

function Duels({ duels, score, name, a, b, maps }) {
  // Le meilleur des deux : bloc à sa couleur ; l'autre : bloc neutre, chiffre en retrait
  const value = (d, who) => {
    const [, n, unit] = show(d, d[who]).match(/^(\S+)(.*)$/)
    return (
      <div className={`h-11 min-w-0 flex items-center px-3 whitespace-nowrap bg-soft ${who === 'b' ? 'justify-end' : ''} ${d.lead && d.lead !== who ? 'text-muted' : 'text-dark'}`}
        style={{ ...ANTON, clipPath: SLANT[who], backgroundImage: d.lead === who ? glow(who) : undefined }}>
        <span className="text-[22px] leading-[1.35]">{n}{unit && <span className="text-[14px]">{unit}</span>}</span>
        {d.lead === who && <span className="sr-only"> (devant)</span>}
      </div>
    )
  }
  return (
    <section className={CARD}>
      <h2 className={H2}>Face à face</h2>
      <Leader score={score} name={name} a={a} b={b} maps={maps} />
      <div className="mt-3 flex justify-between gap-6 text-[12px] text-muted">
        <span className="shrink-0 flex items-center gap-1.5"><Dot who="a" />Toi</span>
        <span className="min-w-0 flex items-center gap-1.5"><span className="truncate">{name}</span><Dot who="b" /></span>
      </div>
      <div className="mt-2 flex flex-col gap-1.5">
        {duels.map(d => (
          <div key={d.key} className="grid grid-cols-[1fr_92px_1fr] items-center gap-x-1">
            {value(d, 'a')}
            <span className="text-[12px] leading-[1.3] text-muted text-center">{d.label}</span>
            {value(d, 'b')}
          </div>
        ))}
      </div>
    </section>
  )
}

function Together({ t, name }) {
  const Row = ({ label, rate, note, who }) => (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-[13px] text-dark">{label}{note && <span className="text-muted"> · {note}</span>}</p>
        <p className="shrink-0 text-[14px] font-semibold text-dark">{rate == null ? '–' : `${rate} %`}</p>
      </div>
      <div className="h-1.5 mt-1.5 rounded-full bg-soft overflow-hidden">
        <div className={`bar-fill h-full rounded-full ${who ? '' : 'bg-aurora'}`} style={{ width: `${rate ?? 0}%`, ...(who ? { background: COLOR[who] } : null) }} />
      </div>
    </div>
  )
  return (
    <section className={CARD}>
      <h2 className={H2}>Quand vous jouez ensemble</h2>
      {t.games === 0 ? (
        <p className="text-[13px] text-muted mt-2">Aucune partie classée jouée ensemble pour le moment.</p>
      ) : (
        <>
          <p className="text-[12px] text-muted mt-0.5">Pourcentage de victoires</p>
          <div className="flex flex-col gap-3 mt-3">
            <Row label="Ensemble" note={plural(t.games, 'partie')} rate={t.winRate} />
            <Row label="Toi sans l’autre" rate={t.aloneA} who="a" />
            <Row label={`${name} sans toi`} rate={t.aloneB} who="b" />
          </div>
          {t.best.a + t.best.b > 0 && (
            <p className="mt-4 pt-3 border-t border-line text-[13px] text-muted">
              Meilleur KDA des deux : <span className="font-semibold text-dark">toi {t.best.a} fois, {name} {t.best.b} fois</span>
            </p>
          )}
        </>
      )}
    </section>
  )
}

function Curves({ def, a, b, name }) {
  const [sel, setSel] = useState(null)
  const { pts, lo, hi } = useMemo(() => rankCurves(def, a, b), [def, a, b])
  if (pts.length < 2) return null
  const PAD = 3 // % de marge de chaque côté
  const x = (p) => PAD + p.x * (100 - 2 * PAD)
  const y = (v) => 100 - ((v - lo) / (hi - lo)) * 100
  const path = (who) => pts.filter(p => p.who === who).map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(2)},${y(p.v).toFixed(2)}`).join(' ')
  const apex = apexBase(def), span = def.divisions.length * 100
  const step = hi - lo > 500 ? span : 100
  const lines = []
  for (let v = Math.ceil(lo / step) * step; v < hi; v += step) if (v <= apex) lines.push(v)
  const lineName = (v) => {
    const t = def.tiers[Math.floor(v / span)]
    return t.apex ? t.label : `${t.label} ${def.divisions[(v % span) / 100]}`
  }
  const s = sel != null ? pts[sel] : null
  const tip = s && { pct: x(s), label: `${s.who === 'a' ? 'Toi' : name} · ${shortDate(s.game.played_at)}`, value: rankName(def, s.game) }
  // Un libellé par jour, réparti sur la largeur
  const days = pts.filter((p, i) => !i || shortDate(p.game.played_at) !== shortDate(pts[i - 1].game.played_at))
  return (
    <section className={CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={H2}>Vos rangs</h2>
        <Legend name={name} />
      </div>
      <TipRow tip={tip} hint="Touche un point pour le détail" className="mt-1 ml-[66px]" />
      <div className="relative h-[170px] ml-[66px]">
        {lines.map(v => (
          <div key={v} className="absolute left-0 right-0 border-t border-dashed border-line-strong/60" style={{ top: `${y(v)}%` }}>
            <span className="absolute -left-[66px] -top-[7px] text-[10px] leading-[14px] text-accent whitespace-nowrap">{lineName(v)}</span>
          </div>
        ))}
        <svg data-line viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
          {['b', 'a'].map(who => <path key={who} d={path(who)} fill="none" stroke={COLOR[who]} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {pts.map(p => (
          <span key={p.game.id} data-late className="absolute w-[7px] h-[7px] -ml-[3.5px] -mt-[3.5px] rounded-full pointer-events-none" style={{ left: `${x(p)}%`, top: `${y(p.v)}%`, background: COLOR[p.who] }} />
        ))}
        {s && <Marker pctX={x(s)} pctY={y(s.v)} />}
        <HitZones points={pts.map(p => ({ pct: x(p) }))} selected={sel} onSelect={setSel} label={i => `${pts[i].who === 'a' ? 'Toi' : name}, ${shortDate(pts[i].game.played_at)} : ${rankName(def, pts[i].game)}`} />
      </div>
      <AxisRow className="ml-[66px]" labels={labelIndices(days.length, 4).map(i => ({ pct: x(days[i]), text: shortDate(days[i].game.played_at) }))} />
    </section>
  )
}

function Agents({ def, a, b, name }) {
  if (!a.topPicks.length && !b.topPicks.length) return null
  const column = (who, label, picks) => (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-[12px] text-muted"><Dot who={who} /><span className="truncate">{label}</span></p>
      {picks.slice(0, 3).map(p => (
        <div key={p.name} className="mt-2.5">
          <p className="text-[14px] font-semibold text-dark truncate">{p.name}</p>
          <p className="text-[12px] text-muted">{plural(p.games, 'partie')} · {Math.round((p.wins / p.games) * 100)} %</p>
        </div>
      ))}
      {!picks.length && <p className="mt-2.5 text-[13px] text-muted">Pas encore de partie.</p>}
    </div>
  )
  return (
    <section className={CARD}>
      <h2 className={H2}>{def.pickLabel}s préférés</h2>
      <p className="text-[12px] text-muted mt-0.5">Parties jouées et victoires</p>
      <div className="grid grid-cols-2 gap-4 mt-3">
        {column('a', 'Toi', a.topPicks)}
        {column('b', name, b.topPicks)}
      </div>
    </section>
  )
}

function Maps({ maps, name }) {
  const [all, setAll] = useState(false)
  if (!maps.length) return null
  const bar = (who, label, rate, n) => (
    <div className="flex items-center gap-2 mt-1.5" aria-label={`${label} : ${n ? `${rate} % sur ${plural(n, 'partie')}` : 'aucune partie'}`}>
      <div className="flex-1 h-1.5 rounded-full bg-soft overflow-hidden">
        <div className="bar-fill h-full rounded-full" style={{ width: `${rate ?? 0}%`, background: COLOR[who] }} />
      </div>
      <span className="w-[92px] text-right text-[12px] text-muted whitespace-nowrap">{n ? <><span className="font-semibold text-dark">{rate} %</span> · {plural(n, 'partie')}</> : '–'}</span>
    </div>
  )
  return (
    <section className={CARD}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={H2}>Victoires par carte</h2>
        <Legend name={name} />
      </div>
      {(all ? maps : maps.slice(0, 5)).map(m => (
        <div key={m.key} className="mt-3">
          <p className="text-[14px] font-semibold text-dark">{m.name}</p>
          {bar('a', 'Toi', m.rateA, m.a)}
          {bar('b', name, m.rateB, m.b)}
        </div>
      ))}
      {maps.length > 5 && (
        <button onClick={() => setAll(v => !v)} className="mt-4 h-10 w-full rounded-full bg-soft border border-line text-[13px] font-semibold text-dark">{all ? 'Réduire' : `Voir tout (${maps.length})`}</button>
      )}
    </section>
  )
}

export default function RankedVersus({ def, a, b, name, sync }) {
  const c = useMemo(() => compareSides(def, a, b), [def, a, b])
  if (!a.list.length && !b.list.length) return (
    <>
      <Ranks def={def} a={a} b={b} name={name} gap={c.gap} sync={sync} />
      <EmptyState kicker="Comparer" title="Aucune partie" subtitle="La comparaison arrive avec vos premières parties." />
    </>
  )
  return (
    <div className="contents pc:grid pc:grid-cols-2 pc:gap-4 pc:items-start">
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
        <Ranks def={def} a={a} b={b} name={name} gap={c.gap} sync={sync} />
        <Duels duels={c.duels} score={c.score} name={name} a={a} b={b} maps={c.maps} />
        <Agents def={def} a={a} b={b} name={name} />
      </div>
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
        <Together t={c.together} name={name} />
        <Curves def={def} a={a} b={b} name={name} />
        <Maps maps={c.maps} name={name} />
      </div>
    </div>
  )
}
