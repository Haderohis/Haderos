// Règles partagées par l'app et scripts/build-pokemon-artists.mjs (pas d'import : Node le lit tel quel)

// Le même artiste est parfois écrit de plusieurs façons dans TCGdex (« saino misaki » / « Saino Misaki »,
// « MikiTanaka » / « Miki Tanaka ») : on compare sans majuscules, espaces ni ponctuation.
const ALIASES = {
  bigmamatagawabigmamatagawa: 'bigmamatagawa',
  souchirougunjima: 'souichirougunjima',
  tokumiakabane: 'takumiakabane',
  natsumiyashida: 'natsumiyoshida',
  okawamatakatoshi: 'okayamatakatoshi',
  ryaueda: 'ryoueda',
}
export const artistKey = (name) => {
  const k = String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  return ALIASES[k] ?? k
}

export const setOf = (card) => card.id.replace(/-[^-]+$/, '')

// Pas de cartes du jeu mobile Pokémon TCG Pocket (A1, B2a, P-A…) : elles n'existent pas en vrai.
// En français et en anglais, toutes les vraies extensions s'écrivent en minuscules.
export const isPaperCard = (card, lang) => (lang === 'ja' ? !/^(P-[A-Z]|[AB]\d+[a-z]?)$/.test(setOf(card)) : !/^[A-Z]/.test(setOf(card)))
