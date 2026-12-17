import { useSyncExternalStore } from 'react'
import { supabase, appUrl } from './supabase'

// Session partagée par tous les composants (un seul abonnement à Supabase pour toute l'app).
// Avant, chaque useAuth() relisait la session et démarrait en « chargement » : spinner à chaque
// changement de page, et un nouvel objet `user` à chaque événement d'auth (session initiale,
// rafraîchissement du jeton toutes les heures…) qui relançait toutes les requêtes des pages.
// Ici, `user` garde la même référence tant que l'utilisateur ne change pas vraiment.
let state = { session: undefined, user: null, loading: true }
const listeners = new Set()
let started = false

function sameUser(a, b) {
  if (a === b) return true
  if (!a || !b || a.id !== b.id) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

function setSession(session) {
  const nextUser = session?.user ?? null
  const user = sameUser(state.user, nextUser) ? state.user : nextUser
  if (!state.loading && state.session === session && state.user === user) return
  state = { session, user, loading: false }
  listeners.forEach((l) => l())
}

function start() {
  if (started) return
  started = true
  supabase.auth.getSession().then(({ data: { session } }) => setSession(session))
  supabase.auth.onAuthStateChange((_event, session) => setSession(session))
}

function subscribe(listener) {
  start()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const getSnapshot = () => state

const signIn = async (email, password) => {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  return { data, error }
}

const signUp = async (email, password, { pseudo, firstName, lastName }) => {
  // emailRedirectTo : le lien de confirmation ramène sur l'app où l'on s'est inscrit
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: appUrl() + '/' },
  })
  if (error) return { data, error }
  if (data.user) {
    await supabase.from('profiles').upsert({
      id: data.user.id,
      display_name: pseudo,
      first_name: firstName,
      last_name: lastName,
    })
  }
  return { data, error: null }
}

const resetPassword = async (email) => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: appUrl() + '/reset-password',
  })
  return { error }
}

const signOut = async () => {
  const { error } = await supabase.auth.signOut()
  return { error }
}

export function useAuth() {
  const { session, user, loading } = useSyncExternalStore(subscribe, getSnapshot)
  return { session, user, loading, signIn, signUp, resetPassword, signOut }
}
