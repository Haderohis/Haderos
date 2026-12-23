import { ETOILES, RAYONS, OMBRE_SOLEIL } from '../lib/cielTraces'
import arriere from '../assets/ciel/arriere.webp'
import devant from '../assets/ciel/devant.webp'
import banc from '../assets/ciel/banc.webp'

// Encart de l'accueil dans le thème « Ciel doré » (à la place du shader) : fond uni, soleil qui tourne
// lentement, nuages qui dérivent de quelques pixels. Scène de 720 × 210 calée à droite et jamais agrandie :
// le trait reste net sur téléphone comme sur grand écran. Rien ne bouge si les animations sont réduites.
export default function CielHero() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-base" aria-hidden="true">
      <div className="absolute right-0 bottom-0 w-[720px] h-[210px]">
        <svg className="absolute inset-0" width="720" height="210" viewBox="0 0 720 210" fill="#F2C078"><path d={ETOILES} /></svg>
        <svg className="ciel-soleil absolute" style={{ left: 478, top: -4 }} width="200" height="200" viewBox="0 0 200 200" fill="#F2C078"><path d={RAYONS} /></svg>
        <svg className="absolute" style={{ left: 478, top: -4 }} width="200" height="200" viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="21" fill="#F4C27C" />
          <path d={OMBRE_SOLEIL} fill="none" stroke="#6B4420" strokeWidth=".55" />
        </svg>
        <img src={arriere} alt="" width="212" height="170" className="ciel-lent absolute max-w-none" style={{ right: -12, bottom: 0 }} />
        <img src={banc} alt="" width="720" height="92" className="absolute max-w-none" style={{ right: 0, bottom: -18 }} />
        <img src={devant} alt="" width="124" height="122" className="ciel-vite absolute max-w-none" style={{ right: -30, bottom: -8 }} />
      </div>
    </div>
  )
}
