import { useEffect, useMemo, useState } from 'react'
import RevealText from './RevealText'
import EmptyState from './EmptyState'
import { PlacementBadge } from './TftParts'
import { useBackClose } from '../hooks/useBackClose'
import { useDdragon } from '../lib/ddragon'
import { useChampions } from '../lib/tftChampions'
import { rankedDetails, tftDetails } from '../lib/challengeStats'

// « Plus de stats » des challenges TFT, LoL et Valorant (demande utilisateur 2026-12-23) :
// une carte sur l'écran du challenge, qui ouvre un écran plein. Calculs : lib/challengeStats.js.

const TOP = 5 // lignes visibles avant « Voir tout »
const NOMIN = { minWidth: 0, minHeight: 0 }
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`
const dec = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function MoreStatsButton({ text, onClick }) {
  return (
    <button onClick={onClick} className="w-full rounded-[24px] bg-surface border border-line p-4 flex items-center gap-3 text-left">
      <span className="w-11 h-11 rounded-full bg-soft flex items-center justify-center shrink-0 text-dark">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 20v-6M12 20V4M19 20v-9" /></svg>
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold tracking-tight text-dark">Plus de stats</span>
        <span className="block text-[12px] text-muted truncate">{text}</span>
      </span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
    </button>
  )
}

function StatsScreen({ subtitle, empty, loading, onClose, children }) {
  useBackClose(true, onClose)
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col" role="dialog" aria-modal="true" aria-label="Plus de stats">
      <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center px-4 glass-header">
        <button onClick={onClose} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark whitespace-nowrap overflow-hidden"><RevealText text="Plus de stats" /></h1>
      </header>
      <div className="flex-1 overflow-y-auto" data-animate-root>
        <div className="max-w-xl mx-auto px-4 pt-[92px] pb-10 flex flex-col gap-4">
          {empty ? (
            <EmptyState kicker="Stats" title="Aucune partie" subtitle="Tes stats apparaîtront après ta première partie." />
          ) : loading ? (
            <div className="h-[200px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : (
            <>
              <p className="px-1 text-[12px] text-muted">{subtitle}</p>
              {children}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function StatIcon({ url, name }) {
  const [broken, setBroken] = useState(false)
  return (
    <span className="w-10 h-10 shrink-0 rounded-[10px] overflow-hidden bg-soft border border-line flex items-center justify-center">
      {url && !broken
        ? <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} className="w-full h-full object-cover" />
        : <span className="text-[11px] font-semibold text-muted">{name.slice(0, 2)}</span>}
    </span>
  )
}

// Classement : du plus joué au moins joué. unit = mot après le nombre ; detail(ligne) = texte sous le nom
function Ranking({ title, note, rows, unit, detail, icons = false, none }) {
  const [all, setAll] = useState(false)
  const max = rows[0]?.count ?? 1
  return (
    <section className="rounded-[24px] bg-surface border border-line p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-dark">{title}</h2>
        {note && rows.length > 0 && <p className="text-[11px] text-muted shrink-0">{note}</p>}
      </div>
      {rows.length === 0 ? (
        <p className="text-[13px] text-muted mt-2">{none}</p>
      ) : (
        <ol className="flex flex-col mt-2">
          {(all ? rows : rows.slice(0, TOP)).map(r => (
            <li key={r.key} className="flex items-center gap-3 py-2">
              {icons && <StatIcon url={r.url} name={r.name} />}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <p className="flex-1 min-w-0 truncate text-[14px] font-semibold text-dark">{r.name}</p>
                  <p className="shrink-0 text-[14px] font-semibold text-dark">{r.count} <span className="text-[11px] font-medium text-muted">{unit}{r.count > 1 && unit !== 'fois' ? 's' : ''}</span></p>
                </div>
                <p className="text-[12px] text-muted truncate">{detail(r)}</p>
                <div className="h-1 mt-1.5 rounded-full bg-soft overflow-hidden">
                  <div className="bar-fill h-full rounded-full bg-aurora" style={{ width: `${(r.count / max) * 100}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {rows.length > TOP && (
        <button onClick={() => setAll(a => !a)} className="mt-2 h-10 w-full rounded-full bg-soft border border-line text-[13px] font-semibold text-dark" style={NOMIN}>
          {all ? 'Réduire' : `Voir tout (${rows.length})`}
        </button>
      )}
    </section>
  )
}

