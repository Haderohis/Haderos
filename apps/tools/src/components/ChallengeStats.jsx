import { useCallback, useEffect, useMemo, useState } from 'react'
import RevealText from './RevealText'
import EmptyState from './EmptyState'
import { PlacementBadge } from './TftParts'
import { useBackClose } from '../hooks/useBackClose'
import { useDdragon } from '../lib/ddragon'
import { useChampions } from '../lib/tftChampions'
import { rankedDetails, tftDetails } from '../lib/challengeStats'

// « Plus de stats » des challenges TFT, LoL et Valorant (demande utilisateur 2026-12-23) :
// un bouton dans l'encart « Statistiques » du challenge ouvre un écran plein. Calculs : lib/challengeStats.js.

const TOP = 5 // lignes visibles avant « Voir tout »
const NOMIN = { minWidth: 0, minHeight: 0 }
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`
const dec = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Bilan de l'écran du challenge : titre, bouton « Plus de stats » à droite, puis une brique par chiffre (demande utilisateur)
export function StatsCard({ onMore, children }) {
  return (
    <section className="rounded-[24px] bg-surface border border-line p-3">
      <div className="flex items-center justify-between gap-3 min-h-[36px] pl-1">
        <h2 className="text-[15px] font-semibold tracking-tight text-dark">Statistiques</h2>
        {onMore && (
          <button onClick={onMore} className="h-9 pl-3.5 pr-2.5 shrink-0 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark flex items-center gap-1" style={NOMIN}>
            Plus de stats
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 mt-3">{children}</div>
    </section>
  )
}

// escape = false : l'écran ouvre des fenêtres par-dessus ; useBackClose ferme alors seulement celle du dessus avec Échap
export function StatsScreen({ title = 'Plus de stats', subtitle, empty, loading, onClose, escape = true, children }) {
  useBackClose(true, onClose)
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (escape && e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose, escape])
  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col pc:left-side" role="dialog" aria-modal="true" aria-label={title}>
      <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center px-4 glass-header pc:px-gut">
        <button onClick={onClose} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark pc:static pc:translate-x-0 pc:ml-4 pc:text-[24px] whitespace-nowrap overflow-hidden"><RevealText text={title} /></h1>
      </header>
      <div className="flex-1 overflow-y-auto" data-animate-root>
        <div className="max-w-xl mx-auto px-4 pt-[92px] pb-10 flex flex-col gap-4 pc-wide pc-board">
          {empty ? (
            <EmptyState kicker="Stats" title="Aucune partie" subtitle="Tes stats apparaîtront après ta première partie." />
          ) : loading ? (
            <div className="h-[200px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : (
            <>
              {subtitle && <p className="px-1 text-[12px] text-muted">{subtitle}</p>}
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

// Places 1 à 8 ; toucher une place montre les compos qui y ont fini (demande utilisateur 2026-12-23)
function Places({ places, compsAt }) {
  const [sel, setSel] = useState(null)
  const max = Math.max(...places, 1)
  const total = places.reduce((a, b) => a + b, 0)
  const nth = (p) => `${p}${p === 1 ? 're' : 'e'} place`
  const comps = useMemo(() => (sel ? compsAt(sel) : []), [sel, compsAt])
  const games = sel ? places[sel - 1] : 0
  const unknown = games - comps.reduce((n, c) => n + c.count, 0)
  return (
    <section className="rounded-[24px] bg-surface border border-line p-4">
      <h2 className="text-[15px] font-semibold tracking-tight text-dark">Places</h2>
      <p className="text-[12px] text-muted mt-0.5">Touche une place pour voir tes compos.</p>
      <div className="grid grid-cols-8 gap-1 mt-3">
        {places.map((n, i) => {
          const p = i + 1
          return (
            <button key={p} type="button" disabled={!n} aria-pressed={sel === p} onClick={() => setSel(sel === p ? null : p)} style={NOMIN}
              className={`flex flex-col items-center gap-1.5 py-1.5 rounded-[14px] ${sel === p ? 'bg-soft' : ''}`}
              aria-label={`${nth(p)} : ${n} fois, ${Math.round((n / total) * 100)} %`}>
              <span className={`w-full h-[120px] flex flex-col justify-end items-center gap-1 transition-opacity ${sel && sel !== p ? 'opacity-40' : ''}`}>
                <span data-late className="text-[13px] font-semibold text-dark">{n}</span>
                <span data-vbar className={`block w-6 rounded-t-[4px] ${i === 0 ? 'bg-aurora' : i < 4 ? 'bg-primary' : 'bg-line-strong'}`} style={{ height: n ? `${Math.max(3, (n / max) * 96)}px` : '1px' }} />
              </span>
              <PlacementBadge placement={p} size={26} />
              <span className="text-[10px] text-muted">{Math.round((n / total) * 100)} %</span>
            </button>
          )
        })}
      </div>
      {sel && (
        <div key={sel} className="mt-3 pt-3 border-t border-line" aria-live="polite">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-dark">Compos en {nth(sel)}</h3>
            <p className="text-[12px] text-muted shrink-0">{plural(games, 'partie')}</p>
          </div>
          <ul className="flex flex-col mt-1">
            {comps.map(c => (
              <li key={c.key} className="flex items-center gap-3 py-1.5">
                <StatIcon url={c.url} name={c.name} />
                <span className="flex-1 min-w-0 truncate text-[14px] font-semibold text-dark">{c.name}</span>
                <span className="shrink-0 text-[14px] font-semibold text-dark">{c.count} <span className="text-[11px] font-medium text-muted">fois</span></span>
              </li>
            ))}
          </ul>
          {unknown > 0 && <p className="text-[12px] text-muted mt-1">{plural(unknown, 'partie')} sans compo enregistrée.</p>}
        </div>
      )}
    </section>
  )
}

const coverage = (n, total) => (n < total ? `${n} parties sur ${total}` : null)

export function TftStats({ list, setNumber, onClose }) {
  const dd = useDdragon(['tft-item', 'tft-trait'])
  const champions = useChampions()
  const names = useMemo(() => ({ items: dd?.['tft-item'], traits: dd?.['tft-trait'], champions }), [dd, champions])
  const d = useMemo(() => tftDetails(list, names), [list, names])
  const compsAt = useCallback((place) => tftDetails(list.filter(g => g.placement === place), names).comps, [list, names])
  const detail = (r) => `Place moy. ${dec(r.avg)} · top 4 ${r.top4Rate} %`
  const note = coverage(d.imported, list.length)
  const none = 'Disponible pour les parties importées de Riot.'
  return (
    <StatsScreen empty={!list.length} loading={!dd} onClose={onClose} subtitle={`${setNumber ? `Set ${setNumber} · ` : ''}${plural(list.length, 'partie')}`}>
      <Places places={d.places} compsAt={compsAt} />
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
