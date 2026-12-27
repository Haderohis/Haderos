import { supabase } from './supabase'
import { deletePhotos, storePhoto } from './photos'
import { PROFILE_COLS, notify, personFirstName } from './globalShare'

// Objectif à deux : des jeux, et une photo des deux personnes dans chaque jeu.
// Tables, droits et tampon (qui a ajouté la photo) : supabase/duo_goal.sql et duo_photos.sql

export const DUO_KIND = 'duo_games'
export const DUO_NAME = 'Play Together' // choisi par l'utilisateur le 2026-12-23
export const DUO_NAME_MAX = 60

const GAME_COLS = 'id, goal_id, name, photo, photo_by, photo_at, added_by, created_at'

/** Objectifs à deux où quelqu'un m'a ajouté ([] tant que le SQL n'est pas lancé). */
export async function fetchJoinedGoals(userId) {
  const { data } = await supabase.from('goals').select('*').eq('partner_id', userId).eq('archived', false).order('created_at')
  return data ?? []
}

/** L'autre personne d'un objectif à deux (null si elle l'a quitté). */
export const partnerIdOf = (goal, userId) => (goal.user_id === userId ? goal.partner_id : goal.user_id)

/** Ajoute à chaque objectif à deux le profil de l'autre personne (`goal.partner`) : il peut y en avoir un par personne. */
export async function withPartners(goals, userId) {
  const ids = [...new Set(goals.filter(g => g.kind === DUO_KIND).map(g => partnerIdOf(g, userId)).filter(Boolean))]
  if (!ids.length) return goals
  const { data } = await supabase.from('profiles').select(PROFILE_COLS).in('id', ids)
  const people = Object.fromEntries((data ?? []).map(p => [p.id, p]))
  return goals.map(g => (g.kind === DUO_KIND ? { ...g, partner: people[partnerIdOf(g, userId)] ?? null } : g))
}

/** Un album par personne : texte d'erreur s'il y en a déjà un avec elle, créé par l'un ou par l'autre. */
export const duoTaken = (goals, person, userId) =>
  (goals ?? []).some(g => g.kind === DUO_KIND && partnerIdOf(g, userId) === person.id)
    ? `Tu as déjà un ${DUO_NAME} avec ${personFirstName(person)}.`
    : null

// Photos d'un jeu : table duo_photos (supabase/duo_photos.sql). Avant ce SQL, un jeu n'avait qu'une photo,
// dans duo_games.photo : elle est encore lue (id null), et reste possible tant que la table manque.
const NO_PHOTOS_TABLE = ['PGRST200', 'PGRST205', '42P01']
const PHOTO_COLS = 'id, photo, photo_by, photo_at'
const byDate = (a, b) => (new Date(a.photo_at) - new Date(b.photo_at))
const withPhotos = ({ photo, photo_by, photo_at, duo_photos, ...game }) => ({
  ...game,
  photos: [...(photo ? [{ id: null, photo, photo_by, photo_at }] : []), ...(duo_photos ?? [])]
    .sort(byDate),
})

/** Jeux des objectifs, chacun avec ses photos ({ id, photo, photo_by, photo_at }), de la plus ancienne à la plus récente. */
export async function fetchDuoGames(goalIds) {
  const read = (cols) => supabase.from('duo_games').select(cols).in('goal_id', goalIds).order('created_at')
  let r = await read(`${GAME_COLS}, duo_photos(${PHOTO_COLS})`)
  if (r.error && NO_PHOTOS_TABLE.includes(r.error.code)) r = await read(GAME_COLS)
  return { games: (r.data ?? []).map(withPhotos), error: r.error }
}

/** Les deux personnes de l'objectif → { [id]: profil } */
export async function fetchDuoPeople(goal) {
  const ids = [goal.user_id, goal.partner_id].filter(Boolean)
  const { data } = await supabase.from('profiles').select(PROFILE_COLS).in('id', ids)
  return Object.fromEntries((data ?? []).map(p => [p.id, p]))
}

