import { supabase } from './supabase'
import { deletePhotos, storePhoto } from './photos'
import { PROFILE_COLS, fetchGlobalShares, fetchTabPartners, notify } from './globalShare'

// Objectif à deux : des jeux, et une photo des deux personnes dans chaque jeu.
// Tables, droits et tampon (qui a ajouté la photo) : supabase/duo_goal.sql

export const DUO_KIND = 'duo_games'
export const DUO_NAME = 'Play Together' // choisi par l'utilisateur le 2026-12-23
export const DUO_NAME_MAX = 60

const GAME_COLS = 'id, goal_id, name, photo, photo_by, photo_at, added_by, created_at'

/** Objectifs à deux où quelqu'un m'a ajouté ([] tant que le SQL n'est pas lancé). */
export async function fetchJoinedGoals(userId) {
  const { data } = await supabase.from('goals').select('*').eq('partner_id', userId).eq('archived', false).order('created_at')
  return data ?? []
}

export async function fetchDuoGames(goalIds) {
  const { data, error } = await supabase.from('duo_games').select(GAME_COLS).in('goal_id', goalIds).order('created_at')
  return { games: data ?? [], error }
}

/** Les deux personnes de l'objectif → { [id]: profil } */
export async function fetchDuoPeople(goal) {
  const ids = [goal.user_id, goal.partner_id].filter(Boolean)
  const { data } = await supabase.from('profiles').select(PROFILE_COLS).in('id', ids)
  return Object.fromEntries((data ?? []).map(p => [p.id, p]))
}

/** Personnes proposées d'office : celles avec qui on partage déjà quelque chose. */
export async function fetchSuggestedPartners(userId) {
  const [{ shares }, tabs] = await Promise.all([fetchGlobalShares(userId), fetchTabPartners(userId)])
  const all = [...shares.filter(s => s.status === 'accepted').map(s => s.person), ...tabs]
  return [...new Map(all.map(p => [p.id, p])).values()]
}

export const duoError = (error) =>
  ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error?.code)
    ? 'Lance d’abord supabase/duo_goal.sql dans Supabase.'
    : error?.message ?? 'Une erreur est survenue.'

export const notifyPartner = (partnerId, myName, title) =>
  notify(partnerId, 'duo_goal', `${myName} t’a ajouté à l’objectif « ${title} ». Retrouve-le dans Objectifs.`)

export async function addDuoGame(goalId, name) {
  const { data, error } = await supabase.from('duo_games').insert({ goal_id: goalId, name: name.trim() }).select(GAME_COLS).single()
  if (error) throw error
  return data
}

export async function renameDuoGame(id, name) {
  const { error } = await supabase.from('duo_games').update({ name: name.trim() }).eq('id', id)
  if (error) throw error
}

// Le fichier n'est effacé que s'il est à moi : l'autre personne garde le sien dans son onglet Photos.
const dropFile = (photo, by, userId) => (photo && by === userId ? deletePhotos([photo]).catch(() => {}) : null)

/** Ajoute ou remplace la photo d'un jeu → le jeu à jour, tampon compris. */
export async function setDuoPhoto(game, file, userId) {
  const photo = await storePhoto(file)
  const { data, error } = await supabase.from('duo_games').update({ photo }).eq('id', game.id).select(GAME_COLS).single()
  if (error) { await dropFile(photo, userId, userId); throw error }
  await dropFile(game.photo, game.photo_by, userId)
  return data
}

export async function removeDuoPhoto(game, userId) {
  const { data, error } = await supabase.from('duo_games').update({ photo: null }).eq('id', game.id).select(GAME_COLS).single()
  if (error) throw error
  await dropFile(game.photo, game.photo_by, userId)
  return data
}

export async function deleteDuoGame(game, userId) {
  const { error } = await supabase.from('duo_games').delete().eq('id', game.id)
  if (error) throw error
  await dropFile(game.photo, game.photo_by, userId)
}
