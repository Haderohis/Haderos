import { useEffect, useMemo, useState } from 'react'
import Pill from './Pill'
import BottomSheet from './BottomSheet'
import { BODY_PARTS, LEVELS, SEXES, generateSession, loadSportProfile, saveSportProfile } from '../lib/strengthStandards'

// Générateur de séance (Sport) : partie(s) du corps + poids de corps → exercices, séries × reps
// et charge conseillée (charge moyenne pour ce poids et ce niveau). « Lancer » copie la séance
// dans le jour comme une séance type (les séries s'ouvrent avec la charge proposée).
const fmt = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

export default function SessionGenerator({ bodyWeight, exclude = [], applying, onApply, onClose, renderIcon }) {
  const [profile, setProfile] = useState(loadSportProfile)
  const [parts, setParts] = useState(() => profile.parts?.length ? profile.parts : ['pectoraux'])
  const [count, setCount] = useState(profile.count ?? 5)
  const [weight, setWeight] = useState(bodyWeight ? String(bodyWeight) : '')
  const [seed, setSeed] = useState(0)

  useEffect(() => { if (bodyWeight && !weight) setWeight(String(bodyWeight)) }, [bodyWeight])
  useEffect(() => { saveSportProfile({ ...profile, parts, count }) }, [profile, parts, count])

  const kg = parseFloat(String(weight).replace(',', '.')) || null
  const session = useMemo(
    () => generateSession({ parts, count, bodyWeight: kg, sex: profile.sex, level: profile.level, exclude }),
    // seed = « Autre proposition »
    [parts.join(), count, kg, profile.sex, profile.level, seed] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const togglePart = (id) => setParts(prev => prev.includes(id) ? (prev.length > 1 ? prev.filter(p => p !== id) : prev) : [...prev, id])
  const title = BODY_PARTS.filter(p => parts.includes(p.id)).map(p => p.label).join(' · ')

  return (
    <BottomSheet onClose={onClose}>
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-dark">Générer une séance</h2>
        <p className="text-[12px] text-muted mt-0.5">Exercices et charges moyennes selon ton poids</p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Partie du corps</p>
        <div className="flex flex-wrap gap-2">
          {BODY_PARTS.map(p => {
            const on = parts.includes(p.id)
            return (
              <button key={p.id} onClick={() => togglePart(p.id)} aria-pressed={on}
                className={`h-9 px-4 rounded-full text-[13px] font-medium border ${on ? 'bg-primary text-on-primary border-transparent' : 'bg-soft text-dark border-transparent'}`}
                style={{ minHeight: 0 }}>
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Ton poids</span>
          <span className="relative">
            <input inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} placeholder="75"
              className="w-full h-12 rounded-[14px] bg-soft px-4 pr-10 text-[15px] text-dark outline-none" />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[13px] text-muted">kg</span>
          </span>
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Exercices</span>
          <div className="h-12 rounded-[14px] bg-soft flex items-center justify-between px-2">
            <Step label="Moins d'exercices" onClick={() => setCount(c => Math.max(2, c - 1))}>−</Step>
            <span className="text-[15px] font-semibold text-dark">{count}</span>
            <Step label="Plus d'exercices" onClick={() => setCount(c => Math.min(8, c + 1))}>+</Step>
          </div>
        </div>
      </div>

      <Segmented label="Niveau" options={LEVELS} value={profile.level} onChange={level => setProfile(p => ({ ...p, level }))} />
      <Segmented label="Repères" options={SEXES} value={profile.sex} onChange={sex => setProfile(p => ({ ...p, sex }))} />

      {!kg && <p className="text-[12px] text-accent -mt-1">Indique ton poids pour avoir les charges conseillées.</p>}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{title}</p>
          <button onClick={() => setSeed(s => s + 1)} className="text-[12px] font-medium text-dark flex items-center gap-1.5" style={{ minHeight: 0 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>
            Autre proposition
          </button>
        </div>
        {session.map(e => (
          <div key={e.name} className="flex items-center gap-3 rounded-[16px] bg-surface border border-line px-3 py-2.5">
            <span className="w-10 h-10 shrink-0 rounded-full bg-soft flex items-center justify-center">{renderIcon(e.muscle, e.type)}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] font-medium text-dark leading-snug">{e.name}</span>
              <span className="block text-[12px] text-muted">{e.sets} × {e.reps ?? '—'}{e.avg?.kind === 'reps' ? ' reps · poids du corps' : ' reps'}</span>
            </span>
            {e.avg?.kind === 'kg' && (
              <span className="text-right shrink-0">
                <span className="block text-[17px] font-semibold tracking-tight text-dark leading-none">{fmt(e.avg.value)}<span className="text-[12px] text-muted font-medium ml-0.5">kg</span></span>
                {e.avg.perHand && <span className="block text-[11px] text-muted mt-1">par haltère</span>}
              </span>
            )}
          </div>
        ))}
        {kg && <p className="text-[11px] text-accent">Charges moyennes indicatives. Si tu as déjà fait l'exercice, tes séries reprennent ta dernière charge.</p>}
      </div>

      <button
        onClick={() => onApply({ name: title, exercises: session.map(({ avg, ...e }) => e) })}
        disabled={applying || !session.length}
        className="h-12 w-full shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-50"
      >
        {applying ? 'Ajout…' : 'Lancer cette séance'}
      </button>
    </BottomSheet>
  )
}

function Step({ label, onClick, children }) {
  return (
    <button onClick={onClick} aria-label={label} className="w-8 h-8 rounded-full bg-surface flex items-center justify-center text-[16px] font-semibold text-dark" style={{ minWidth: 0, minHeight: 0 }}>
      {children}
    </button>
  )
}

function Segmented({ label, options, value, onChange }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</span>
      <div className="relative flex p-1 rounded-full bg-soft" role="radiogroup" aria-label={label}>
        <Pill className="inset-y-1 rounded-full bg-primary" />
        {options.map(o => (
          <button key={o.id} role="radio" aria-checked={o.id === value} data-on={o.id === value} onClick={() => onChange(o.id)}
            className={`relative flex-1 h-9 rounded-full text-[13px] font-medium transition-colors ${o.id === value ? 'text-on-primary' : 'text-muted'}`}
            style={{ minHeight: 0 }}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