function Places({ places }) {
  const max = Math.max(...places, 1)
  const total = places.reduce((a, b) => a + b, 0)
  return (
    <section className="rounded-[24px] bg-surface border border-line p-4">
      <h2 className="text-[15px] font-semibold tracking-tight text-dark">Places</h2>
      <div className="grid grid-cols-8 gap-2 mt-3">
        {places.map((n, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5" role="img" aria-label={`${i + 1}${i ? 'e' : 're'} place : ${n} fois, ${Math.round((n / total) * 100)} %`}>
            <div className="w-full h-[120px] flex flex-col justify-end items-center gap-1">
              <span data-late className="text-[13px] font-semibold text-dark">{n}</span>
              <div data-vbar className={`w-full max-w-[24px] rounded-t-[4px] ${i === 0 ? 'bg-aurora' : i < 4 ? 'bg-primary' : 'bg-line-strong'}`} style={{ height: n ? `${Math.max(3, (n / max) * 96)}px` : '1px' }} />
            </div>
            <PlacementBadge placement={i + 1} size={26} />
            <span className="text-[10px] text-muted">{Math.round((n / total) * 100)} %</span>
          </div>
        ))}
      </div>
    </section>
  )
}

const coverage = (n, total) => (n < total ? `${n} parties sur ${total}` : null)

export function TftStats({ list, setNumber, onClose }) {
  const dd = useDdragon(['tft-item', 'tft-trait'])
  const champions = useChampions()
  const d = useMemo(() => tftDetails(list, { items: dd?.['tft-item'], traits: dd?.['tft-trait'], champions }), [list, dd, champions])
  const detail = (r) => `Place moy. ${dec(r.avg)} · top 4 ${r.top4Rate} %`
  const note = coverage(d.imported, list.length)
  const none = 'Disponible pour les parties importées de Riot.'
  return (
    <StatsScreen empty={!list.length} loading={!dd} onClose={onClose} subtitle={`${setNumber ? `Set ${setNumber} · ` : ''}${plural(list.length, 'partie')}`}>
      <Places places={d.places} />
      <Ranking title="Compos les plus jouées" rows={d.comps} unit="partie" icons detail={detail} none="Aucune compo enregistrée pour le moment." />
      <Ranking title="Champions les plus joués" note={note} rows={d.champs} unit="partie" icons detail={detail} none={none} />
      <Ranking title="Objets les plus joués" note={note} rows={d.items} unit="fois" icons detail={r => `Sur ${plural(r.games, 'partie')} · ${detail(r).toLowerCase()}`} none={none} />
    </StatsScreen>
  )
}

export function RankedDetailStats({ def, list, onClose }) {
  const lol = def.game === 'lol'
  const dd = useDdragon(lol ? ['item', 'champion'] : [])
  const d = useMemo(() => rankedDetails(def, list, { items: dd?.item, champions: dd?.champion }), [def, list, dd])
  const detail = (r) => `${r.winRate} % de victoires`
  const onGames = (r) => `Sur ${plural(r.games, 'partie')} · ${detail(r)}`
  return (
    <StatsScreen empty={!list.length} loading={!dd} onClose={onClose} subtitle={plural(list.length, 'partie')}>
      <Ranking title={lol ? 'Champions les plus joués' : 'Agents les plus joués'} rows={d.picks} unit="partie" icons={lol} detail={detail} none="Aucun choix enregistré pour le moment." />
      {lol ? (
        <>
          <Ranking title="Positions" rows={d.roles} unit="partie" detail={detail} none="Aucune position enregistrée pour le moment." />
          <Ranking title="Objets les plus joués" note={coverage(d.withItems, list.length)} rows={d.items} unit="fois" icons detail={onGames} none="Les objets seront lus à la prochaine synchro Riot." />
        </>
      ) : (
        <>
          <Ranking title="Cartes" rows={d.maps} unit="partie" detail={detail} none="Aucune carte enregistrée pour le moment." />
          <Ranking title="Kills par arme" note={coverage(d.withWeapons, list.length)} rows={d.weapons} unit="kill" detail={onGames} none="Les armes seront lues à la prochaine synchro." />
        </>
      )}
    </StatsScreen>
  )
}
