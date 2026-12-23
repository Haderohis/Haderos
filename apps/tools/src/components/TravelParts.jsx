import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomSheet from './BottomSheet'
import { TextField, DateField, FieldLabel } from './FormFields'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import { SharePicker } from '../pages/Timeline'
import { Img, storePhoto } from '../lib/photos'
import { STATUS, tripStatus, flag, countryName, searchCountries, fmtRange, daysBetween, splitDates } from '../lib/travel'
import { teinte } from '../lib/palette'

export const NOMIN = { minWidth: 0, minHeight: 0 }
export const CORAL = teinte('#FF5A5F')
export const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' }

export const displayName = (p) => p?.display_name || `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Utilisateur'
export const firstName = (p) => p?.first_name || p?.display_name || 'Quelqu’un'

export function isMissingTable(error) {
  if (!error) return false
  return error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? '')
}

// ─── Icônes ─────────────────────────────────────────────────────────────────

export function Icon({ name, size = 16 }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', ...STROKE }
  switch (name) {
    // avion vu de dessus (dessin Lucide « plane », licence ISC)
    case 'plane': case 'avion': return <svg {...p}><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" /></svg>
    case 'bed': case 'logement': return <svg {...p}><path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.8" /></svg>
    case 'activite': return <svg {...p}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
    case 'marche': return <svg {...p}><circle cx="13" cy="4.5" r="1.8" /><path d="M10 21l2-6-2.5-2.5L11 8l3 3 3 1M9.5 12.5L7 14M14 15l2 6" /></svg>
    case 'metro': return <svg {...p}><rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 11h14M9 21l1.5-4M15 21l-1.5-4" /><circle cx="9" cy="14" r=".6" /><circle cx="15" cy="14" r=".6" /></svg>
    case 'bus': return <svg {...p}><rect x="4" y="3" width="16" height="15" rx="3" /><path d="M4 11h16M7 18v2.5M17 18v2.5" /><circle cx="8" cy="14.5" r=".6" /><circle cx="16" cy="14.5" r=".6" /></svg>
    case 'voiture': case 'taxi': return <svg {...p}><path d="M5 16V12l2-5h10l2 5v4M3 16h18v3H3z" /><path d="M5 12h14" /><circle cx="7.5" cy="16" r="1" /><circle cx="16.5" cy="16" r="1" /></svg>
    case 'velo': return <svg {...p}><circle cx="6" cy="16" r="3.5" /><circle cx="18" cy="16" r="3.5" /><path d="M6 16l4-7h5l3 7M10 9l2 7h-6M14 6h2" /></svg>
    case 'train': return <svg {...p}><rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 10h14M8 21l2-4M16 21l-2-4M9 3v7M15 3v7" /></svg>
    case 'bateau': return <svg {...p}><path d="M3 17l2 3h14l2-3H3zM5 17l1-5h12l1 5M12 12V4l5 5h-5" /></svg>
    case 'ticket': return <svg {...p}><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2.5a2.5 2.5 0 0 0 0 5V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2.5a2.5 2.5 0 0 0 0-5z" /><path d="M14 5v14" strokeDasharray="2 2.5" /></svg>
    case 'file': return <svg {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
    case 'download': return <svg {...p} strokeWidth={2.4}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
    case 'route': return <svg {...p}><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 18H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5" /></svg>
    case 'photo': return <svg {...p}><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><path d="M3 15.5l5-4.5 4 3.5 3-2.5 6 5" /><circle cx="15.5" cy="9" r="1.5" /></svg>
    case 'people': return <svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" /><path d="M16 4.8a3.2 3.2 0 0 1 0 6.4M18.5 14.8c1.4.8 2.3 2.6 2.5 5.2" /></svg>
    case 'close': return <svg {...p} strokeWidth={2.4}><path d="M6 6l12 12M18 6L6 18" /></svg>
    case 'plus': return <svg {...p} strokeWidth={2.4}><path d="M12 5v14M5 12h14" /></svg>
    case 'back': return <svg {...p} strokeWidth={2.2}><path d="M15 18l-6-6 6-6" /></svg>
    case 'edit': return <svg {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
    case 'clock': return <svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
    case 'arrow': return <svg {...p} strokeWidth={2.2}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    case 'search': return <svg {...p} strokeWidth={2.2}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
    default: return null
  }
}

export function StatusChip({ trip }) {
  const st = STATUS[tripStatus(trip)]
  return (
    <span className="h-6 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 shrink-0"
      style={{ color: st.color, background: st.color + '1A', border: `1px solid ${st.color}55` }}>
      {tripStatus(trip) === 'current' && <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: st.color }} />}
      {st.label}
    </span>
  )
}

export function Flags({ codes, size = 16 }) {
  return <span className="tracking-[0.05em]" style={{ fontSize: size, lineHeight: 1 }}>{codes.map(flag).join(' ')}</span>
}

// Texte « dans 12 jours », « jour 3 / 8 », « il y a 2 mois »
export function tripWhen(t, today = toDateStr(new Date())) {
  const st = tripStatus(t, today)
  const len = daysBetween(t.start_date, t.end_date) + 1
  if (st === 'current') return `Jour ${daysBetween(t.start_date, today) + 1} / ${len}`
  if (st === 'future') {
    const n = daysBetween(today, t.start_date)
    return n === 1 ? 'Demain' : `Dans ${n} jours`
  }
  return `${len} jour${len > 1 ? 's' : ''}`
}

// ─── Carte d'un voyage (liste) ─────────────────────────────────────────────

export function TripCard({ t, mine, profiles, onOpen }) {
  const st = STATUS[tripStatus(t)]
  const others = mine ? (t.shared_with ?? []).map(id => profiles[id]).filter(Boolean) : [profiles[t.user_id]].filter(Boolean)
  return (
    <div className="relative">
      <span className="absolute -left-[15px] top-1/2 -mt-[4.5px] w-[9px] h-[9px] rounded-full border-2 border-base" style={{ background: st.color }} />
      <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface">
        {t.cover ? (
          <Img src={t.cover} alt="" className="absolute inset-y-0 right-0 w-[55%] h-full object-cover pointer-events-none"
            style={{ maskImage: 'linear-gradient(to left, rgba(0,0,0,.8), transparent)', WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,.8), transparent)' }} />
        ) : (
          <div className="voile absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(110% 120% at 100% 0%, ${st.color}24, transparent 55%)` }} />
        )}
        <button onClick={onOpen} style={NOMIN} className="relative w-full text-left p-4 pl-5 flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <StatusChip trip={t} />
            <span className="text-[12px] text-muted">{tripWhen(t)}</span>
          </div>
          <div>
            <p className="text-[19px] font-semibold tracking-tight text-dark leading-snug">{t.title}</p>
            <p className="text-[13px] text-muted mt-0.5">{fmtRange(t.start_date, t.end_date)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {t.countries.map(c => (
              <span key={c} className="h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5">
                <span className="text-[14px] leading-none">{flag(c)}</span>{countryName(c)}
              </span>
            ))}
            {others.length > 0 && (
              <span className="h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5">
                <span className="text-muted"><Icon name="people" size={13} /></span>{mine ? 'avec ' : 'par '}{others.map(firstName).join(', ')}
              </span>
            )}
          </div>
        </button>
      </div>
    </div>
  )
}

