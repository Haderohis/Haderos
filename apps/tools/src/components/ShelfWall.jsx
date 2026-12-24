import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import BottomSheet from './BottomSheet'
import EmptyState from './EmptyState'
import RevealText from './RevealText'
import { useBackClose } from '../hooks/useBackClose'
import { reducedMotion } from '../lib/motion'
import { AURORE } from '../lib/palette'
import { CELL, CELLS, PLANKS, POSTS, VIEW, WALL, cellName, project, rect } from '../lib/shelves'

const NONE = []
const Failed = () => <p role="alert" className="text-[13px] text-danger">Emplacement non enregistré. Réessaie dans un instant.</p>
const Shape = ({ a, b, y0, y1, ...props }) => rect(a, b, y0, y1).map((points, i) => <polygon key={i} points={points} {...props} />)
const volumes = (item) => new Set([...(item.myOwned ?? []), ...(item.theirOwned ?? [])]).size
const width = (id) => CELL[id].b - CELL[id].a

// Tomes de chaque case : ceux d'une série sont répartis selon la largeur de ses cases
function booksOf(items) {
  const out = []
  for (const c of CELLS) {
    const here = items.filter(m => m.places?.includes(c.id)).map(m => ({
      m, n: Math.max(1, Math.round(volumes(m) * width(c.id) / m.places.reduce((s, id) => s + width(id), 0))),
    }))
    const total = here.reduce((s, h) => s + h.n, 0)
    const step = Math.min(1.8, (c.b - c.a - 5) / Math.max(total, 1))
    let x = c.a + 2.5
    here.forEach(({ m, n }, s) => {
      for (let i = 0; i < n; i++, x += step) out.push({ cell: c.id, m, x, w: step * 0.84, h: 16.5 + (m.title.length % 4) * 0.8, tone: (s + m.title.length + (i % 5 === 0)) % 3 })
    })
  }
  return out
}

/** Dessin du mur. `lit` : cases éclairées. `only` : n'éclairer que les tomes de cette série. `mini` : plan sans tomes. */
function Wall({ items = NONE, lit = NONE, only, pick, mini, onCell, className }) {
  const uid = useId().replace(/:/g, '')
  const books = useMemo(() => (mini ? NONE : booksOf(items)), [items, mini])
  const t = mini ? 3.4 : 2.4
  const fill = (id) => `url(#${uid}${id})`
  return (
    <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} className={className} aria-hidden={onCell ? undefined : true}>
      <defs>
        {lit.map(id => (
          <linearGradient key={id} id={uid + id} gradientUnits="userSpaceOnUse" x1={project(CELL[id].a, 0)[0]} x2={project(CELL[id].b, 0)[0]} y1="0" y2="0">
            {AURORE.map((c, i) => <stop key={i} offset={[0, 0.38, 0.68, 1][i]} stopColor={c} />)}
          </linearGradient>
        ))}
      </defs>
      {!mini && <><Shape a={-90} b={0} y0={-60} y1={140} className="shelf-side" /><Shape a={WALL} b={530} y0={-60} y1={140} className="shelf-side" /></>}
      {lit.map(id => {
        const c = CELL[id]
        return <Shape key={id} a={c.a} b={c.b} y0={c.y} y1={c.y + 23} fill={fill(id)} opacity={mini ? 1 : 0.22} />
      })}
      {books.map((b, i) => {
        const on = lit.includes(b.cell) && (!only || b.m.mal_id === only)
        const y = CELL[b.cell].y + 1.2
        return <Shape key={i} a={b.x} b={b.x + b.w} y0={y} y1={y + b.h} {...(on ? { fill: fill(b.cell) } : { className: `shelf-book-${b.tone}`, opacity: lit.length && !pick ? 0.55 : 1 })} />
      })}
      {PLANKS.map((p, i) => <Shape key={i} a={p.a} b={p.b} y0={p.y - t / 2} y1={p.y + t / 2} className="shelf-plank" />)}
      {POSTS.map((p, i) => <Shape key={i} a={p.x - t / 2} b={p.x + t / 2} y0={p.y0} y1={p.y1} className="shelf-post" />)}
      {!mini && CELLS.map(c => {
        const on = lit.includes(c.id)
        const box = { a: c.a + 2, b: c.b - 2, y0: c.y + 2, y1: c.y + 22.5, fill: 'none' }
        if (on) return <Shape key={c.id} {...box} stroke={fill(c.id)} strokeWidth="1" />
        return pick && <Shape key={c.id} {...box} className="shelf-free" strokeWidth=".7" strokeDasharray="2.5 2" />
      })}
      {onCell && CELLS.map(c => (
        <g key={c.id} role="button" tabIndex={0} aria-pressed={lit.includes(c.id)} aria-label={cellName(c.id)} className="cursor-pointer shelf-hit"
          onClick={() => onCell(c.id)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCell(c.id) } }}>
          <Shape a={c.a} b={c.b} y0={c.y - 3} y1={c.y + 23} fill="transparent" />
        </g>
      ))}
    </svg>
  )
}