/** Mes objectifs à deux en cours (créés ou rejoints), pour ne pas en faire deux avec la même personne. */
export async function fetchDuoGoals() {
  const { data } = await supabase.from('goals').select('id, kind, user_id, partner_id').eq('kind', DUO_KIND).eq('archived', false)
  return data ?? []
}

export const duoError = (error) =>
  ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error?.code)
    ? 'Lance d’abord supabase/duo_goal.sql dans Supabase.'
    : error?.code === '23505'
      ? /goals_one_per_kind/.test(error.message)
        ? `Pour créer un autre ${DUO_NAME}, lance d’abord supabase/duo_plusieurs.sql dans Supabase.`
        : `Tu as déjà un ${DUO_NAME} avec cette personne.`
    : error?.message ?? 'Une erreur est survenue.'

export const notifyPartner = (partnerId, myName, title) =>
  notify(partnerId, 'duo_goal', `${myName} t’a ajouté à l’objectif « ${title} ». Retrouve-le dans Objectifs.`)

export async function addDuoGame(goalId, name) {
  const { data, error } = await supabase.from('duo_games').insert({ goal_id: goalId, name: name.trim() }).select(GAME_COLS).single()
  if (error) throw error
  return withPhotos(data)
}

export async function renameDuoGame(id, name) {
  const { error } = await supabase.from('duo_games').update({ name: name.trim() }).eq('id', id)
  if (error) throw error
}

// Le fichier n'est effacé que s'il est à moi : l'autre personne garde le sien dans son onglet Photos.
const dropFiles = (photos, userId) => {
  const mine = photos.filter(p => p.photo_by === userId).map(p => p.photo)
  return mine.length ? deletePhotos(mine).catch(() => {}) : null
}

/** Ajoute une photo à un jeu → le jeu à jour, tampon compris. */
export async function addDuoPhoto(game, file, userId) {
  const photo = await storePhoto(file)
  let { data, error } = await supabase.from('duo_photos').insert({ game_id: game.id, photo }).select(PHOTO_COLS).single()
  if (error && NO_PHOTOS_TABLE.includes(error.code)) {
    if (game.photos.length) error = { message: 'Pour mettre plusieurs photos par jeu, lance d’abord supabase/duo_photos.sql dans Supabase.' }
    else {
      const r = await supabase.from('duo_games').update({ photo }).eq('id', game.id).select(GAME_COLS).single()
      error = r.error
      if (!error) data = withPhotos(r.data).photos[0]
    }
  }
  if (error) { await dropFiles([{ photo, photo_by: userId }], userId); throw error }
  return { ...game, photos: [...game.photos, data] }
}

/** Change la date d'une photo (day = « AAAA-MM-JJ », l'heure est gardée) → le jeu à jour, photos dans l'ordre des dates. */
export async function setDuoPhotoDate(game, item, day) {
  const at = new Date(item.photo_at)
  const [y, m, d] = day.split('-').map(Number)
  at.setFullYear(y, m - 1, d)
  const photo_at = new Date(Math.min(at, Date.now())).toISOString()
  const tooOld = { message: 'Pour changer la date, relance d’abord supabase/duo_photos.sql dans Supabase.' }
  if (!item.id) throw tooOld
  const { data, error } = await supabase.from('duo_photos').update({ photo_at }).eq('id', item.id).select(PHOTO_COLS).single()
  if (error) throw error
  if (+new Date(data.photo_at) !== +new Date(photo_at)) throw tooOld // l'ancien SQL remet la date d'origine
  return { ...game, photos: game.photos.map(p => (p === item ? data : p)).sort(byDate) }
}

export async function removeDuoPhoto(game, item, userId) {
  const { error } = item.id
    ? await supabase.from('duo_photos').delete().eq('id', item.id)
    : await supabase.from('duo_games').update({ photo: null }).eq('id', game.id)
  if (error) throw error
  await dropFiles([item], userId)
  return { ...game, photos: game.photos.filter(p => p !== item) }
}

export async function deleteDuoGame(game, userId) {
  const { error } = await supabase.from('duo_games').delete().eq('id', game.id)
  if (error) throw error
  await dropFiles(game.photos, userId)
}
