import { useTheme } from '../contexts/ThemeContext'
import chromeLiquide from '../assets/chrome-liquide.jpg'

// État vide commun à toute l'app (règle : TOUS les états vides utilisent ce composant).
// Kaizen : carte avec le fond chrome liquide (comme « Aucun événement » du calendrier).
// Violet / Cottagecore : carte simple centrée.
export default function EmptyState({ kicker, title, subtitle = 'pour le moment', size = 'md', className = '' }) {
  const { theme } = useTheme()
  const small = size === 'sm'

  if (theme === 'kaizen') {
    return (
      <div
        className={`relative ${small ? 'min-h-[112px]' : 'min-h-[150px]'} rounded-[24px] overflow-hidden border border-line bg-surface bg-cover bg-center ${className}`}
        style={{ backgroundImage: `url(${chromeLiquide})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />
        <div className={`relative h-full min-h-[inherit] flex flex-col justify-end ${small ? 'p-4' : 'p-5'}`}>
          {kicker && <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{kicker}</p>}
          <p className={`${small ? 'text-[20px]' : 'text-[26px]'} tracking-tight font-semibold text-dark leading-tight`}>{title}</p>
          {subtitle && <p className="text-[12px] text-muted max-w-[70%]">{subtitle}</p>}
        </div>
      </div>
    )
  }

  return (
    <div className={`bg-surface border border-line cc-border rounded-[12px] min-h-[64px] px-4 py-3 flex flex-col items-center justify-center text-center ${className}`}>
      <p className="text-[20px] tracking-tight font-semibold text-primary leading-tight">{title}</p>
      {subtitle && <p className="text-[11px] text-accent">{subtitle}</p>}
    </div>
  )
}
