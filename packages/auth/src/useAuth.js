import { useState, useEffect } from 'react'
import { supabase, appUrl } from './supabase'

export function useAuth() {
  const [session, setSession] = useState(undefined)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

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

  return {
    session,
    user: session?.user ?? null,
    loading,
    signIn,
    signUp,
    resetPassword,
    signOut,
  }
}
