import { useLayoutEffect, useRef } from 'react'
import { EASE_OUT, reducedMotion } from '../lib/motion'
import { agentColor, onAgentColor, topImage } from '../lib/valorantVisuals'

// La carte vue de dessus avec un point par lieu visé (demande utilisateur 2026-12-28, à la place du choix de site).
// Toucher un point = ses line-ups ; les traits partent des endroits d'où on les lance.

const NOMIN = { minWidth: 0, minHeight: 0 }
const isSite = (id) => /^[ABC] Site$/.test(id)

export default function LineupMap({ agent, map, points, value, onChange }) {
  const box = useRef(null)
  const color = agentColor(agent), ink = onAgentColor(agent)
  const chosen = points.find(p => p.place.id === value)

  useLayoutEffect(() => {
    if (reducedMotion()) return
    box.current.querySelectorAll('[data-point]').forEach((el, i) => el.animate?.(
      [{ opacity: 0, transform: 'translate(-50%, -50%) scale(0.4)' }, { opacity: 1, transform: 'translate(-50%, -50%)' }],
      { duration: 360, delay: Math.min(i * 20, 240), easing: EASE_OUT, fill: 'backwards' }))
  }, [agent, map])

  return (
    <div ref={box} role="group" aria-label={`Lieux de ${map}`} className="relative w-full aspect-square rounded-[24px] overflow-hidden bg-[#14141a]">
      <img key={map} src={topImage(map)} alt="" className="absolute inset-0 w-full h-full" />
      {chosen && (
        <svg key={value} viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          {chosen.origins.map(o => (
            <g key={o.id}>
              <line x1={o.x} y1={o.y} x2={chosen.place.x} y2={chosen.place.y} stroke={color} strokeWidth="0.7" strokeDasharray="1.8 1.4" strokeLinecap="round" />
              <circle cx={o.x} cy={o.y} r="1.5" fill="#fff" stroke={color} strokeWidth="0.7" />
            </g>
          ))}
        </svg>
      )}
      {points.map(({ place, count }) => {
        const on = place.id === value
        return (
          <button key={place.id} data-point aria-pressed={on} aria-label={`${place.id}, ${count} vidéo${count > 1 ? 's' : ''}`} title={place.id}
            onClick={() => onChange(on ? null : place.id)}
            className={`absolute flex items-center justify-center gap-1 rounded-full text-[11px] font-bold tabular-nums transition-[box-shadow,filter] duration-200 after:absolute after:-inset-1.5 after:rounded-full after:content-[''] ${isSite(place.id) ? 'h-7 px-2.5 z-[1]' : 'h-6 px-1.5'} ${on ? 'z-[2]' : value ? 'brightness-[0.55]' : ''}`}
            style={{ ...NOMIN, ...(isSite(place.id) ? null : { minWidth: 24 }), left: `${place.x}%`, top: `${place.y}%`, transform: 'translate(-50%, -50%)', background: color, color: ink, boxShadow: on ? '0 0 0 3px #fff' : '0 0 0 2px #14141a' }}>
            {isSite(place.id) && <span>{place.id[0]}</span>}
            <span className={isSite(place.id) ? 'font-semibold opacity-80' : ''}>{count}</span>
          </button>
        )
      })}
    </div>
  )
}
