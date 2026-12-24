import { selon } from './palette'
import chromeLiquide from '../assets/chrome-liquide.jpg'
import luneNuages from '../assets/ciel/lune-nuages.webp'
import nuagesBas from '../assets/ciel/nuages-bas.webp'
import bassin from '../assets/koi/bassin.webp'
import bassinBas from '../assets/koi/bassin-bas.webp'

// Visuel des cartes, selon le thème. À poser avec la classe .fond (image de fond) ou .fond-img (<img>),
// et un voile de lisibilité marqué .voile (inutile sur l'aplat de « Ciel doré » et « Bassin de koï », donc masqué).
export const FOND = selon(chromeLiquide, luneNuages, bassin)      // états vides, Collection, Jeux
export const FOND_BAS = selon(chromeLiquide, nuagesBas, bassinBas)   // cartes déjà chargées : nuages bas seulement
