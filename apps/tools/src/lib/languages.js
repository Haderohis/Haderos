import { supabase } from './supabase'
import { pronounce, written } from './hangul'
import * as kana from './kana'
import KO from '../data/langues/ko.txt?raw'
import JA from '../data/langues/ja.txt?raw'

// Onglet Langues : un mot par jour. Format des listes (data/langues/<langue>.txt) : « # Thème », puis une
// ligne par mot : mot|sens|phrase|traduction. L'ordre du fichier est l'ordre d'apprentissage :
// ajouter des mots à la fin, en déplacer un changerait les mots déjà vus par tout le monde.
// `parts` (japonais) : texte découpé pour afficher la lecture au-dessus des kanjis.
function parse(raw, say, show, parts) {
  const out = []
  let theme = ''
  for (const line of raw.split(/\r?\n/).map(l => l.trim())) {
    if (!line) continue
    if (line.startsWith('#')) { theme = line.slice(1).trim(); continue }
    const [word, meaning, phrase, translation] = line.split('|')
    out.push({ theme, word: show(word), said: say(word), meaning, phrase: show(phrase), phraseSaid: say(phrase), translation, ...(parts && { wordParts: parts(word), phraseParts: parts(phrase) }) })
  }
  return out
}

let koWords = null
let jaWords = null
// Aide « Lire la prononciation », par langue : elle est écrite pour un lecteur français (hangul.js, kana.js)
const N_HEARD = ['an, in, on', 'le n s’entend : « ane », « ine », « one »']
const R_LIGHT = ['r', 'très léger, entre le r roulé et le l']
const H_BLOWN = ['h', 'soufflé, comme dans « hello »']
const KO_SOUNDS = [['o', 'ouvert, comme dans « porte »'], ['ô', 'fermé, comme dans « vélo »'], ['eu', 'comme dans « feu », lèvres étirées'], N_HEARD, R_LIGHT, H_BLOWN]
const JA_SOUNDS = [['â, ê, î, ô, oû', 'la même voyelle, tenue deux fois plus longtemps (ê = « é » long)'], ['k-k, t-t, p-p', 'un petit arrêt avant la consonne'], ['s', 'toujours comme dans « sac », jamais « z »'], N_HEARD, R_LIGHT, H_BLOWN]

// Une langue sans `words` est affichée « Bientôt »
export const LANGUAGES = [
  { id: 'ko', name: 'Coréen', native: '한국어', sign: '한', voice: 'ko-KR', sounds: KO_SOUNDS, words: () => (koWords ??= parse(KO, pronounce, written)) },
  { id: 'ja', name: 'Japonais', native: '日本語', sign: 'あ', voice: 'ja-JP', sounds: JA_SOUNDS, words: () => (jaWords ??= parse(JA, kana.pronounce, kana.written, kana.parts)) },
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