/** Mur qui défile + plan d'ensemble. À l'ouverture, il glisse jusqu'aux cases `focus`. */
function WallView({ focus = NONE, lit = NONE, ...wall }) {
  const box = useRef(null), map = useRef(null), win = useRef(null), raf = useRef(0)
  const stop = () => cancelAnimationFrame(raf.current)

  const sync = useCallback(() => {
    const el = box.current
    if (!el?.scrollWidth) return
    const part = Math.min(1, el.clientWidth / el.scrollWidth)
    win.current.style.width = `${part * 100}%`
    win.current.style.transform = `translateX(${el.scrollLeft / el.clientWidth * 100}%)`
  }, [])

  const target = focus.join()
  useEffect(() => {
    const el = box.current
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    const go = () => {
      const ids = target ? target.split(',') : []
      if (!ids.length) return
      const k = el.scrollWidth / VIEW.w
      let a = Math.min(...ids.map(id => CELL[id].a)), b = Math.max(...ids.map(id => CELL[id].b))
      if ((b - a) * k > el.clientWidth) ({ a, b } = CELL[ids[0]])
      const mid = ((project(a, 0)[0] + project(b, 0)[0]) / 2 - VIEW.x) * k
      const from = el.scrollLeft
      const to = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, mid - el.clientWidth / 2))
      if (reducedMotion()) { el.scrollLeft = to; return }
      let t0
      const step = (t) => {
        t0 ??= t
        const p = Math.min(1, (t - t0) / 700)
        el.scrollLeft = from + (to - from) * (1 - (1 - p) ** 4)
        if (p < 1) raf.current = requestAnimationFrame(step)
      }
      raf.current = requestAnimationFrame(step)
    }
    // Le mur est sous les tomes : il ne glisse que lorsqu'on descend jusqu'à lui
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); go() } }, { threshold: 0.4 })
    io.observe(el)
    return () => { ro.disconnect(); io.disconnect(); stop() }
  }, [target, sync])

  const drag = (e) => {
    stop()
    const r = map.current.getBoundingClientRect(), el = box.current
    el.scrollLeft = (e.clientX - r.left) / r.width * el.scrollWidth - el.clientWidth / 2
  }

  return (
    <div>
      <div ref={box} onScroll={sync} onPointerDown={stop} onWheel={stop} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Wall {...wall} lit={lit} className="block h-[290px] w-auto max-w-none" />
      </div>
      <div ref={map} aria-hidden="true" className="relative mx-4 mt-2 mb-4 touch-none cursor-grab"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag(e) }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e) }}>
        <Wall mini lit={lit} className="block w-full h-auto" />
        <span ref={win} className="absolute inset-y-0 left-0 rounded-[8px] border-2 border-primary pointer-events-none" />
      </div>
    </div>
  )
}

const BTN = 'w-full h-12 rounded-full font-semibold text-[14px] disabled:opacity-40'

function FullScreen({ title, onClose, footer, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col pc:left-side" role="dialog" aria-modal="true" aria-label={title}>
      <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center gap-3 px-4 glass-header pc:px-gut">
        <button onClick={onClose} aria-label="Retour" className="w-11 h-11 shrink-0 rounded-full bg-surface border border-line flex items-center justify-center text-dark">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="flex-1 min-w-0 text-[18px] pc:text-[24px] font-semibold tracking-tight text-dark truncate"><RevealText text={title} /></h1>
      </header>
      <div className="flex-1 overflow-y-auto" data-animate-root>
        <div className="max-w-xl mx-auto px-4 pt-[92px] pb-10 flex flex-col gap-4 pc:max-w-4xl">{children}</div>
      </div>
      {footer && <div className="px-4 pt-3 pb-4 border-t border-line"><div className="max-w-xl mx-auto">{footer}</div></div>}
    </div>
  )
}

// Choix des cases d'une série
function PlacePicker({ item, items, onSave, onClose }) {
  const [sel, setSel] = useState(item.places ?? NONE)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const start = useRef(item.places?.length ? item.places : ['b2']).current
  const had = !!item.places?.length
  const others = useMemo(() => items.filter(m => m.mal_id !== item.mal_id), [items, item.mal_id])
  const save = async () => {
    setBusy(true)
    const ok = await onSave(item, sel)
    setBusy(false)
    setFailed(!ok)
    if (ok) onClose()
  }
  return (
    <FullScreen title={item.title} onClose={onClose} footer={<>
      {failed && <div className="pb-3 text-center"><Failed /></div>}
      <button onClick={save} disabled={busy || (!sel.length && !had)} className={`${BTN} bg-primary text-on-primary`}>
        {sel.length ? `Ranger ici (${sel.length} case${sel.length > 1 ? 's' : ''})` : had ? 'Retirer des étagères' : 'Choisis une case'}
      </button>
    </>}>
      <section className="rounded-[24px] bg-surface border border-line overflow-hidden">
        <p className="px-5 pt-5 pb-2 text-[13px] text-muted">Touche une ou plusieurs cases</p>
        <WallView items={others} lit={sel} focus={start} pick onCell={id => setSel(s => (s.includes(id) ? s.filter(i => i !== id) : [...s, id]))} />
      </section>
      <p className="px-1 text-[14px] text-dark">{sel.length ? sel.map(id => <span key={id} className="block">{cellName(id)}</span>) : <span className="text-muted">Aucune case choisie</span>}</p>
    </FullScreen>
  )
}

