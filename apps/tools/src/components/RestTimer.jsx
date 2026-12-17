import { useState, useEffect, useRef } from 'react'

// Minuteur de récupération GLOBAL : monté une fois dans App.jsx (hors des pages), il reste affiché
// quand on change d'onglet. L'heure de fin est dans localStorage (rest_timer_end), donc il survit aussi
// à un rechargement. Lancer : startRest() ; il se ferme tout seul à la fin ou avec « Passer ».
const DEFAULT_SECONDS = 90
const KEY = 'rest_timer_end'
const EVENT = 'rest-timer-change'

// ── Alarme qui sonne même app en arrière-plan / écran verrouillé ──────────────
// Les minuteurs JS sont gelés quand on quitte l'app : on lance donc tout de suite un fichier audio
// « silence pendant N secondes puis bip » dans un <audio>. La lecture média continue en arrière-plan
// (Android et iPhone), et le bip arrive pile à la fin du repos.
// Le navigateur exige un geste de l'utilisateur pour jouer du son : primeRestAudio() doit être appelé
// directement dans le gestionnaire du toucher (avant tout await), startRest() peut venir après.
let alarm = null // HTMLAudioElement réutilisé (débloqué par le premier toucher)
let alarmUrl = null
let alarmArmed = false
let alarmDone = false // le bip de l'alarme a été joué jusqu'au bout

function makeAlarmWav(seconds, withBeep = true) {
  const rate = 8000
  const beeps = [[880, 0, 0.15], [880, 0.2, 0.15], [1100, 0.4, 0.3]]
  const total = Math.ceil((seconds + 1) * rate)
  const start = Math.floor(seconds * rate)
  const data = new Uint8Array(total).fill(128) // 8 bits non signé : 128 = silence
  for (const [f, t0, d] of withBeep ? beeps : []) {
    const a = start + Math.floor(t0 * rate), n = Math.floor(d * rate)
    for (let i = 0; i < n && a + i < total; i++) {
      const env = Math.exp(-4 * i / n)
      data[a + i] = 128 + Math.round(90 * env * Math.sin(2 * Math.PI * f * i / rate))
    }
  }
  const buf = new ArrayBuffer(44 + total)
  const v = new DataView(buf)
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)) }
  w(0, 'RIFF'); v.setUint32(4, 36 + total, true); w(8, 'WAVE'); w(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true)
  w(36, 'data'); v.setUint32(40, total, true)
  new Uint8Array(buf, 44).set(data)
  return new Blob([buf], { type: 'audio/wav' })
}

export function primeRestAudio() {
  try {
    if (!alarm) { alarm = new Audio(); alarm.preload = 'auto' }
    if (alarmArmed) return
    // Lecture d'un court silence pendant le geste : débloque l'élément pour plus tard
    if (alarmUrl) URL.revokeObjectURL(alarmUrl)
    alarmUrl = URL.createObjectURL(makeAlarmWav(0.05, false))
    alarm.src = alarmUrl
    alarm.play().catch(() => {})
  } catch { /* pas d'audio */ }
}

function armAlarm(seconds) {
  try {
    if (!alarm) alarm = new Audio()
    if (alarmUrl) URL.revokeObjectURL(alarmUrl)
    alarmUrl = URL.createObjectURL(makeAlarmWav(seconds))
    alarm.src = alarmUrl
    alarm.currentTime = 0
    alarmArmed = true
    alarmDone = false
    alarm.onended = () => { alarmArmed = false; alarmDone = true }
    alarm.play().catch(() => { alarmArmed = false })
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new window.MediaMetadata({ title: 'Récupération', artist: 'Tools · Sport' })
    }
  } catch { alarmArmed = false }
}

function disarmAlarm() {
  try { if (alarm) { alarm.pause(); alarm.onended = null } } catch { /* rien */ }
  alarmArmed = false
}

export function startRest(seconds = DEFAULT_SECONDS) {
  try { localStorage.setItem(KEY, String(Date.now() + seconds * 1000)) } catch { /* quota */ }
  armAlarm(seconds)
  window.dispatchEvent(new Event(EVENT))
}
function stopRest() {
  disarmAlarm()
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
        // L'alarme audio sonne déjà d'elle-même ; bip de secours seulement si elle n'a pas pu démarrer
        if (!alarmDone && (!alarmArmed || alarm?.paused)) playBeep()
        setTimeout(() => { alarmArmed = false; onClose() }, 1500)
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
