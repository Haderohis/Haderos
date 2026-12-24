import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { askPushPermission, ensurePushSubscription } from '../lib/push'
import { AURORE } from '../lib/palette'

// Minuteur de récupération GLOBAL : monté une fois dans App.jsx (hors des pages), il reste affiché
// quand on change d'onglet. L'heure de fin est dans localStorage (rest_timer_end), donc il survit aussi
// à un rechargement. Lancer : startRest() ; il se ferme tout seul à la fin ou avec « Passer ».
const DEFAULT_SECONDS = 90
const KEY = 'rest_timer_end'
const EVENT = 'rest-timer-change'

// ── Fin de repos quand l'app est en arrière-plan ──────────────────────────────
// Les minuteurs JS sont gelés hors de l'app : on programme une notification push côté serveur
// (fonction Supabase rest-alarm + table rest_alarms). Son et vibration = ceux des notifications du
// téléphone, et la musique n'est pas coupée. « Passer » supprime l'alarme, donc pas de notification.
// App à l'écran : c'est le bip ci-dessous qui sonne (le service worker n'affiche alors rien).
const ALARM_KEY = 'rest_alarm_id'

async function scheduleRemote(seconds) {
  try {
    if (!(await ensurePushSubscription())) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    await cancelRemote()
    const { data, error } = await supabase.from('rest_alarms')
      .insert({ user_id: user.id, fire_at: new Date(Date.now() + seconds * 1000).toISOString() }).select('id').single()
    if (error || !data) return
    localStorage.setItem(ALARM_KEY, data.id)
    await supabase.functions.invoke('rest-alarm', { body: { alarm_id: data.id } })
  } catch { /* pas de push : le bip in-app reste */ }
}
async function cancelRemote() {
  const id = localStorage.getItem(ALARM_KEY)
  if (!id) return
  localStorage.removeItem(ALARM_KEY)
  try { await supabase.from('rest_alarms').delete().eq('id', id) } catch { /* rien */ }
}

// Débloque le son (et demande l'autorisation de notifier) pendant le toucher, avant tout await
let audioCtx = null
export function primeRestAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    if (audioCtx.state === 'suspended') audioCtx.resume()
  } catch { /* pas d'audio */ }
  askPushPermission()
}

export function startRest(seconds = DEFAULT_SECONDS) {
  try { localStorage.setItem(KEY, String(Date.now() + seconds * 1000)) } catch { /* quota */ }
  scheduleRemote(seconds)
  window.dispatchEvent(new Event(EVENT))
}
function stopRest() {
  cancelRemote()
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

  // Bip plus fort : signal carré + compresseur, 3 salves
  const playBeep = () => {
    try {
      const ctx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
      audioCtx = ctx
      if (ctx.state === 'suspended') ctx.resume()
      const comp = ctx.createDynamicsCompressor()
      comp.connect(ctx.destination)
      const beep = (freq, start, duration) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.connect(gain)
        gain.connect(comp)
        osc.frequency.value = freq
        osc.type = 'square'
        const t = ctx.currentTime + start
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(0.9, t + 0.01)
        gain.gain.setValueAtTime(0.9, t + duration * 0.7)
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration)
        osc.start(t)
        osc.stop(t + duration + 0.02)
      }
      for (let r = 0; r < 3; r++) {
        beep(880, r * 0.9, 0.18)
        beep(880, r * 0.9 + 0.24, 0.18)
        beep(1320, r * 0.9 + 0.48, 0.3)
      }
      navigator.vibrate?.([300, 120, 300])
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
        // Bip seulement si on est dans l'app pile à la fin (sinon la notification a déjà prévenu)
        if (document.visibilityState === 'visible' && Date.now() - endAt.current < 2500) playBeep()
        setTimeout(onClose, 2800)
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
    <div className="fixed top-[84px] left-4 right-4 z-[29] max-w-[560px] mx-auto pc-bottom">
      <div className="rest-carte border backdrop-blur-md rounded-[24px] px-5 py-4 flex items-center gap-4 shadow-xl">
        <div className="relative w-[68px] h-[68px] shrink-0">
          <svg width="68" height="68" viewBox="0 0 68 68">
            <defs>
              <linearGradient id="rest-aurora" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={AURORE[0]} />
                <stop offset="50%" stopColor={AURORE[1]} />
                <stop offset="100%" stopColor={AURORE[3]} />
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
