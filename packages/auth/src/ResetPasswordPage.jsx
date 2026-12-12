import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from './supabase'
import { AuthShell, PasswordInput, labelCls } from './AuthShell'

/** Écran "nouveau mot de passe" (cible du lien reçu par email). */
export function ResetPasswordPage({ logo, appName }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    if (password !== confirm) { setError('Les mots de passe ne correspondent pas.'); return }
    if (password.length < 6) { setError('Le mot de passe doit faire au moins 6 caractères.'); return }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) { setError(error.message); setLoading(false); return }
    navigate('/login', { replace: true })
  }

  return (
    <AuthShell logo={logo} appName={appName} subtitle="Nouveau mot de passe">
      <div className="bg-white/75 backdrop-blur-md rounded-[20px] shadow-sm border border-white/60 p-6">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label className={labelCls}>Nouveau mot de passe</label>
            <PasswordInput autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>

          <div>
            <label className={labelCls}>Confirmer le mot de passe</label>
            <PasswordInput autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
          </div>

          {error && <p className="text-xs text-red-600 bg-red-50 rounded-[8px] px-3 py-2">{error}</p>}

          <button type="submit" disabled={loading} className="w-full h-12 bg-[#6c63ff] text-white font-semibold rounded-[12px] disabled:opacity-60 transition-opacity">
            {loading ? 'Enregistrement...' : 'Réinitialiser le mot de passe'}
          </button>
        </form>
      </div>

      <div className="mt-5 text-center">
        <button onClick={() => navigate('/login')} className="text-sm text-[#736694]">
          ← Retour à la connexion
        </button>
      </div>
    </AuthShell>
  )
}
