// Liste visible des exercices déjà faits, filtrée par le texte tapé (et un muscle).
// Remplace les <datalist> / menus flottants, qui ne s'affichent pas bien sur iPhone.
export default function ExerciseSuggestions({ items, query = '', muscle = null, onPick, renderIcon, muscleLabel, exclude = [], max = 30 }) {
  const q = query.trim().toLowerCase()
  const skip = new Set(exclude.map(n => n.toLowerCase()))
  const list = items
    .filter(e => !skip.has(e.name.toLowerCase()))
    .filter(e => !q || e.name.toLowerCase().includes(q))
    .filter(e => !muscle || e.muscle === muscle)
    .filter(e => e.name.toLowerCase() !== q)
    .slice(0, max)

  if (!items.length) return null

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {q ? 'Exercices correspondants' : 'Exercices déjà faits'}
      </p>
      {list.length === 0 ? (
        <p className="text-[12px] text-muted py-2">{q ? 'Aucun exercice déjà fait ne correspond : il sera créé.' : 'Tous tes exercices sont déjà dans la liste.'}</p>
      ) : (
        <div className="max-h-[208px] overflow-y-auto -mx-1 px-1 flex flex-col gap-1">
          {list.map(e => (
            <button
              key={e.name}
              type="button"
              onPointerDown={ev => ev.preventDefault()}
              onClick={() => onPick(e)}
              className="w-full flex items-center gap-3 rounded-[14px] bg-soft px-3 py-2 text-left"
              style={{ minHeight: 0 }}
            >
              <span className="w-8 h-8 shrink-0 rounded-full bg-surface flex items-center justify-center">{renderIcon(e.muscle, e.type)}</span>
              <span className="flex-1 min-w-0 text-[14px] font-medium text-dark leading-snug">{e.name}</span>
              <span className="shrink-0 text-[11px] text-muted">{e.type === 'cardio' ? 'Cardio' : (muscleLabel(e.muscle) ?? '')}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
