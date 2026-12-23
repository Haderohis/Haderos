import { useState } from 'react'
import BottomSheet from '../BottomSheet'
import { DateField, SubmitButton } from '../FormFields'
import Drawing from './Drawings'
import { FormError, SectionTitle, SheetHeader } from './Parts'
import { everyText, fmtDateYear } from '../../lib/print3d'
import { toDateStr } from '../../lib/date'

/** Entretien proposé par l'app : comment le faire, étape par étape. `onDone(date)` renvoie une erreur ou null. */
export function GuideSheet({ task, guide, onClose, onDone }) {
  const [other, setOther] = useState(false) // fait un autre jour
  const [day, setDay] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const today = toDateStr(new Date())
  const done = async () => {
    if (day > today) { setError('La date ne peut pas être dans le futur.'); return }
    setBusy(true); setError(null)
    const err = await onDone(other && day && day !== today ? new Date(`${day}T12:00`) : new Date())
    if (err) { setError(err); setBusy(false) }
  }
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title={task.name} onClose={onClose}
        subtitle={`Toutes les ${everyText(task)}${task.status.last ? ` · fait le ${fmtDateYear(task.status.last)}` : ''}`.replace(/^Toutes les (?=\d+ jours)/, 'Tous les ').replace(/^Toutes les (?=[\d,]+ k?g)/, 'Tous les ')} />
      <div className="flex flex-wrap gap-2">
        {guide.needs.map(n => <span key={n} className="px-3 py-1.5 rounded-full bg-soft border border-line text-[12px] text-dark">{n}</span>)}
      </div>
      <ol className="flex flex-col gap-3">
        {guide.steps.map(([name, props, title, text], i) => (
          <li key={i} className="rounded-[20px] bg-surface border border-line overflow-hidden">
            <div className="bg-soft px-3 py-2"><div className="max-w-[340px] mx-auto"><Drawing name={name} {...props} /></div></div>
            <div className="flex gap-3 p-4">
              <span className="w-7 h-7 shrink-0 rounded-full bg-primary text-on-primary text-[13px] font-semibold flex items-center justify-center">{i + 1}</span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-dark leading-7">{title}</p>
                <p className="text-[13px] text-muted leading-snug">{text}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
      {guide.warning && (
        <div className="rounded-[16px] border border-warn/40 px-4 py-3">
          <SectionTitle>Attention</SectionTitle>
          <p className="text-[13px] text-dark leading-snug mt-1 px-1">{guide.warning}</p>
        </div>
      )}
      <a href={guide.source} target="_blank" rel="noopener noreferrer" className="text-[13px] text-muted underline self-start">Voir le guide Bambu Lab (en anglais)</a>
      {other && <DateField label="Fait le" value={day} onChange={e => setDay(e.target.value)} />}
      <FormError>{error}</FormError>
      <SubmitButton onClick={done} disabled={busy || (other && !day)}>{busy ? 'Un instant…' : 'C’est fait'}</SubmitButton>
      {!other && <button onClick={() => setOther(true)} className="h-10 text-[13px] font-semibold text-muted">Je l’ai fait un autre jour</button>}
    </BottomSheet>
  )
}
