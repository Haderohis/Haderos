import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EASE_OUT, reducedMotion } from '../lib/motion'
import { AGENTS, MAPS, lineupsFor } from '../lib/valorantLineups'
import { agentColor, agentImage, faceImage, mapImage } from '../lib/valorantVisuals'

// Choix de l'agent et de la carte des line-ups, tout en images (demande utilisateur 2026-12-28) : une scène
// (la carte en fond, l'agent devant), les visages des agents, puis les cartes. Pas de liste déroulante.

const NOMIN = { minWidth: 0, minHeight: 0 }
const RAIL = 'flex gap-2 overflow-x-auto -mx-4 px-4 py-1 pc:mx-0 pc:px-0 pc:py-0 pc:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
const count = (n) => (n ? `${n} vidéo${n > 1 ? 's' : ''}` : 'Aucune')

export default function LineupPicker({ agent, map, onChange }) {
  const end = useRef(null)
  const [past, setPast] = useState(false) // les images sont passées sous l'en-tête

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 200), { rootMargin: '-150px 0px 0px 0px' })
    io.observe(end.current)
    return () => io.disconnect()
  }, [])
  const backUp = () => end.current.closest('[data-animate-root]')?.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })

  return (
    <>
      {/* Rappel fixe du choix une fois les images passées (règle des sélecteurs fixes) ; ne prend pas de place */}
      <div className="sticky top-[88px] z-20 h-0 -mb-4 pc-full">
        <button onClick={backUp} tabIndex={past ? 0 : -1} aria-hidden={!past} style={NOMIN} aria-label={`${agent} sur ${map}, changer`}
          className={`absolute left-1/2 -translate-x-1/2 pc:left-0 pc:translate-x-0 h-12 pl-1.5 pr-4 rounded-full overflow-hidden border border-white/20 bg-black flex items-center gap-2 text-white transition-opacity duration-200 ${past ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
          <img src={mapImage(map)} alt="" className="absolute inset-0 w-full h-full object-cover opacity-45" />
          <img src={faceImage(agent)} alt="" className="relative w-9 h-9 rounded-full object-cover" style={{ background: agentColor(agent) }} />
          <span className="relative whitespace-nowrap text-[14px] font-semibold">{agent} · {map}</span>
          <svg className="relative" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
        </button>
      </div>

      <div className="pc-full flex flex-col gap-3 pc:-mt-4 pc:grid pc:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] pc:gap-5">
        <Stage agent={agent} map={map} />
        <div className="contents pc:flex pc:flex-col pc:justify-between pc:gap-4">
          <Rail label="Agent" value={agent} className="pc:grid pc:grid-cols-10">
            {AGENTS.map(a => (
              <button key={a} data-on={a === agent} aria-pressed={a === agent} aria-label={a} title={a} onClick={() => onChange({ agent: a })} style={NOMIN}
                className="group w-[60px] pc:w-auto shrink-0 flex flex-col items-center gap-1">
                <span className="w-full aspect-square rounded-[18px] overflow-hidden border-2 transition-[border-color,transform] duration-300 group-active:scale-95"
                  style={{ borderColor: a === agent ? agentColor(a) : 'transparent', background: `linear-gradient(160deg, ${agentColor(a)}${a === agent ? '' : '66'}, #14141a)` }}>
                  <img src={faceImage(a)} alt="" className={`w-full h-full object-cover transition-opacity ${a === agent ? '' : 'opacity-70 group-hover:opacity-100'}`} />
                </span>
                <span className={`max-w-full truncate text-[10px] font-semibold ${a === agent ? 'text-dark' : 'text-muted'}`}>{a}</span>
              </button>
            ))}
          </Rail>
          <Rail label="Carte" value={map} className="pc:grid pc:grid-cols-5">
            {MAPS.map(m => {
              const n = lineupsFor(agent, m).length
              return (
                <button key={m} data-on={m === map} aria-pressed={m === map} onClick={() => onChange({ map: m })} style={NOMIN}
                  className="group relative w-[124px] h-[76px] pc:w-auto shrink-0 rounded-[16px] overflow-hidden text-left bg-black active:scale-95 transition-transform">
                  <img src={mapImage(m)} alt="" className={`absolute inset-0 w-full h-full object-cover transition-[opacity,transform] duration-300 group-hover:scale-105 ${n ? '' : 'grayscale opacity-40'}`} />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <span className="absolute left-2.5 right-2 bottom-1.5 text-white">
                    <span className="block text-[13px] font-semibold leading-tight">{m}</span>
                    <span className="block text-[10px] text-white/75">{count(n)}</span>
                  </span>
                  <span className="absolute inset-0 rounded-[16px] border-2 transition-colors duration-300" style={{ borderColor: m === map ? agentColor(agent) : 'transparent' }} />
                </button>
              )
            })}
          </Rail>
        </div>
      </div>
      <span ref={end} aria-hidden="true" className="block h-px -my-2 pc-full" />
    </>
  )
}

// Rangée d'images qui défile ; l'image choisie est amenée au centre
function Rail({ label, value, className, children }) {
  const box = useRef(null)
  const first = useRef(true)
  useLayoutEffect(() => {
    const el = box.current, on = el.querySelector('[data-on="true"]')
    if (!on) return
    const left = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2
    el.scrollTo({ left, behavior: first.current || reducedMotion() ? 'auto' : 'smooth' })
    first.current = false
  }, [value])
  return <div ref={box} role="group" aria-label={label} className={`${RAIL} ${className}`}>{children}</div>
}

// La carte en fond, l'agent devant ; chacun entre à son tour quand il change
function Stage({ agent, map }) {
  const hero = useRef(null), back = useRef(null), names = useRef(null)
  const run = (ref, from) => { if (!reducedMotion()) ref.current?.animate?.([from, { opacity: 1, transform: 'none' }], { duration: 360, easing: EASE_OUT }) }
  useLayoutEffect(() => { run(hero, { opacity: 0, transform: 'translateX(36px)' }); run(names, { opacity: 0, transform: 'translateX(-16px)' }) }, [agent])
  useLayoutEffect(() => { run(back, { opacity: 0, transform: 'scale(1.06)' }) }, [map])
  const color = agentColor(agent)
  return (
    <div className="relative h-[196px] pc:h-full pc:min-h-[300px] rounded-[24px] overflow-hidden bg-black text-white">
      <img ref={back} src={mapImage(map)} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/35 to-transparent" />
      <div className="absolute inset-0 transition-colors duration-500" style={{ background: `radial-gradient(70% 100% at 78% 100%, ${color}99, transparent)` }} />
      <img ref={hero} src={agentImage(agent)} alt="" className="absolute right-0 top-3 h-[125%] w-[62%] object-contain object-[70%_top] pc:w-[78%] pc:object-cover pc:object-[50%_top] drop-shadow-[0_8px_24px_rgb(0_0_0/0.6)]" />
      <div ref={names} className="absolute left-5 bottom-4 pc:left-7 pc:bottom-6" aria-live="polite">
        <p className="text-[34px] pc:text-[48px] leading-none font-semibold tracking-tight">{agent}</p>
        <p className="mt-1.5 text-[14px] font-medium text-white/85">sur {map} · {count(lineupsFor(agent, map).length)}</p>
      </div>
    </div>
  )
}
