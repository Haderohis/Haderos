import { useState, useEffect, useRef } from 'react'

// Minuteur de récupération GLOBAL : monté une fois dans App.jsx (hors des pages), il reste affiché
// quand on change d'onglet. L'heure de fin est dans localStorage (rest_timer_end), donc il survit aussi
// à un rechargement. Lancer : startRest() ; il se ferme tout seul à la fin ou avec « Passer ».
const DEFAULT_SECONDS = 90
const KEY = 'rest_timer_end'
const EVENT = 'rest-timer-change'

export function startRest(seconds = DEFAULT_SECONDS) {
  try { localStorage.setItem(KEY, String(Date.now() + seconds * 1000)) } catch { /* quota */ }
  window.dispatchEvent(new Event(EVENT))
}
function stopRest() {
  try { localStorage.removeItem(KEY) } catch { /* rien */ }
  window.dispatchEvent(new Event(EVENT))
}
const readEnd = () => { const v = Number(localStorage.getItem(KEY)); return v > Date.now() - 1500 ? v : null }

export default function RestTimerHost() {
  const [endAt, setEndAt] = useState(readEnd)
  useEffect(() => {
    const sync = () => setEndAt(readEnd())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  if (!endAt) return null
  return <RestTimer key={endAt} endAt={endAt} onClose={stopRest} />
}

function RestTimer({ endAt: end, onClose }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((end - Date.now()) / 1000)))
  const intervalRef = useRef(null)

  const playBeep = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      const beep = (freq, start, duration) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.frequency.value = freq
        osc.type = 'sine'
        gain.gain.setValueAtTime(0.3, ctx.currentTime + start)
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration)
        osc.start(ctx.currentTime + start)
        osc.stop(ctx.currentTime + start + duration)
      }
      beep(880, 0, 0.15)
      beep(880, 0.2, 0.15)
      beep(1100, 0.4, 0.3)
    } catch {}
  }

  // Basé sur l'heure de fin (et pas un décompte) : reste juste si le téléphone met l'app en pause
  const endAt = useRef(end)
  useEffect(() => {
    let done = false
    const tick = () => {
      const left = Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000))
      setRemaining(left)
      if (left === 0 && !done) {
        done = true
        clearInterval(intervalRef.current)
        playBeep()
        setTimeout(onClose, 1200)
      }
    }
    intervalRef.current = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(intervalRef.current); document.removeEventListener('visibilitychange', tick) }
  }, [])

  const mins = Math.floor(remaining / 60).toString().padStart(2, '0')
  const secs = (remaining % 60).toString().padStart(2, '0')

  const radius = 28
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference * (1 - remaining / DEFAULT_SECONDS)

  return (
    <div className="fixed top-[84px] left-4 right-4 z-[29] max-w-[560px] mx-auto">
      <div className="bg-[#0E0E10]/95 border border-[#1C1C1F] backdrop-blur-md rounded-[24px] px-5 py-4 flex items-center gap-4 shadow-xl">
        <div className="relative w-[68px] h-[68px] shrink-0">
          <svg width="68" height="68" viewBox="0 0 68 68">
            <defs>
              <linearGradient id="rest-aurora" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#7FD4F0" />
                <stop offset="50%" stopColor="#B7A9F7" />
                <stop offset="100%" stopColor="#FF8A4C" />
              </linearGradient>
            </defs>
            <circle cx="34" cy="34" r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
            <circle
              cx="34" cy="34" r={radius}
              fill="none"
              stroke="url(#rest-aurora)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 34 34)"
              style={{ transition: 'stroke-dashoffset 0.8s linear' }}
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-white text-[17px] font-semibold tracking-tight tabular-nums">{mins}:{secs}</span>
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-white text-[14px] font-semibold">Récupération</p>
          <p className="text-white/60 text-[12px]">Série validée ✓</p>
        </div>

        <button
          onClick={onClose}
          className="px-4 h-9 bg-white rounded-full text-black text-[13px] font-semibold shrink-0"
        >
          Passer
        </button>
      </div>
    </div>
  )
}