// Tout le mur : toucher une case montre ce qu'elle contient
function WallBrowser({ items, start, onSave, onClose }) {
  const [cell, setCell] = useState(null)
  const [adding, setAdding] = useState(false)
  const [failed, setFailed] = useState(false)
  const add = async (m) => { setAdding(false); setFailed(!(await onSave(m, [...(m.places ?? []), cell]))) }
  const here = cell ? items.filter(m => m.places?.includes(cell)) : NONE
  const lit = useMemo(() => (cell ? [cell] : NONE), [cell])
  return (
    <FullScreen title="Mes étagères" onClose={onClose}>
      <section className="rounded-[24px] bg-surface border border-line overflow-hidden">
        <p className="px-5 pt-5 pb-2 text-[15px] font-semibold tracking-tight text-dark">{cell ? cellName(cell) : <span className="font-normal text-[13px] text-muted">Touche une case pour voir ce qu’elle contient</span>}</p>
        <WallView items={items} lit={lit} focus={start} onCell={id => setCell(c => (c === id ? null : id))} />
      </section>
      {cell && (here.length === 0
        ? <EmptyState size="sm" title="Rien ici" />
        : <ul className="rounded-[24px] bg-surface border border-line px-5 py-2">
            {here.map(m => (
              <li key={m.mal_id} className="py-3 flex items-center justify-between gap-3 border-b border-line last:border-0">
                <span className="text-[15px] font-semibold tracking-tight text-dark truncate">{m.title}</span>
                <span className="text-[12px] text-muted whitespace-nowrap">{volumes(m)} tome{volumes(m) > 1 ? 's' : ''}</span>
              </li>
            ))}
          </ul>)}
      {cell && <button onClick={() => setAdding(true)} className={`${BTN} bg-soft text-dark`}>Ranger une série ici</button>}
      {failed && <Failed />}
      {adding && (
        <BottomSheet onClose={() => setAdding(false)}>
          <h2 className="text-[17px] tracking-tight font-semibold text-dark">Ranger une série ici</h2>
          <div className="flex flex-col">
            {items.filter(m => !m.places?.includes(cell)).map(m => (
              <button key={m.mal_id} onClick={() => add(m)} className="py-3 text-left border-b border-line last:border-0">
                <span className="block text-[15px] font-semibold tracking-tight text-dark">{m.title}</span>
                <span className="block text-[12px] text-muted">{m.places?.length ? `Déjà : ${m.places.map(cellName).join(' ; ')}` : 'Pas encore rangée'}</span>
              </button>
            ))}
          </div>
        </BottomSheet>
      )}
    </FullScreen>
  )
}

/** Encart « Emplacement » de la fiche d'une série (sous les tomes). `reveal` : la fiche descend jusqu'à lui à l'ouverture. */
export default function ShelfPlace({ item, items, onSave, reveal = false }) {
  const box = useRef(null)
  useEffect(() => {
    if (!reveal) return
    const t = setTimeout(() => box.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }), 450)
    return () => clearTimeout(t)
  }, [reveal])
  const [screen, setScreen] = useState(null) // 'pick' | 'wall'
  const close = () => setScreen(null)
  useBackClose(!!screen, close)
  const places = item.places ?? NONE
  return (
    <>
      <section ref={box} className="scroll-mt-[92px] rounded-[24px] bg-surface border border-line overflow-hidden">
        <div className="px-5 pt-5 pb-2">
          <h2 className="text-[12px] text-muted">Emplacement</h2>
          <p className="text-[15px] font-semibold tracking-tight text-dark mt-1">
            {places.length ? places.map(id => <span key={id} className="block">{cellName(id)}</span>) : 'Pas encore rangée'}
          </p>
        </div>
        <WallView items={items} lit={places} only={item.mal_id} focus={places} />
        <div className="px-5 pb-5 grid grid-cols-2 gap-2">
          <button onClick={() => setScreen('pick')} className="h-11 rounded-full bg-primary text-on-primary text-[13px] font-semibold">{places.length ? 'Changer de place' : 'Choisir sa place'}</button>
          <button onClick={() => setScreen('wall')} className="h-11 rounded-full bg-soft text-dark text-[13px] font-medium">Voir tout le mur</button>
        </div>
      </section>
      {screen === 'pick' && <PlacePicker item={item} items={items} onSave={onSave} onClose={close} />}
      {screen === 'wall' && <WallBrowser items={items} start={places} onSave={onSave} onClose={close} />}
    </>
  )
}
