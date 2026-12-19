import tft from '../assets/logos/tft.png'
import lolColor from '../assets/logos/lol-color.png'
import valorant from '../assets/logos/valorant.png'

// Logos des jeux (fichiers fournis par l'utilisateur, détourés).
// TFT et Valorant : masques peints avec le dégradé aurore du site.
// LoL : logo gardé dans ses propres couleurs (or et turquoise), à la demande de l'utilisateur.
const LOGOS = {
  tft_master: { src: tft },
  lol_challenge: { src: lolColor, color: true },
  valorant_challenge: { src: valorant },
}

// Part de la pastille occupée par le logo : la même pour toutes les icônes d'objectif
// (PokeballIcon utilise la même valeur), pour qu'elles aient toutes la même taille.
export const ICON_SCALE = 0.5

export function GameLogo({ kind, size = 44 }) {
  const logo = LOGOS[kind]
  const inner = size * ICON_SCALE
  return (
    <div className="shrink-0 rounded-full bg-surface border border-line flex items-center justify-center" style={{ width: size, height: size }}>
      {logo.color ? (
        <img src={logo.src} alt="" aria-hidden="true" style={{ width: inner, height: inner, objectFit: 'contain' }} />
      ) : (
        <div
          aria-hidden="true"
          style={{
            width: inner, height: inner,
            background: 'linear-gradient(135deg, #7FD4F0, #F3A6C8 50%, #FF8A4C)',
            WebkitMaskImage: `url(${logo.src})`, maskImage: `url(${logo.src})`,
            WebkitMaskSize: 'contain', maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center', maskPosition: 'center',
          }}
        />
      )}
    </div>
  )
}
