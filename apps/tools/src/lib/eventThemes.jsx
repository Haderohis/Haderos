import { teinte } from './palette'

// Thèmes des activités (événements du calendrier et activités de la Timeline)

export const EVENT_COLORS = [
  { key: 'violet', label: 'Neutre', icon: 'neutral',  bar: 'rgba(108,99,255,0.82)',  card: 'rgba(108,99,255,0.10)',   barCC: 'rgba(180,90,70,0.92)',   cardCC: 'rgba(180,90,70,0.14)' },
  { key: 'rose', label: 'Couple', icon: 'couple',    bar: 'rgba(236,72,153,0.82)',   card: 'rgba(236,72,153,0.10)',   barCC: 'rgba(200,100,115,0.92)', cardCC: 'rgba(200,100,115,0.14)' },
  { key: 'red', label: 'Médical', icon: 'medical',     bar: 'rgba(239,68,68,0.82)',    card: 'rgba(239,68,68,0.10)',    barCC: 'rgba(175,65,50,0.92)',   cardCC: 'rgba(175,65,50,0.14)' },
  { key: 'orange', label: 'Concert / festival', icon: 'concert',  bar: 'rgba(249,115,22,0.82)',   card: 'rgba(249,115,22,0.10)',   barCC: 'rgba(200,140,55,0.92)', cardCC: 'rgba(200,140,55,0.14)' },
  { key: 'green', label: 'Autre', icon: 'legacy', legacy: true,   bar: 'rgba(34,197,94,0.82)',    card: 'rgba(34,197,94,0.10)',    barCC: 'rgba(90,135,70,0.92)',  cardCC: 'rgba(90,135,70,0.14)' },
  { key: 'teal', label: 'Voyage', icon: 'travel',    bar: 'rgba(20,184,166,0.82)',   card: 'rgba(20,184,166,0.10)',   barCC: 'rgba(65,125,105,0.92)', cardCC: 'rgba(65,125,105,0.14)' },
  { key: 'blue', label: 'Travail', icon: 'work',    bar: 'rgba(59,130,246,0.82)',   card: 'rgba(59,130,246,0.10)',   barCC: 'rgba(75,100,150,0.92)', cardCC: 'rgba(75,100,150,0.14)' },
].map(c => ({ ...c, bar: teinte(c.bar), card: teinte(c.card) }))
// Thèmes d'événement : la couleur découle du thème choisi (clé stockée dans calendar_events.color).
// 'green' = ancienne couleur sans thème, gardée pour les événements existants mais plus proposée.
export const THEME_ORDER = ['violet', 'blue', 'rose', 'orange', 'teal', 'red']
export const EVENT_THEMES = THEME_ORDER.map(k => EVENT_COLORS.find(c => c.key === k))

export function ThemeIcon({ icon, size = 20, color = '#fff', strokeWidth = 2.2 }) {
  const p = { fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...p}>
      {icon === 'work' && <><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M8.5 7V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V7M3 12.5h18" /></>}
      {icon === 'couple' && <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />}
      {icon === 'concert' && <><path d="M9 18V5.5l11-2V16" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>}
      {icon === 'travel' && <path d="M21.5 2.5L10.5 13.5M21.5 2.5l-7 19-4-8-8-4z" />}
      {icon === 'medical' && <path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z" />}
      {(!icon || icon === 'neutral' || icon === 'legacy') && <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>}
    </svg>
  )
}

// Sélecteur de thème (remplace l'ancienne bulle de couleur)
export function ThemePicker({ value, onChange, isCottagecore }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-medium text-muted">Thème</label>
      <div className="grid grid-cols-3 gap-2">
        {EVENT_THEMES.map(t => {
          const bg = isCottagecore ? t.barCC : t.bar
          const on = value === t.key
          return (
            <button key={t.key} type="button" onClick={() => onChange(t.key)} style={{ minWidth: 0, minHeight: 0, ...(on ? { borderColor: bg, background: bg.replace(/[\d.]+\)$/, '0.16)') } : {}) }}
              className={`h-[58px] rounded-[14px] border flex flex-col items-center justify-center gap-1 px-1 transition-colors ${on ? '' : 'bg-soft border-transparent'}`}>
              <span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: bg }}>
                <ThemeIcon icon={t.icon} size={13} strokeWidth={2.4} />
              </span>
              <span className={`text-[11px] font-semibold leading-tight text-center ${on ? 'text-dark' : 'text-muted'}`}>{t.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function getEventColor(colorKey, isMine, isCottagecore) {
  if (!isMine) return { bar: teinte('rgba(251,191,36,0.85)'), card: teinte('rgba(251,191,36,0.10)'), text: '#78350f' }
  const c = EVENT_COLORS.find(c => c.key === colorKey) ?? EVENT_COLORS[0]
  return {
    bar:  isCottagecore ? c.barCC  : c.bar,
    card: isCottagecore ? c.cardCC : c.card,
    text: 'white',
  }
}

// Clé de thème valide (sinon Neutre)
export const themeKey = (k) => (EVENT_COLORS.some(c => c.key === k) ? k : 'violet')
