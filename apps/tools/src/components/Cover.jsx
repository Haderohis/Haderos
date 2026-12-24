// Pochette, ou initiale du titre sur fond dégradé si pas d'image
export default function Cover({ url, title, className = '' }) {
  if (url) return <img src={url} alt="" className={`object-cover shrink-0 bg-soft ${className}`} />
  return (
    <div className={`shrink-0 bg-soft flex items-center justify-center font-semibold text-muted relative overflow-hidden ${className}`} aria-hidden="true">
      <span className="absolute inset-x-0 bottom-0 h-1 bg-aurora" />
      {title?.trim()?.[0]?.toUpperCase() ?? '?'}
    </div>
  )
}
