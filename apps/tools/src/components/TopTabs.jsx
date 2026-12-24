import Pill from './Pill'

// Sélecteur en haut d'une page (onglets internes, période) : il reste fixe sous le header quand on
// défile (demande utilisateur 2026-12-23). À utiliser pour tout sélecteur en haut de page.
//   <TopTabs label="Vue" options={[['a', 'A'], ['b', 'B']]} value={tab} onChange={setTab} />
// Le placer en enfant direct de la colonne qui contient tout le contenu : `sticky` s'arrête au bas
// de son parent, et un parent en overflow-hidden le casserait (overflow-x-clip convient).
// 92 px = le pt-[92px] des pages : en première position, il ne bouge pas du tout.
// Une barre de recherche collante placée dessous se cale avec UNDER_TOP_TABS (92 + 46 + 8).
export const UNDER_TOP_TABS = 'top-[146px]'

export default function TopTabs({ label, options, value, onChange }) {
  return (
    <div className="sticky top-[92px] z-20 shrink-0 pc:justify-self-start pc:self-start pc:min-w-[300px] xl:min-w-[380px] flex p-1 rounded-full bg-elevated border border-line-strong shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]" role="tablist" aria-label={label}>
      <Pill className="inset-y-1 rounded-full bg-primary" />
      {options.map(([id, text]) => (
        <button key={id} role="tab" aria-selected={value === id} data-on={value === id} onClick={() => onChange(id)}
          style={{ minWidth: 0, minHeight: 0 }}
          className={`relative flex-1 pc:px-5 pc:whitespace-nowrap h-9 rounded-full text-[13px] font-semibold transition-colors ${value === id ? 'text-on-primary' : 'text-muted'}`}>
          {text}
        </button>
      ))}
    </div>
  )
}
