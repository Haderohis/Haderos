import { useRef } from 'react'
import { useBackClose } from '../hooks/useBackClose'

// Ferme uniquement si le pointerdown ET le click ont eu lieu sur le fond lui-même.
// Évite les fermetures involontaires quand un élément interne (ex. liste
// d'autocomplétion qui dépasse de la feuille) disparaît entre pointerdown et click,
// ou quand on sélectionne du texte en relâchant hors de la feuille.
export default function BottomSheet({ onClose, children, innerClassName }) {
  const pressedOnBackdrop = useRef(false)
  useBackClose(true, onClose) // retour du téléphone = fermer la fenêtre

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-scrim sheet-scrim pc:items-center pc:p-8"
      onPointerDown={e => { pressedOnBackdrop.current = e.target === e.currentTarget }}
      onClick={e => {
        const shouldClose = pressedOnBackdrop.current && e.target === e.currentTarget
        pressedOnBackdrop.current = false
        if (shouldClose) onClose()
      }}
    >
      <div
        className={`sheet-panel w-full bg-elevated border-t border-x border-line rounded-t-[28px] p-6 flex flex-col gap-4 max-h-[85dvh] pc:max-w-[560px] pc:rounded-[1.75rem] pc:border-b [&>*]:shrink-0 ${innerClassName ?? 'overflow-y-auto'}`}
      >
        {children}
      </div>
    </div>
  )
}
