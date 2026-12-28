import { useCallback, useMemo, useState } from 'react'
import BottomSheet from './BottomSheet'
import ContentSwap from './ContentSwap'
import EmptyState from './EmptyState'
import Pill from './Pill'
import { StatsScreen } from './ChallengeStats'
import { AGENTS, KINDS, MAPS, MID, SIDES, clipsUrl, clock, embedUrl, firstChoice, lineupsFor, mapsOf, watchUrl } from '../lib/valorantLineups'

// Line-ups Valorant selon l'agent et la carte (demande utilisateur 2026-12-28), ouvert depuis Challenge Valorant.
// Vidéos YouTube lues au bon moment dans le lecteur YouTube : data/valorantLineups.js.

const KEY = 'valorant_lineups'
const NOMIN = { minWidth: 0, minHeight: 0 }
const SITES = [['A', 'Site A'], ['B', 'Site B'], ['C', 'Site C'], [MID, 'Mid et autres']]
const readLast = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
const about = (l) => [l.from && `depuis ${l.from}`, KINDS[l.kind], SIDES[l.side]].filter(Boolean).join(' · ')

export default function ValorantLineups({ games, onClose }) {
  const [choice, setChoice] = useState(() => firstChoice(games, readLast()))
  const [site, setSite] = useState(null)
  const [side, setSide] = useState(null)
  const [open, setOpen] = useState(null) // rang de la line-up dans la liste affichée
  const { agent, map } = choice
  const close = useCallback(() => setOpen(null), [])

  const choose = (patch) => {
    const next = { ...choice, ...patch }
    setChoice(next); setSite(null); setSide(null)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* stockage refusé */ }
  }

  const all = useMemo(() => lineupsFor(agent, map), [agent, map])
  const available = useMemo(() => mapsOf(agent), [agent])
  const sites = SITES.filter(([id]) => all.some(l => l.site === id))
  const hasSides = all.some(l => l.side)
  // Rangée par site : même ordre à l'écran et avec « Suivante »
  const list = sites.flatMap(([id]) => all.filter(l => l.site === id && (!site || site === id) && (!side || !l.side || l.side === side)))

  return (
    <StatsScreen title="Line-ups" onClose={onClose} escape={false}>
      <div className="sticky top-[92px] z-20 pc-full flex gap-2 p-1.5 rounded-[20px] bg-elevated border border-line-strong shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)] pc:max-w-[560px]">
        <Choice label="Agent" value={agent} onChange={a => choose({ agent: a })} options={AGENTS.map(a => [a, a])} />
        <Choice label="Carte" value={map} onChange={m => choose({ map: m })} options={MAPS.map(m => [m, available.includes(m) ? m : `${m} (aucune)`])} />
      </div>

      {(sites.length > 1 || hasSides) && (
        <div className="pc-full flex flex-wrap gap-2">
          {sites.length > 1 && <Chips label="Site" value={site} onChange={setSite} options={[[null, 'Tout'], ...sites.map(([id]) => [id, id === MID ? 'Mid' : id])]} />}
          {hasSides && <Chips label="Côté" value={side} onChange={setSide} options={[[null, 'Tout'], ...Object.entries(SIDES)]} />}
        </div>
      )}

      <ContentSwap id={`${agent}|${map}|${site}|${side}`} className="pc-full flex flex-col gap-4 pc:grid pc:grid-cols-2 pc:items-start">
        {list.length === 0 ? (
          <EmptyState kicker={agent} title={all.length ? 'Rien avec ces filtres' : `Aucune line-up sur ${map}`} subtitle={all.length ? 'Change de site ou de côté.' : 'Choisis une autre carte, ou regarde les clips tracker.gg plus bas.'} />
        ) : sites.map(([id, title]) => {
          const rows = list.filter(l => l.site === id)
          return rows.length > 0 && (
            <section key={id} className={`rounded-[24px] bg-surface border border-line p-4 ${sites.length === 1 || site ? 'pc-full' : ''}`}>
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
          )
        })}
      </ContentSwap>

      <p className="px-1 text-[12px] text-muted text-center leading-snug">
        Vidéos YouTube de leurs auteurs. Une carte modifiée par Riot peut rendre une line-up fausse.{' '}
        <a href={clipsUrl(agent, map)} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">Plus de clips sur tracker.gg</a>
      </p>

      {open != null && list[open] && <Player list={list} index={open} onIndex={setOpen} onClose={close} />}
    </StatsScreen>
  )
}

function Choice({ label, value, onChange, options }) {
  return (
    <label className="relative flex-1 min-w-0">
      <span className="absolute left-3 top-1.5 text-[10px] font-medium text-muted pointer-events-none z-10">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}
        className="h-12 w-full rounded-[14px] bg-soft border border-line pl-3 pt-4 text-[15px] font-semibold text-dark outline-none field-picker field-picker-sm">
        {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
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
