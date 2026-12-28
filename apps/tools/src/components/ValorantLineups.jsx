import { useCallback, useMemo, useRef, useState } from 'react'
import BottomSheet from './BottomSheet'
import ContentSwap from './ContentSwap'
import EmptyState from './EmptyState'
import LineupMap from './LineupMap'
import LineupPicker from './LineupPicker'
import Pill from './Pill'
import { StatsScreen } from './ChallengeStats'
import { reducedMotion } from '../lib/motion'
import { placesOf } from '../lib/valorantPlaces'
import { KINDS, SIDES, clipsUrl, clock, embedUrl, firstChoice, lineupsFor, watchUrl } from '../lib/valorantLineups'

// Line-ups Valorant selon l'agent et la carte (demande utilisateur 2026-12-28), ouvert depuis Challenge Valorant.
// Vidéos YouTube lues au bon moment dans le lecteur YouTube : data/valorantLineups.js.

const KEY = 'valorant_lineups'
const NOMIN = { minWidth: 0, minHeight: 0 }
const ALL = 'tout'
const readLast = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
const about = (l) => [l.from && `depuis ${l.from}`, KINDS[l.kind], SIDES[l.side], l.old && 'filmée avant la refonte de la carte'].filter(Boolean).join(' · ')

export default function ValorantLineups({ games, onClose }) {
  const [choice, setChoice] = useState(() => firstChoice(games, readLast()))
  const [spot, setSpot] = useState(null) // lieu touché sur la carte, ou ALL
  const board = useRef(null)
  const [side, setSide] = useState(null)
  const [open, setOpen] = useState(null) // rang de la line-up dans la liste affichée
  const { agent, map } = choice
  const close = useCallback(() => setOpen(null), [])

  const choose = (patch) => {
    const next = { ...choice, ...patch }
    setChoice(next); setSpot(null); setSide(null)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* stockage refusé */ }
  }

  const all = useMemo(() => lineupsFor(agent, map), [agent, map])
  const hasSides = all.some(l => l.side)
  const sided = useMemo(() => all.filter(l => !side || !l.side || l.side === side), [all, side])
  const points = useMemo(() => {
    const byPlace = new Map()
    for (const l of sided) {
      if (!l.spot) continue
      const p = byPlace.get(l.spot) ?? { place: l.spot, count: 0, origins: new Set() }
      p.count++
      if (l.origin && l.origin !== l.spot) p.origins.add(l.origin)
      byPlace.set(l.spot, p)
    }
    return placesOf(map).filter(p => byPlace.has(p)).map(p => ({ ...byPlace.get(p), origins: [...byPlace.get(p).origins] }))
  }, [sided, map])
  const chosen = points.find(p => p.place.id === spot)
  const whole = { title: 'Toute la carte', rows: sided.filter(l => !l.spot) }
  const at = (p) => ({ title: p.place.id, rows: sided.filter(l => l.spot === p.place) })
  const sections = (chosen ? [at(chosen)] : spot === ALL ? [...points.map(at), whole] : [whole]).filter(s => s.rows.length)
  const list = sections.flatMap(s => s.rows) // même ordre à l'écran et avec « Suivante »

  const pick = (id) => {
    setSpot(id)
    // Sur téléphone, la carte remonte pour laisser voir la liste en dessous
    if (id && !window.matchMedia('(min-width: 1024px)').matches) board.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  return (
    <StatsScreen title="Line-ups" onClose={onClose} escape={false}>
      <LineupPicker agent={agent} map={map} onChange={choose} />

      {all.length === 0 ? (
        <div className="pc-full"><EmptyState kicker={agent} title={`Aucune line-up sur ${map}`} subtitle="Choisis une autre carte, ou regarde les clips tracker.gg plus bas." /></div>
      ) : (
        <div className="pc-full flex flex-col gap-4 pc:grid pc:grid-cols-2 pc:gap-5 pc:items-start">
          <div ref={board} className="flex flex-col gap-3 scroll-mt-[144px] pc:sticky pc:top-[148px] pc:w-full pc:max-w-[calc(100vh-230px)] pc:min-w-[420px] pc:justify-self-center">
            <div className="flex items-center justify-between gap-3">
              {hasSides ? <Chips label="Côté" value={side} onChange={setSide} options={[[null, 'Tout'], ...Object.entries(SIDES)]} /> : <span />}
              <button aria-pressed={spot === ALL} onClick={() => setSpot(spot === ALL ? null : ALL)} style={NOMIN}
                className={`h-10 px-4 rounded-full border text-[12px] font-semibold ${spot === ALL ? 'bg-primary border-primary text-on-primary' : 'bg-surface border-line text-dark'}`}>Tout voir</button>
            </div>
            <LineupMap agent={agent} map={map} points={points} value={chosen ? spot : null} onChange={pick} />
          </div>

          <ContentSwap id={`${agent}|${map}|${chosen || spot === ALL ? spot : null}|${side}`} className="flex flex-col gap-4 min-w-0">
            {!chosen && spot !== ALL && points.length > 0 && (
              <div className="rounded-[24px] bg-surface border border-line p-4">
                <p className="text-[15px] font-semibold tracking-tight text-dark">Touche un point de la carte</p>
                <p className="mt-0.5 text-[13px] text-muted leading-snug">Le chiffre dit combien de vidéos visent ce lieu. Les traits montrent ensuite d’où les lancer.</p>
              </div>
            )}
            {sections.map(({ title, rows }) => (
              <section key={title} className="rounded-[24px] bg-surface border border-line p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[15px] font-semibold tracking-tight text-dark">{title}</h2>
                  <p className="text-[11px] text-muted">{rows.length}</p>
                </div>
                <ul className="flex flex-col mt-1">
                  {rows.map(l => (
                    <li key={l.key}>
                      <button onClick={() => setOpen(list.indexOf(l))} className="w-full py-2 flex items-center gap-3 text-left">
                        <span className="w-9 h-9 shrink-0 rounded-full bg-soft border border-line flex items-center justify-center text-dark">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[14px] font-semibold text-dark leading-snug">{l.zone}</span>
                          {about(l) && <span className="block text-[12px] text-muted">{about(l)}</span>}
                        </span>
                        {l.end && <span className="shrink-0 text-[12px] text-muted tabular-nums">{clock(l.end - l.start)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </ContentSwap>
        </div>
      )}

      <p className="px-1 text-[12px] text-muted text-center leading-snug">
        Vidéos YouTube de leurs auteurs, visuels © Riot Games. Une carte modifiée par Riot peut rendre une line-up fausse.{' '}
        <a href={clipsUrl(agent, map)} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">Plus de clips sur tracker.gg</a>
      </p>

      {open != null && list[open] && <Player list={list} index={open} onIndex={setOpen} onClose={close} />}
    </StatsScreen>
  )
}

function Chips({ label, value, onChange, options }) {
  return (
    <div className="relative flex p-1 rounded-full bg-surface border border-line" role="group" aria-label={label}>
      <Pill className="inset-y-1 rounded-full bg-primary" />
      {options.map(([id, text]) => (
        <button key={text} data-on={value === id} aria-pressed={value === id} onClick={() => onChange(id)} style={NOMIN}
          className={`relative h-8 px-3 rounded-full text-[12px] font-semibold transition-colors ${value === id ? 'text-on-primary' : 'text-muted'}`}>{text}</button>
      ))}
    </div>
  )
}

function Player({ list, index, onIndex, onClose }) {
  const [replay, setReplay] = useState(0)
  const l = list[index]
  const step = 'h-11 px-4 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark disabled:opacity-40'
  return (
    <BottomSheet onClose={onClose} innerClassName="overflow-y-auto pc:!max-w-[860px]">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[12px] text-muted">{l.agent} · {l.map}</p>
          <p className="text-[20px] font-semibold tracking-tight text-dark leading-tight">{l.zone}</p>
          {about(l) && <p className="text-[13px] text-muted mt-0.5">{about(l)}</p>}
        </div>
        <button onClick={onClose} className="w-9 h-9 shrink-0 rounded-full bg-soft flex items-center justify-center text-muted" style={NOMIN} aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {/* YouTube refuse la lecture intégrée sans l'adresse du site qui l'affiche : referrerPolicy obligatoire */}
      <iframe key={`${l.key}-${replay}`} src={embedUrl(l)} title={`${l.zone}, ${l.agent} sur ${l.map}`} referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen className="w-full aspect-video rounded-[16px] bg-black border-0" />
      <div className="grid grid-cols-3 gap-2">
        <button disabled={index === 0} onClick={() => onIndex(index - 1)} className={step}>Précédente</button>
        <button onClick={() => setReplay(n => n + 1)} className="h-11 px-4 rounded-full bg-primary text-on-primary text-[13px] font-semibold">Revoir</button>
        <button disabled={index === list.length - 1} onClick={() => onIndex(index + 1)} className={step}>Suivante</button>
      </div>
      <p className="text-[12px] text-muted text-center">
        Vidéo de {l.by}{l.year ? `, ${l.year}` : ''} · <a href={watchUrl(l)} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">Ouvrir sur YouTube</a>
      </p>
    </BottomSheet>
  )
}
