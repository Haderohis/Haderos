import { useState } from 'react'
import BottomSheet from '../BottomSheet'
import EmptyState from '../EmptyState'
import AnimatedNumber from '../AnimatedNumber'
import { DateField, FieldLabel, SubmitButton, TextField } from '../FormFields'
import { DeleteButton, FormError, SectionTitle, SheetHeader } from './Parts'
import { everyText, fmtDate, fmtDateYear, parseNum } from '../../lib/print3d'
import { toDateStr } from '../../lib/date'

export function MaintenanceTab({ tasks, hours, rhythm, onOpen, onDone }) {
  const [busy, setBusy] = useState(null)
  const due = tasks.filter(t => t.status.due)
  const next = tasks.filter(t => !t.status.due)
  const card = (t) => (
    <div key={t.id} className="rounded-[20px] bg-surface border border-line p-4">
      <div className="flex items-center gap-3">
        <button onClick={() => onOpen(t)} className="flex-1 min-w-0 text-left">
          <span className="block text-[15px] font-semibold text-dark leading-snug">{t.name}</span>
          <span className="block text-[12px] text-muted mt-0.5">
            {t.status.due ? <span className="text-warn font-medium">À faire</span> : <>Dans {t.status.left}{t.status.date && ` · vers le ${fmtDate(t.status.date)}`}</>}
          </span>
          <span className="block text-[12px] text-muted mt-0.5">{t.status.done} depuis le {fmtDateYear(t.status.since)}{!t.status.last && ' (1re impression)'}</span>
        </button>
        <button onClick={async () => { setBusy(t.id); await onDone(t); setBusy(null) }} disabled={busy === t.id} style={{ minHeight: 0 }}
          className={`h-9 w-[84px] shrink-0 rounded-full text-[13px] font-semibold disabled:opacity-40 ${t.status.due ? 'bg-primary text-on-primary' : 'bg-soft border border-line text-dark'}`}>Fait</button>
      </div>
      <div className="h-1.5 rounded-full bg-soft mt-3 overflow-hidden">
        <div className={`bar-fill h-full rounded-full ${t.status.due ? 'bg-warn' : 'bg-primary'}`} style={{ width: `${Math.min(100, t.status.ratio * 100)}%` }} />
      </div>
    </div>
  )
  return (
    <div className="contents pc-board">
      <section className="pc-full rounded-[24px] bg-surface border border-line p-5 grid grid-cols-2 gap-3">
        <div>
          <p className="text-[24px] font-semibold tracking-tight text-dark leading-none"><AnimatedNumber value={hours} format={v => `${Math.round(v).toLocaleString('fr-FR')} h`} /></p>
          <p className="text-[12px] text-muted mt-1.5">d’impression suivies</p>
        </div>
        <div>
          <p className="text-[24px] font-semibold tracking-tight text-dark leading-none"><AnimatedNumber value={rhythm.hours * 7} format={v => `${Math.round(v)} h`} /></p>
          <p className="text-[12px] text-muted mt-1.5">par semaine en ce moment</p>
        </div>
      </section>
      {!tasks.length && <EmptyState className="pc-full" kicker="Entretien" title="Aucun entretien" subtitle="Ajoute celui que tu veux suivre." />}
      {due.length > 0 && <><SectionTitle>À faire · {due.length}</SectionTitle>{due.map(card)}</>}
      {next.length > 0 && <><SectionTitle>À venir</SectionTitle>{next.map(card)}</>}
    </div>
  )
}

export function TaskSheet({ task, onClose, onSave, onDelete }) {
  const [name, setName] = useState(task?.name ?? '')
  const [hours, setHours] = useState(task?.every_hours ? String(Number(task.every_hours)) : '')
  const [kilos, setKilos] = useState(task?.every_grams ? String(task.every_grams / 1000).replace('.', ',') : '')
  const [days, setDays] = useState(task?.every_days ? String(task.every_days) : '')
  const [notes, setNotes] = useState(task?.notes ?? '')
  const before = task?.status.last ? toDateStr(task.status.last) : ''
  const [last, setLast] = useState(before)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const history = [...(task?.done_at ?? [])].sort((a, b) => new Date(b) - new Date(a))

  const submit = async (e) => {
    e.preventDefault()
    const pos = (v) => { const n = parseNum(v); return n > 0 ? n : null }
    const every = { every_hours: pos(hours), every_grams: pos(kilos) && pos(kilos) * 1000, every_days: pos(days) && Math.max(1, Math.round(pos(days))) }
    if (!Object.values(every).some(Boolean)) { setError('Indique au moins une fréquence.'); return }
    if (last > toDateStr(new Date())) { setError('La dernière fois ne peut pas être dans le futur.'); return }
    const values = { name: name.trim(), notes: notes.trim() || null, ...every }
    if (last !== before) { // date corrigée à la main : elle remplace la plus récente
      const at = last === toDateStr(new Date()) ? new Date() : new Date(`${last}T12:00`)
      values.done_at = [...history.slice(1), ...(last ? [at.toISOString()] : [])]
    }
    setBusy(true); setError(null)
    const err = await onSave(values)
    if (err) { setError(err); setBusy(false) }
  }

  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SheetHeader title={task ? task.name : 'Nouvel entretien'} subtitle={task && `Fréquence : ${everyText(task)}`} onClose={onClose} />
        <TextField label="Nom" required value={name} onChange={e => setName(e.target.value)} placeholder="Ex. Changer la buse" />
        <div className="grid grid-cols-3 gap-3 [&_input]:min-w-0">
          <TextField label="Heures" inputMode="decimal" value={hours} onChange={e => setHours(e.target.value)} placeholder="–" />
          <TextField label="Filament (kg)" inputMode="decimal" value={kilos} onChange={e => setKilos(e.target.value)} placeholder="–" />
          <TextField label="Jours" inputMode="numeric" value={days} onChange={e => setDays(e.target.value)} placeholder="–" />
        </div>
        <p className="text-[12px] text-muted -mt-2">À refaire dès que la première limite est atteinte. Laisse vide celles qui ne comptent pas.{kilos && ' Les filaments chargés de fibres (CF, GF) comptent double.'}</p>
        <DateField label={task ? 'Dernière fois' : 'Dernière fois (facultatif)'} value={last} onChange={e => setLast(e.target.value)} />
        {!last && <p className="text-[12px] text-muted -mt-2">Sans date, le calcul part de ta première impression{task && !task.status.last && `, le ${fmtDateYear(task.status.since)}`}.</p>}
        <div className="flex flex-col gap-1">
          <FieldLabel>Notes</FieldLabel>
          <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Produit, méthode…" aria-label="Notes"
            className="bg-soft border border-transparent focus:border-line-strong rounded-[12px] px-4 py-3 text-[14px] leading-snug text-dark outline-none placeholder:text-accent resize-none" />
        </div>
        {history.length > 1 && <p className="text-[12px] text-muted">Avant : {history.slice(1, 6).map(d => new Date(d).toLocaleDateString('fr-FR')).join(', ')}</p>}
        <FormError>{error}</FormError>
        <SubmitButton disabled={busy || !name.trim()}>{busy ? 'Enregistrement…' : 'Enregistrer'}</SubmitButton>
        {task && <div className="flex"><DeleteButton onDelete={async () => { const err = await onDelete(); if (err) setError(err) }}>Ne plus suivre</DeleteButton></div>}
      </form>
    </BottomSheet>
  )
}
