// Liste visible des exercices déjà faits, filtrée par le texte tapé (et un muscle).
// Remplace les <datalist> / menus flottants, qui ne s'affichent pas bien sur iPhone.
// Un toucher sélectionne l'exercice (surligné) ; on l'ajoute ensuite avec le bouton « Ajouter ».
export default function ExerciseSuggestions({ items, query = '', selected = null, muscle = null, onPick, renderIcon, muscleLabel, exclude = [], max = 30, fill = false, title = 'Exercices déjà faits' }) {
  const sel = selected?.toLowerCase() ?? null
  // Quand le champ contient l'exercice sélectionné, on garde toute la liste visible
  const q = sel && query.trim().toLowerCase() === sel ? '' : query.trim().toLowerCase()
  const skip = new Set(exclude.map(n => n.toLowerCase()))
  const list = items
    .filter(e => !skip.has(e.name.toLowerCase()))
    .filter(e => !q || e.name.toLowerCase().includes(q))
    .filter(e => !muscle || e.muscle === muscle)
    .slice(0, max)

  if (!items.length) return null

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {q ? 'Exercices correspondants' : title}
      </p>
      {list.length === 0 ? (
        <p className="text-[12px] text-muted py-2">{q ? 'Aucun exercice déjà fait ne correspond : il sera créé.' : 'Tous tes exercices sont déjà dans la liste.'}</p>
      ) : (
        <div className={`${fill ? '' : 'max-h-[38dvh] overflow-y-auto overscroll-contain '}-mx-1 px-1 flex flex-col gap-2`}>
          {list.map(e => {
            const on = sel === e.name.toLowerCase()
            return (
              <button
                key={e.name}
                type="button"
                onPointerDown={ev => ev.preventDefault()}
                onClick={() => onPick(e)}
                aria-pressed={on}
                className={`w-full min-h-[60px] flex items-center gap-3 rounded-[16px] px-3.5 py-3 text-left border ${on ? 'bg-surface border-dark' : 'bg-soft border-transparent'}`}
              >
                <span className="w-10 h-10 shrink-0 rounded-full bg-surface flex items-center justify-center">{renderIcon(e.muscle, e.type)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-medium text-dark leading-snug">{e.name}</span>
                  <span className="block text-[12px] text-muted">{e.type === 'cardio' ? 'Cardio' : (muscleLabel(e.muscle) ?? 'Musculation')}</span>
                </span>
                <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center ${on ? 'bg-aurora' : 'border border-line-strong'}`}>
                  {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
