import { useRef, useState } from 'react'
import Pill from './Pill'
import RevealText from './RevealText'
import BottomSheet from './BottomSheet'
import { useBackClose } from '../hooks/useBackClose'
import ExerciseSuggestions from './ExerciseSuggestions'

// Séances types (table sport_templates) : liste à copier dans la journée + éditeur.
// exercises = [{ name, type: 'strength' | 'cardio', muscle, sets?, reps? }]
// sets / reps = séries et répétitions prévues : ouvertes automatiquement quand la séance est copiée.
export const defaultPlan = type => (type === 'cardio' ? { sets: 1, reps: null } : { sets: 3, reps: 10 })

export const DEFAULT_TEMPLATES = [
  { name: 'Bras', exercises: [
    { name: 'Curl biceps', type: 'strength', muscle: 'biceps' },
    { name: 'Curl marteau', type: 'strength', muscle: 'biceps' },
    { name: 'Extension triceps poulie', type: 'strength', muscle: 'triceps' },
    { name: 'Dips', type: 'strength', muscle: 'triceps' },
  ] },
  { name: 'Épaules', exercises: [
    { name: 'Développé militaire', type: 'strength', muscle: 'epaules' },
    { name: 'Élévations latérales', type: 'strength', muscle: 'epaules' },
    { name: 'Oiseau', type: 'strength', muscle: 'epaules' },
    { name: 'Face pull', type: 'strength', muscle: 'epaules' },
  ] },
  { name: 'Dos', exercises: [
    { name: 'Tractions', type: 'strength', muscle: 'dos' },
    { name: 'Rowing barre', type: 'strength', muscle: 'dos' },
    { name: 'Tirage vertical', type: 'strength', muscle: 'dos' },
    { name: 'Rowing haltère', type: 'strength', muscle: 'dos' },
  ] },
  { name: 'Pectoraux', exercises: [
    { name: 'Développé couché', type: 'strength', muscle: 'pectoraux' },
    { name: 'Développé incliné haltères', type: 'strength', muscle: 'pectoraux' },
    { name: 'Écarté poulie', type: 'strength', muscle: 'pectoraux' },
    { name: 'Pompes', type: 'strength', muscle: 'pectoraux' },
  ] },
  { name: 'Jambes', exercises: [
    { name: 'Squat', type: 'strength', muscle: 'jambes' },
    { name: 'Presse à cuisses', type: 'strength', muscle: 'jambes' },
    { name: 'Fentes', type: 'strength', muscle: 'jambes' },
    { name: 'Leg curl', type: 'strength', muscle: 'jambes' },
  ] },
  { name: 'Cardio', exercises: [
    { name: 'Course', type: 'cardio', muscle: null },
    { name: 'Vélo', type: 'cardio', muscle: null },
  ] },
]

const MUSCLE_ORDER = ['pectoraux', 'dos', 'epaules', 'biceps', 'triceps', 'jambes', 'abdos']
const MUSCLE_LABEL = { pectoraux: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', biceps: 'Biceps', triceps: 'Triceps', jambes: 'Jambes', abdos: 'Abdos' }

// Construit des séances types à partir des séances déjà faites :
// les séances qui travaillent les mêmes muscles sont regroupées (ex. « Pectoraux · Triceps »),
// avec leurs exercices les plus fréquents. Les plus pratiquées d'abord.
export function templatesFromHistory(sessions) {
  const groups = new Map()
  for (const s of sessions ?? []) {
    const exos = s.sport_exercises ?? []
    if (!exos.length) continue
    const keys = new Set(exos.map(e => (e.type === 'cardio' ? 'cardio' : e.muscle ?? 'muscu')))
    const sorted = [...keys].sort((a, b) => {
      const ia = MUSCLE_ORDER.indexOf(a), ib = MUSCLE_ORDER.indexOf(b)
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    })
    const sig = sorted.join('+')
    const g = groups.get(sig) ?? { keys: sorted, count: 0, exos: new Map() }
    g.count++
    exos.forEach((e, i) => {
      const k = e.name.trim().toLowerCase()
      const cur = g.exos.get(k) ?? { name: e.name.trim(), type: e.type ?? 'strength', muscle: e.muscle ?? null, n: 0, pos: i }
      cur.n++
      g.exos.set(k, cur)
    })
    groups.set(sig, g)
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map(g => ({
      name: g.keys.map(k => (k === 'cardio' ? 'Cardio' : k === 'muscu' ? 'Muscu' : MUSCLE_LABEL[k] ?? k)).join(' · '),
      exercises: [...g.exos.values()]
        .sort((a, b) => b.n - a.n || a.pos - b.pos)
        .slice(0, 8)
        .map(({ name, type, muscle }) => ({ name, type, muscle })),
    }))
}

const pencil = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-muted))">
    <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
  </svg>
)

