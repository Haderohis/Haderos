import tft from '../assets/logos/tft.png'
import lol from '../assets/logos/lol.png'
import valorant from '../assets/logos/valorant.png'

// Logos des jeux (fichiers fournis par l'utilisateur, détourés en masques)
// peints avec le dégradé aurore du site, dans la pastille sombre des icônes.
const LOGOS = { tft_master: tft, lol_challenge: lol, valorant_challenge: valorant }

export function GameLogo({ kind, size = 44, scale = 0.56 }) {
  const src = LOGOS[kind]
  const mask = { WebkitMaskImage: `url(${src})`, maskImage: `url(${src})`, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' }
  return (
    <div className="shrink-0 rounded-full bg-surface border border-line flex items-center justify-center" style={{ width: size, height: size }}>
      <div aria-hidden="true" style={{ width: size * scale, height: size * scale, background: 'linear-gradient(135deg, #7FD4F0, #F3A6C8 50%, #FF8A4C)', ...mask }} />
    </div>
  )
}
