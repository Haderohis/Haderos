export default function PartyLogo({ size = 56 }) {
  return (
    <div className="bg-[#6c63ff] flex items-center justify-center shadow-lg" style={{ width: size, height: size, borderRadius: size / 4 }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <path d="M2 17l10 5 10-5" />
        <path d="M2 12l10 5 10-5" />
      </svg>
    </div>
  )
}
