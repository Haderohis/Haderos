import { useState } from 'react'
import BottomSheet from './BottomSheet'

// Séances types (table sport_templates) : liste à copier dans la journée + éditeur.
// exercises = [{ name, type: 'strength' | 'cardio', muscle }]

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
        <div key={k} className="w-9 h-9 rounded-full bg-primary border-2 border-surface flex items-center justify-center">
          {renderIcon(k === 'cardio' ? null : k, k === 'cardio' ? 'cardio' : 'strength')}
        </div>
      ))}
    </div>
  )
}

export function TemplatesSheet({ templates, error, dayLabel, canSaveDay, applying, onApply, onEdit, onNew, onSaveDay, onClose, renderIcon }) {
  return (
    <BottomSheet onClose={onClose}>
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-dark">Ajouter une séance</h2>
        <p className="text-[12px] text-muted mt-0.5 first-letter:uppercase">Copie une séance type dans {dayLabel}</p>
      </div>

      {error ? (
        <p className="text-[12px] text-muted bg-soft rounded-[16px] p-4">
          Les séances types ne sont pas encore activées : lance <code className="text-dark">supabase/sport_templates_migration.sql</code> dans Supabase.
        </p>
      ) : templates == null ? (
        <div className="h-[72px] rounded-[20px] bg-soft animate-pulse" />
      ) : (
        <div className="flex flex-col gap-2">
          {templates.map(t => (
            <div key={t.id} className="flex items-center gap-2 bg-surface border border-line rounded-[20px] p-2 pl-3">
              <button
                onClick={() => onApply(t)}
                disabled={applying}
                className="flex-1 min-w-0 flex items-center gap-3 text-left disabled:opacity-50"
              >
                <TemplateIcons exercises={t.exercises} renderIcon={renderIcon} />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold tracking-tight text-dark">{t.name}</p>
                  <p className="text-[12px] text-muted truncate">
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
          ))}
        </div>
      )}

      {!error && (
        <div className="flex flex-col gap-2">
          <button onClick={onNew} className="h-11 rounded-full border border-dashed border-line-strong text-[13px] font-medium text-dark">
            + Nouvelle séance type
          </button>
          {canSaveDay && (
            <button onClick={onSaveDay} className="h-11 rounded-full bg-soft text-[13px] font-medium text-dark">
              Enregistrer la séance du jour comme type
            </button>
          )}
        </div>
      )}
    </BottomSheet>
  )
}

export function TemplateEditor({ template, muscles, suggestions, onSave, onDelete, onClose, renderIcon }) {
  const [name, setName] = useState(template?.name ?? '')
  const [exercises, setExercises] = useState(template?.exercises ?? [])
  const [exoName, setExoName] = useState('')
  const [exoType, setExoType] = useState('strength')
  const [exoMuscle, setExoMuscle] = useState(null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const addExo = () => {
    const n = exoName.trim()
    if (!n) return
    const known = suggestions.find(s => s.name.toLowerCase() === n.toLowerCase())
    setExercises(prev => [...prev, { name: n, type: exoType, muscle: exoType === 'cardio' ? null : (exoMuscle ?? known?.muscle ?? null) }])
    setExoName('')
  }

  const save = async () => {
    if (!name.trim() || !exercises.length) return
    setSaving(true)
    await onSave({ name: name.trim(), exercises })
    setSaving(false)
  }

  const inputCls = 'h-12 w-full px-4 bg-soft rounded-[12px] text-[14px] text-dark placeholder-accent outline-none'

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-[20px] font-semibold tracking-tight text-dark">{template?.id ? 'Modifier la séance type' : 'Nouvelle séance type'}</h2>

      <input value={name} onChange={e => setName(e.target.value)} placeholder="Nom (ex. Bras)" className={inputCls} />

      <div className="flex flex-col gap-2">
        {exercises.length === 0 && <p className="text-[12px] text-muted">Ajoute au moins un exercice.</p>}
        {exercises.map((e, i) => (
          <div key={i} className="flex items-center gap-3 bg-surface border border-line rounded-[16px] p-2 pl-2.5">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0">{renderIcon(e.muscle, e.type)}</div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-medium text-dark truncate">{e.name}</p>
              <p className="text-[11px] text-muted">{e.type === 'cardio' ? 'Cardio' : (muscles.find(m => m.key === e.muscle)?.label ?? 'Musculation')}</p>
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
        ))}
      </div>

      {/* Ajout d'un exercice */}
      <div className="flex flex-col gap-2 rounded-[16px] border border-dashed border-line-strong p-3">
        <div className="flex gap-2">
          <input
            value={exoName}
            onChange={e => setExoName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') addExo() }}
            placeholder="Exercice à ajouter"
            list="sport-template-suggestions"
            className={`${inputCls} flex-1 min-w-0`}
          />
          <button onClick={addExo} disabled={!exoName.trim()} className="h-12 px-4 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-40">Ajouter</button>
        </div>
        <datalist id="sport-template-suggestions">
          {suggestions.map(s => <option key={s.name} value={s.name} />)}
        </datalist>
        <div className="flex bg-soft rounded-full p-[3px] h-9">
          {[['strength', 'Muscu'], ['cardio', 'Cardio']].map(([k, l]) => (
            <button key={k} onClick={() => setExoType(k)} style={{ minWidth: 0, minHeight: 0 }}
              className={`flex-1 rounded-full text-[12px] font-semibold ${exoType === k ? 'bg-primary text-on-primary' : 'text-muted'}`}>{l}</button>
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
      </div>

      <button
        onClick={save}
        disabled={saving || !name.trim() || !exercises.length}
        className="h-12 w-full rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40"
      >
        {saving ? 'Enregistrement…' : 'Enregistrer'}
      </button>
      {template?.id && (
        confirmDelete ? (
          <div className="flex gap-2">
            <button onClick={() => setConfirmDelete(false)} className="flex-1 h-11 rounded-full bg-soft text-[13px] font-medium text-dark">Annuler</button>
            <button onClick={() => onDelete(template)} className="flex-1 h-11 rounded-full bg-[#FF5A5F] text-white text-[13px] font-semibold">Supprimer</button>
          </div>
        ) : (
          <button onClick={() => setConfirmDelete(true)} className="h-11 text-[13px] font-medium text-[#FF5A5F]">Supprimer cette séance type</button>
        )
      )}
    </BottomSheet>
  )
}