// ─── Choix des pays ─────────────────────────────────────────────────────────

export function CountryPicker({ value, onChange }) {
  const [q, setQ] = useState('')
  const results = searchCountries(q).filter(c => !value.includes(c.code))
  return (
    <div className="flex flex-col gap-2">
      <FieldLabel required>Pays</FieldLabel>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map(c => (
            <span key={c} className="h-8 pl-2.5 pr-1.5 rounded-full bg-soft border border-line text-[13px] font-medium text-dark flex items-center gap-1.5">
              <span className="text-[15px] leading-none">{flag(c)}</span>{countryName(c)}
              <button onClick={() => onChange(value.filter(x => x !== c))} style={NOMIN} aria-label={`Retirer ${countryName(c)}`}
                className="w-5 h-5 rounded-full bg-elevated flex items-center justify-center text-muted"><Icon name="close" size={10} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="bg-soft rounded-[12px] h-12 flex items-center gap-2 px-4">
        <span className="text-muted"><Icon name="search" size={16} /></span>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={value.length ? 'Ajouter un autre pays' : 'Japon, Italie…'}
          className="flex-1 min-w-0 bg-transparent text-[14px] text-dark outline-none placeholder:text-accent" />
      </div>
      {results.length > 0 && (
        <div className="rounded-[16px] border border-line overflow-hidden">
          {results.map(c => (
            <button key={c.code} onClick={() => { onChange([...value, c.code]); setQ('') }}
              className="w-full h-12 px-4 flex items-center gap-3 text-left border-b border-line last:border-0 bg-surface">
              <span className="text-[18px] leading-none">{flag(c.code)}</span>
              <span className="flex-1 text-[14px] text-dark">{c.name}</span>
              <span className="text-[12px] font-semibold text-accent">Ajouter</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Création / modification d'un voyage ──────────────────────────────────

export function SheetTitle({ title, subtitle, onClose }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[20px] font-semibold tracking-tight text-dark">{title}</p>
        {subtitle && <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>}
      </div>
      <button onClick={onClose} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted shrink-0" style={NOMIN} aria-label="Fermer">
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}

// onFiles(files) : fichiers d'origine, avant réduction (pour lire le lieu et la date dans leurs métadonnées)
export function PhotoInput({ label = 'Ajouter une photo', multiple = false, onAdd, onError, onFiles, compact = false }) {
  const [busy, setBusy] = useState(false)
  return (
    <label className={`${compact ? 'aspect-square' : 'h-[88px]'} rounded-[16px] border border-dashed border-line-strong bg-soft flex flex-col items-center justify-center gap-1.5 text-muted cursor-pointer`}>
      <Icon name={compact ? 'plus' : 'photo'} size={compact ? 18 : 22} />
      {!compact && <span className="text-[13px] font-medium">{busy ? 'Préparation…' : label}</span>}
      <input type="file" accept="image/*" multiple={multiple} className="hidden" onChange={async e => {
        const files = [...(e.target.files ?? [])]; e.target.value = ''
        if (!files.length) return
        setBusy(true)
        onFiles?.(files)
        const out = []
        for (const f of files) { try { out.push(await storePhoto(f)) } catch { onError?.('Impossible de lire une des images.') } }
        setBusy(false)
        if (out.length) onAdd(out)
      }} />
    </label>
  )
}

export function TripSheet({ user, me, trip, profiles = {}, onClose, onSaved, onDeleted }) {
  const navigate = useNavigate()
  const editing = !!trip?.id
  const today = toDateStr(new Date())
  const [title, setTitle] = useState(trip?.title ?? '')
  const [countries, setCountries] = useState(trip?.countries ?? [])
  const [start, setStart] = useState(trip?.start_date ?? today)
  const [end, setEnd] = useState(trip?.end_date ?? today)
  const [cover, setCover] = useState(trip?.cover ?? null)
  const [countryDates, setCountryDates] = useState(trip?.country_dates ?? {})
  const multi = countries.length > 1
  // Chaque pays a ses dates (proposées en répartissant le voyage, à ajuster)
  const dates = multi ? splitDates(countries, start, end, countryDates) : {}
  const setCountryDate = (c, key, v) => setCountryDates({ ...dates, [c]: { ...dates[c], [key]: v } })
  const [shared, setShared] = useState(() => (trip?.shared_with ?? []).map(id => profiles[id] ?? { id }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)

  const save = async () => {
    if (!countries.length) { setError('Choisis au moins un pays.'); return }
    if (end < start) { setError('La date de fin est avant la date de début.'); return }
    if (multi) {
      const bad = countries.find(c => !dates[c]?.start || !dates[c]?.end || dates[c].end < dates[c].start || dates[c].start < start || dates[c].end > end)
      if (bad) { setError(`Vérifie les dates de ${countryName(bad)} : elles doivent être dans celles du voyage.`); return }
    }
    setSaving(true)
    const row = {
      title: title.trim() || countries.map(countryName).join(' · '),
      countries, start_date: start, end_date: end, cover,
      shared_with: shared.map(p => p.id), updated_at: new Date().toISOString(),
    }
    // Colonne ajoutée par travel_flights.sql : envoyée seulement si utile
    if (multi || Object.keys(trip?.country_dates ?? {}).length) row.country_dates = multi ? dates : {}
    const res = editing
      ? await supabase.from('trips').update(row).eq('id', trip.id).select('id').single()
      : await supabase.from('trips').insert({ ...row, user_id: user.id }).select('id').single()
    if (res.error) {
      setSaving(false)
      setError(/country_dates/.test(res.error.message ?? '') ? 'Les dates par pays ne sont pas encore activées : lance supabase/travel_flights.sql dans Supabase.' : 'Enregistrement impossible : ' + res.error.message)
      return
    }
    const before = new Set(trip?.shared_with ?? [])
    const added = shared.filter(p => !before.has(p.id))
    if (added.length) {
      await supabase.from('notifications').insert(added.map(p => ({
        user_id: p.id, type: 'trip_shared', read: false,
        message: `${me ? displayName(me) : 'Quelqu’un'} a partagé un voyage avec toi : ${row.title}`,
      })))
    }
    onSaved?.()
    // Juste après la création : on commence par les vols
    if (!editing) navigate(`/travel/${res.data.id}?vols=1`)
  }

  const del = async () => {
    await supabase.from('trips').delete().eq('id', trip.id)
    onDeleted?.()
  }

  return (
    <BottomSheet onClose={onClose}>
      <SheetTitle title={editing ? 'Modifier le voyage' : 'Nouveau voyage'} onClose={onClose} />
      <CountryPicker value={countries} onChange={(v) => { setCountries(v); setError('') }} />
      <TextField label="Nom du voyage" value={title} onChange={e => setTitle(e.target.value)}
        placeholder={countries.length ? countries.map(countryName).join(' · ') : 'Road trip au Japon'} />
      <div className="grid grid-cols-2 gap-3">
        <DateField label="Début" value={start} onChange={e => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value) }} />
        <DateField label="Fin" value={end} onChange={e => setEnd(e.target.value)} />
      </div>
      {multi && (
        <div className="flex flex-col gap-2">
          <FieldLabel required>Dates dans chaque pays</FieldLabel>
          {countries.map(c => (
            <div key={c} className="rounded-[16px] bg-soft p-3 flex flex-col gap-2">
              <p className="text-[13px] font-semibold text-dark flex items-center gap-2"><span className="text-[16px] leading-none">{flag(c)}</span>{countryName(c)}</p>
              <div className="grid grid-cols-2 gap-2">
                {['start', 'end'].map(k => (
                  <label key={k} className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-[11px] text-muted">{k === 'start' ? 'Arrivée' : 'Départ'}</span>
                    <input type="date" value={dates[c]?.[k] ?? ''} min={start} max={end} onChange={e => { setCountryDate(c, k, e.target.value); setError('') }}
                      className="field-picker field-picker-sm bg-elevated border border-line rounded-[10px] h-10 px-3 text-[13px] text-dark outline-none w-full min-w-0" />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <FieldLabel>Photo de couverture</FieldLabel>
        {cover ? (
          <div className="relative">
            <Img src={cover} alt="" className="w-full max-h-[200px] object-cover rounded-[16px] border border-line" />
            <button onClick={() => setCover(null)} style={NOMIN} aria-label="Retirer la photo"
              className="absolute top-2 right-2 w-9 h-9 rounded-full bg-black/60 backdrop-blur text-white flex items-center justify-center"><Icon name="close" size={14} /></button>
          </div>
        ) : <PhotoInput onAdd={([p]) => setCover(p)} onError={setError} />}
      </div>
      <SharePicker user={user} shared={shared} onChange={setShared} />
      {error && <p className="text-[13px]" style={{ color: CORAL }}>{error}</p>}
      <button onClick={save} disabled={saving} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer le voyage'}
      </button>
      {editing && (confirmDel ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
          <button onClick={del} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer le voyage</button>
      ))}
    </BottomSheet>
  )
}
