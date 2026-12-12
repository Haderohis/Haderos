import { Link } from 'react-router-dom'

// ---------- Icônes (traits, 24×24) ----------
const paths = {
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  back: <path d="M19 12H5M12 19l-7-7 7-7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" /></>,
  sparkle: <><path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z" /><path d="M19 17v4M17 19h4" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  pin: <><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></>,
  check: <path d="M20 6L9 17l-5-5" />,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  chevron: <path d="M9 18l6-6-6-6" />,
  users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  dice: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1" fill="currentColor" /></>,
  bed: <><path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20" /><path d="M6 8v9" /></>,
  bag: <><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><path d="M3 6h18M16 10a4 4 0 0 1-8 0" /></>,
  music: <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>,
  moon: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />,
  flame: <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" />,
  trash: <><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></>,
  x: <path d="M18 6L6 18M6 6l12 12" />,
}

export function Icon({ name, size = 22, className = '' }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      {paths[name]}
    </svg>
  )
}

// ---------- Avatars ----------
const avatarColors = ['#6c63ff', '#8b5cf6', '#0891b2', '#d97706', '#db2777', '#059669', '#7c3aed', '#0369a1', '#be123c']

export function initials(name = '?') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function colorFor(id = '') {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return avatarColors[h % avatarColors.length]
}

export function Avatar({ name, id, size = 34, ring = true }) {
  return (
    <span
      className={`rounded-full text-white font-bold flex items-center justify-center shrink-0 ${ring ? 'border-2 border-white' : ''}`}
      style={{ width: size, height: size, background: colorFor(id || name), fontSize: Math.round(size * 0.35) }}
    >
      {initials(name)}
    </span>
  )
}

export function AvatarStack({ members, max = 4, size = 26 }) {
  return (
    <div className="flex">
      {members.slice(0, max).map((m, i) => (
        <span key={m.user_id} style={{ marginLeft: i === 0 ? 0 : -8 }} className="flex">
          <Avatar name={m.display_name} id={m.user_id} size={size} />
        </span>
      ))}
    </div>
  )
}

// ---------- Thèmes ----------
export const THEMES = ['Sans thème', 'Années 80', 'Pyjama', 'Casino', 'Tropical', 'Déguisé']

const gradients = {
  'Années 80': 'linear-gradient(135deg, #6c63ff 0%, #a49ffe 60%, #a5f3fc 100%)',
  Pyjama: 'linear-gradient(135deg, #f97316 0%, #fbbf24 100%)',
  Casino: 'linear-gradient(135deg, #be123c 0%, #f59e0b 100%)',
  Tropical: 'linear-gradient(135deg, #059669 0%, #a5f3fc 100%)',
  Déguisé: 'linear-gradient(135deg, #db2777 0%, #a49ffe 100%)',
  'Sans thème': 'linear-gradient(135deg, #0891b2 0%, #a5f3fc 100%)',
}
export function themeGradient(theme) {
  return gradients[theme] ?? gradients['Années 80']
}

// ---------- Dates ----------
export function formatShort(iso) {
  if (!iso) return 'Date à définir'
  const d = new Date(iso)
  const day = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
  return `${day.charAt(0).toUpperCase() + day.slice(1)} · ${time}`
}
export function formatLong(iso) {
  if (!iso) return 'Date à définir'
  const d = new Date(iso)
  const day = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
  return `${day.charAt(0).toUpperCase() + day.slice(1)} · ${time}`
}

// ---------- Mise en page ----------
export function Header({ title, left, right }) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between px-2 pt-3 pb-1 bg-white/55 backdrop-blur-md">
      <div className="w-11 h-11 flex items-center justify-center">{left}</div>
      <div className="text-[17px] font-semibold truncate px-2">{title}</div>
      <div className="w-11 h-11 flex items-center justify-center">{right}</div>
    </header>
  )
}

export function BackLink({ to }) {
  return (
    <Link to={to} aria-label="Retour" className="w-11 h-11 flex items-center justify-center text-dark rounded-xl">
      <Icon name="back" />
    </Link>
  )
}

export function Page({ children, className = '' }) {
  return <div className={`min-h-[100dvh] bg-[#f6f4f9] text-dark flex flex-col max-w-lg mx-auto ${className}`}>{children}</div>
}

export function Segmented({ items, value, onChange }) {
  return (
    <div role="tablist" className="flex gap-1 p-1 bg-soft rounded-xl">
      {items.map(([id, label]) => (
        <button key={id} role="tab" aria-selected={value === id} onClick={() => onChange(id)}
          className={`flex-1 h-9 rounded-[9px] text-[13px] font-semibold ${value === id ? 'bg-white shadow-sm text-primary' : 'text-muted'}`}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function Badge({ children, tone = 'soft' }) {
  const tones = {
    soft: 'bg-soft text-primary',
    blue: 'bg-sky-100 text-sky-800',
    amber: 'bg-amber-100 text-amber-800',
    green: 'bg-green-100 text-green-800',
    gray: 'bg-gray-100 text-gray-600',
    dark: 'bg-dark/70 text-white',
    primary: 'bg-primary text-white',
  }
  return <span className={`px-2 py-[3px] rounded-md text-[11px] font-semibold whitespace-nowrap ${tones[tone]}`}>{children}</span>
}

export function Spinner() {
  return (
    <div className="flex-1 flex items-center justify-center py-16">
      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

export function ErrorBox({ children }) {
  if (!children) return null
  return <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{children}</p>
}

export const inputCls = 'w-full h-12 px-4 rounded-xl bg-soft text-dark placeholder:text-accent outline-none focus:ring-2 focus:ring-primary/40'
export const labelCls = 'text-[13px] font-semibold text-muted'
export const primaryBtn = 'flex items-center justify-center gap-2 h-[52px] rounded-[14px] bg-primary text-white text-[14px] font-semibold shadow-[0_8px_20px_rgba(108,99,255,0.35)] disabled:opacity-60'