function TemplateIcons({ exercises, renderIcon }) {
  const keys = [...new Set(exercises.map(e => (e.type === 'cardio' ? 'cardio' : e.muscle ?? 'autre')))].slice(0, 3)
  return (
    <div className="flex -space-x-2 shrink-0">
      {keys.map(k => (
        <div key={k} className="w-9 h-9 rounded-full bg-soft border-2 border-surface flex items-center justify-center">
          {renderIcon(k === 'cardio' ? null : k, k === 'cardio' ? 'cardio' : 'strength')}
        </div>
      ))}
    </div>
  )
}

// Ligne qui glisse vers la gauche pour révéler un bouton Supprimer
const REVEAL = 84
function SwipeRow({ open, onOpenChange, onDelete, deleteLabel, children }) {
  const [drag, setDrag] = useState(null) // décalage pendant le glissé
  const start = useRef(null)
  const moved = useRef(false)
  const offset = drag ?? (open ? -REVEAL : 0)

  const down = (e) => { start.current = { x: e.clientX, y: e.clientY, base: open ? -REVEAL : 0, horiz: null }; moved.current = false }
  const move = (e) => {
    const st = start.current
    if (!st) return
    const dx = e.clientX - st.x, dy = e.clientY - st.y
    if (st.horiz == null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) st.horiz = Math.abs(dx) > Math.abs(dy)
    if (!st.horiz) return
    moved.current = true
    setDrag(Math.max(-REVEAL - 24, Math.min(0, st.base + dx)))
  }
  const up = () => {
    if (start.current?.horiz && drag != null) onOpenChange(drag < -REVEAL / 2)
    start.current = null
    setDrag(null)
  }

  return (
    <div className="relative rounded-[20px] overflow-hidden">
      <button
        onClick={onDelete}
        className="absolute inset-y-0 right-0 w-[84px] bg-danger text-white flex flex-col items-center justify-center gap-1 text-[11px] font-semibold"
        aria-label={deleteLabel}
        tabIndex={open ? 0 : -1}
        style={{ minWidth: 0, minHeight: 0, visibility: offset < 0 ? 'visible' : 'hidden' }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /></svg>
        Supprimer
      </button>
      <div
        className={`relative ${drag == null ? 'transition-transform duration-200' : ''}`}
        style={{ transform: `translateX(${offset}px)`, touchAction: 'pan-y' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; return }
          if (open) { e.stopPropagation(); onOpenChange(false) }
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function TemplatesSheet({ templates, error, dayLabel, canSaveDay, applying, importing, onApply, onEdit, onDelete, onNew, onSaveDay, onImport, onGenerate, onClose, renderIcon }) {
  const [openId, setOpenId] = useState(null)
  return (
    <BottomSheet onClose={onClose}>
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-dark">Ajouter une séance</h2>
        <p className="text-[12px] text-muted mt-0.5 first-letter:uppercase">Copie une séance type dans {dayLabel}</p>
      </div>

      {onGenerate && (
        <button onClick={onGenerate} className="relative overflow-hidden flex items-center gap-3 rounded-[20px] border border-line bg-surface p-3 text-left">
          <span className="w-11 h-11 shrink-0 rounded-full bg-aurora flex items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold tracking-tight text-dark">Générer une séance</span>
            <span className="block text-[12px] text-muted">Selon ton poids et la partie du corps</span>
          </span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      )}

      {error ? (
        <p className="text-[12px] text-muted bg-soft rounded-[16px] p-4">
          Les séances types ne sont pas encore activées : lance <code className="text-dark">supabase/sport_templates_migration.sql</code> dans Supabase.
        </p>
      ) : templates == null ? (
        <div className="h-[72px] rounded-[20px] bg-soft animate-pulse" />
      ) : (
        <div className="flex flex-col gap-2">
          {templates.length > 0 && <p className="text-[11px] text-accent -mt-1">Glisse une séance vers la gauche pour la supprimer</p>}
          {templates.map(t => (
            <SwipeRow
              key={t.id}
              open={openId === t.id}
              onOpenChange={(o) => setOpenId(o ? t.id : null)}
              onDelete={() => { setOpenId(null); onDelete(t) }}
              deleteLabel={`Supprimer ${t.name}`}
            >
            <div className="flex items-center gap-2 bg-surface border border-line rounded-[20px] p-2 pl-3">
              <button
                onClick={() => onApply(t)}
                disabled={applying}
                className="flex-1 min-w-0 flex items-center gap-3 text-left disabled:opacity-50"
              >
                <TemplateIcons exercises={t.exercises} renderIcon={renderIcon} />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold tracking-tight text-dark">{t.name}</p>
                  <p className="text-[12px] text-muted line-clamp-2">
                    {t.exercises.length} exercice{t.exercises.length > 1 ? 's' : ''} · {t.exercises.map(e => e.name).join(', ')}
                  </p>
                </div>
              </button>
              <button
                onClick={() => onEdit(t)}
                className="w-9 h-9 shrink-0 rounded-full bg-soft flex items-center justify-center"
                style={{ minWidth: 0, minHeight: 0 }}
                aria-label={`Modifier ${t.name}`}
              >
                {pencil}
              </button>
            </div>
            </SwipeRow>
          ))}
        </div>
      )}

      {!error && (
        <button onClick={onNew} className="h-12 w-full shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold">
          Nouvelle séance type
        </button>
      )}
    </BottomSheet>
  )
}

export function TemplateEditor({ template, muscles, suggestions, onSave, onDelete, onClose, renderIcon }) {
  const [name, setName] = useState(template?.name ?? '')
  const [exercises, setExercises] = useState(() => (template?.exercises ?? []).map(e => ({ ...defaultPlan(e.type), ...e })))
  const [exoName, setExoName] = useState('')
  const [exoType, setExoType] = useState('strength')
  const [exoMuscle, setExoMuscle] = useState(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [filter, setFilter] = useState(null) // null | clé de muscle | 'cardio'
  // Page plein écran : le retour du téléphone la ferme
  useBackClose(true, onClose)

  const filtered = suggestions.filter(e => !filter || (filter === 'cardio' ? e.type === 'cardio' : e.type !== 'cardio' && e.muscle === filter))
  const filterKeys = [...muscles.map(m => m.key), 'cardio'].filter(k => suggestions.some(e => k === 'cardio' ? e.type === 'cardio' : e.muscle === k))

  const pushExo = (e) => setExercises(prev => [...prev, { ...defaultPlan(e.type), ...e }])

  const addExo = () => {
    const n = exoName.trim()
    if (!n) return
    const known = suggestions.find(s => s.name.toLowerCase() === n.toLowerCase())
    const type = known?.type ?? exoType
    pushExo({ name: known?.name ?? n, type, muscle: type === 'cardio' ? null : (known?.muscle ?? exoMuscle ?? null) })
    setExoName('')
  }

  // Un toucher sélectionne (remplit le champ), « Ajouter » ajoute
  const pick = (e) => setExoName(prev => (prev === e.name ? '' : e.name))

  const setPlan = (i, key, delta) => setExercises(prev => prev.map((e, j) => {
    if (j !== i) return e
    const min = key === 'sets' ? 1 : 1
    const v = Math.max(min, Math.min(key === 'sets' ? 10 : 50, (e[key] ?? (key === 'sets' ? 3 : 10)) + delta))
    return { ...e, [key]: v }
  }))

  const save = async () => {
    if (!name.trim() || !exercises.length) return
    setSaving(true)
    await onSave({ name: name.trim(), exercises })
    setSaving(false)
  }

  const inputCls = 'h-12 w-full px-4 bg-soft rounded-[12px] text-[14px] text-dark placeholder-accent outline-none'
  const muscleLabel = key => muscles.find(m => m.key === key)?.label

  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col pc:left-side" role="dialog" aria-modal="true">
      <header className="shrink-0 h-[76px] flex items-center gap-3 px-4 glass-header">
        <button onClick={onClose} className="w-11 h-11 shrink-0 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="flex-1 min-w-0 text-[18px] font-semibold tracking-tight text-dark truncate"><RevealText text={template?.id ? 'Modifier la séance type' : 'Nouvelle séance type'} /></h1>
      </header>
      <div className="flex-1 overflow-y-auto" data-animate-root>
      <div className="max-w-xl mx-auto px-4 pt-2 pb-28 flex flex-col gap-4">

      <input value={name} onChange={e => setName(e.target.value)} placeholder="Nom (ex. Bras)" className={inputCls} />

      <div className="flex flex-col gap-2">
        {exercises.length === 0 && <p className="text-[12px] text-muted">Ajoute au moins un exercice.</p>}
        {exercises.map((e, i) => (
          <div key={i} className="flex flex-col gap-2 bg-surface border border-line rounded-[16px] p-2 pl-2.5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-soft flex items-center justify-center shrink-0">{renderIcon(e.muscle, e.type)}</div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-medium text-dark leading-snug">{e.name}</p>
                <p className="text-[11px] text-muted">{e.type === 'cardio' ? 'Cardio' : (muscleLabel(e.muscle) ?? 'Musculation')}</p>
              </div>
              <button
                onClick={() => setExercises(prev => prev.filter((_, j) => j !== i))}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                style={{ minWidth: 0, minHeight: 0 }}
                aria-label={`Retirer ${e.name}`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-muted))"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
              </button>
            </div>
            <div className="flex items-center gap-2 pl-11">
              <PlanStepper label="séries" value={e.sets ?? 1} onMinus={() => setPlan(i, 'sets', -1)} onPlus={() => setPlan(i, 'sets', 1)} />
              {e.type !== 'cardio' && (
                <>
                  <span className="text-[12px] text-muted">×</span>
                  <PlanStepper label="reps" value={e.reps ?? 10} onMinus={() => setPlan(i, 'reps', -1)} onPlus={() => setPlan(i, 'reps', 1)} />
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Ajout d'un exercice : liste visible des exercices déjà faits (filtrée en tapant) */}
      <div className="flex flex-col gap-3 rounded-[16px] border border-dashed border-line-strong p-3">
        <div className="flex gap-2">
          <input
            value={exoName}
            onChange={e => setExoName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') addExo() }}
            placeholder="Chercher ou créer un exercice"
            className={`${inputCls} flex-1 min-w-0`}
          />
          <button onClick={addExo} disabled={!exoName.trim()} className="h-12 px-4 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-40">Ajouter</button>
        </div>
        {/* Filtre par muscle */}
        {filterKeys.length > 1 && (
          <div className="flex gap-2 overflow-x-auto -mx-3 px-3 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[null, ...filterKeys].map(k => (
              <button key={k ?? 'all'} onClick={() => setFilter(k)} style={{ minWidth: 0, minHeight: 0 }}
                className={`shrink-0 px-3.5 h-8 rounded-full text-[12px] font-semibold ${filter === k ? 'bg-primary text-on-primary' : 'bg-soft text-muted'}`}>
                {k === null ? 'Tous' : k === 'cardio' ? 'Cardio' : muscleLabel(k)}
              </button>
            ))}
          </div>
        )}
        <ExerciseSuggestions
          fill
          title="Exercices"
          max={200}
          items={filtered}
          query={exoName}
          selected={suggestions.some(s => s.name === exoName) ? exoName : null}
          exclude={exercises.map(e => e.name)}
          onPick={pick}
          renderIcon={renderIcon}
          muscleLabel={muscleLabel}
        />
        {exoName.trim() && !suggestions.some(s => s.name.toLowerCase() === exoName.trim().toLowerCase()) && (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Nouvel exercice</p>
            <div className="relative flex bg-soft rounded-full p-[3px] h-9">
              <Pill className="inset-y-[3px] rounded-full bg-primary" />
              {[['strength', 'Muscu'], ['cardio', 'Cardio']].map(([k, l]) => (
                <button key={k} data-on={exoType === k} onClick={() => setExoType(k)} style={{ minWidth: 0, minHeight: 0 }}
                  className={`relative flex-1 rounded-full text-[12px] font-semibold ${exoType === k ? 'text-on-primary' : 'text-muted'}`}>{l}</button>
              ))}
            </div>
            {exoType === 'strength' && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {muscles.map(m => (
                  <button
                    key={m.key}
                    onClick={() => setExoMuscle(exoMuscle === m.key ? null : m.key)}
                    className={`shrink-0 px-3 h-8 rounded-full text-[12px] font-semibold ${exoMuscle === m.key ? 'bg-primary text-on-primary' : 'bg-soft text-muted'}`}
                    style={{ minWidth: 0, minHeight: 0 }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {template?.id && (
        confirmDelete ? (
          <div className="flex gap-2">
            <button onClick={() => setConfirmDelete(false)} className="flex-1 h-11 rounded-full bg-soft text-[13px] font-medium text-dark">Annuler</button>
            <button onClick={() => onDelete(template)} className="flex-1 h-11 rounded-full bg-danger text-white text-[13px] font-semibold">Supprimer</button>
          </div>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="h-11 text-[13px] font-medium text-danger">Supprimer cette séance type</button>
        )
      )}
      </div>
      </div>

      <div className="fixed bottom-4 left-4 right-4 max-w-xl mx-auto pc-bottom">
        <button
          onClick={save}
          disabled={saving || !name.trim() || !exercises.length}
          className="h-12 w-full rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40"
        >
          {saving ? 'Enregistrement…' : `Enregistrer${exercises.length ? ` · ${exercises.length} exercice${exercises.length > 1 ? 's' : ''}` : ''}`}
        </button>
      </div>
    </div>
  )
}

function PlanStepper({ label, value, onMinus, onPlus }) {
  const btn = 'w-7 h-7 rounded-full bg-soft flex items-center justify-center text-[15px] font-semibold text-dark'
  return (
    <div className="flex items-center gap-1.5">
      <button onClick={onMinus} className={btn} style={{ minWidth: 0, minHeight: 0 }} aria-label={`Moins de ${label}`}>−</button>
      <span className="min-w-[44px] text-center text-[13px] text-dark"><b className="font-semibold">{value}</b> <span className="text-muted">{label}</span></span>
      <button onClick={onPlus} className={btn} style={{ minWidth: 0, minHeight: 0 }} aria-label={`Plus de ${label}`}>+</button>
    </div>
  )
}
