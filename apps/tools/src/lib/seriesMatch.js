// Reconnaître une série déjà présente dans la collection, pour ne pas l'ajouter deux fois.

// Série absente de MyAnimeList : identifiant AniList décalé, hors de la plage des vrais mal_id
export const NO_MAL_OFFSET = 1_000_000_000

/** Titre sans accents, majuscules ni ponctuation. */
export const plain = s => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

// Identifiant d'une série créée à la main, tiré de son titre
export const titleId = (str) => {
  let h = 0
  for (let i = 0; i < str.length; i++) { h = Math.imul(31, h) + str.charCodeAt(i) | 0 }
  return Math.abs(h) || 1
}

// L'identifiant vient-il du catalogue de mangas (et pas d'un titre tapé à la main) ?
const fromCatalog = ({ mal_id: id, title }) =>
  (id < 1_000_000 || (id >= NO_MAL_OFFSET && id < NO_MAL_OFFSET + 1_000_000)) && id !== titleId(title ?? '')

/**
 * La série de `known` qui est la même que `series`, ou undefined.
 * Même identifiant, ou même nom (`names` : tous les noms connus, français, anglais, japonais).
 * Deux fiches différentes du catalogue peuvent porter le même nom (un manga et son roman) : ce ne sont pas des doublons,
 * sauf si la personne a tapé ce nom elle-même (`renamed`).
 */
export function findSame(known, series) {
  const byId = known.find(k => k.mal_id === series.mal_id)
  if (byId) return byId
  const names = new Set([series.title, ...(series.names ?? [])].map(plain).filter(Boolean))
  const listed = !series.renamed && (series.novel || fromCatalog(series))
  return known.find(k => names.has(plain(k.title)) && !(listed && fromCatalog(k)))
}
