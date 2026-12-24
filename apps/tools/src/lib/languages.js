import { supabase } from './supabase'
import { pronounce, written } from './hangul'
import KO from '../data/langues/ko.txt?raw'

// Onglet Langues : un mot par jour. Format des listes (data/langues/<langue>.txt) : « # Thème », puis une
// ligne par mot : mot|sens|phrase|traduction. L'ordre du fichier est l'ordre d'apprentissage :
// ajouter des mots à la fin, en déplacer un changerait les mots déjà vus par tout le monde.
function parse(raw, say, show) {
  const out = []
  let theme = ''
  for (const line of raw.split(/\r?\n/).map(l => l.trim())) {
    if (!line) continue
    if (line.startsWith('#')) { theme = line.slice(1).trim(); continue }
    const [word, meaning, phrase, translation] = line.split('|')
    out.push({ theme, word: show(word), said: say(word), meaning, phrase: show(phrase), phraseSaid: say(phrase), translation })
  }
  return out
}

let koWords = null
// Une langue sans `words` est affichée « Bientôt »
export const LANGUAGES = [
  { id: 'ko', name: 'Coréen', native: '한국어', sign: '한', voice: 'ko-KR', words: () => (koWords ??= parse(KO, pronounce, written)) },
  { id: 'ja', name: 'Japonais', native: '日本語', sign: 'あ' },
  { id: 'en', name: 'Anglais', native: 'English', sign: 'En' },
  { id: 'es', name: 'Espagnol', native: 'Español', sign: 'Ñ' },
]

const dayNumber = (date) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86400000)

/** Mots vus depuis le jour du début, le plus récent (celui d'aujourd'hui) en premier : [{ date, …mot }]. */
export function wordsSince(language, start, today) {
  const words = language.words()
  const first = dayNumber(start)
  const count = Math.max(0, dayNumber(today) - first) + 1
  return Array.from({ length: Math.min(count, words.length) }, (_, n) => {
    const day = count - 1 - n
    return { ...words[day % words.length], date: new Date((first + day) * 86400000).toISOString().slice(0, 10) } // liste finie : on recommence
  })
}

// Choix gardé dans le compte (user_metadata de Supabase, pas de table) : { current, start: { ko: 'AAAA-MM-JJ' } }.
// Tout ce qui est ici voyage dans le jeton de connexion : ne rien y mettre qui grossit avec le temps.
export const localChoice = (user) => user?.user_metadata?.languages ?? null

/** Choix à jour sur le serveur (fait sur un autre appareil il y a peu). */
export async function fetchChoice() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return localChoice(data.user)
}

/** Choisir une langue. Une langue déjà commencée reprend où elle en était. */
export async function chooseLanguage(id, today) {
  const old = await fetchChoice()
  const next = { current: id, start: { ...old?.start, [id]: old?.start?.[id] ?? today } }
  const { error } = await supabase.auth.updateUser({ data: { languages: next } })
  if (error) throw error
  return next
}
