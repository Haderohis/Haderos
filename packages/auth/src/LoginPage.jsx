import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'
import { AuthShell, PasswordInput, inputCls, labelCls } from './AuthShell'

function passwordStrength(pwd) {
  let score = 0
  if (pwd.length >= 8) score++
  if (/[A-Z]/.test(pwd)) score++
  if (/[0-9]/.test(pwd)) score++
  return score
}

const STRENGTH_COLORS = ['#ef4444', '#f97316', '#22c55e']
const STRENGTH_LABELS = ['Faible', 'Moyen', 'Fort']

/**
 * Écran connexion + inscription commun à toutes les apps Haderos.
 * Un seul compte Supabase pour tools, party, etc.
 *
 * @param logo     élément React affiché au-dessus du titre
 * @param appName  nom affiché (ex. "HadeTools", "HadeParty")
 */
export function LoginPage({ logo, appName }) {
  const [mode, setMode] = useState('login')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [pseudo, setPseudo] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPwd, setRegPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [cgu, setCgu] = useState(false)

  const [error, setError] = useState(null)
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(false)

  const { signIn, signUp, resetPassword } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from?.pathname ?? '/'

  const strength = passwordStrength(regPwd)

  const switchMode = (m) => {
    setMode(m)
    setError(null)
    setInfo(null)
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { error } = await signIn(email, password)
    if (error) { setError(error.message); setLoading(false); return }
    navigate(from, { replace: true })
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    setError(null)
    if (regPwd !== confirmPwd) { setError('Les mots de passe ne correspondent pas.'); return }
    if (!cgu) { setError('Tu dois accepter les CGU.'); return }
    setLoading(true)
    const { error } = await signUp(regEmail, regPwd, { pseudo, firstName, lastName })
    if (error) { setError(error.message); setLoading(false); return }
    setInfo('Compte créé ! Vérifie ta boîte mail pour confirmer ton adresse.')
    setLoading(false)
  }

  const handleForgot = async () => {
    if (!email) { setError('Entre ton adresse email d\'abord.'); return }
    setLoading(true)
    const { error } = await resetPassword(email)
    if (error) { setError(error.message) } else { setInfo('Email de réinitialisation envoyé !') }
    setLoading(false)
  }

  return (
    <AuthShell
      logo={logo}
      appName={appName}
      subtitle={mode === 'login' ? 'Connexion à ton compte Haderos' : 'Création de ton compte Haderos'}
    >
      <div className="bg-white/75 backdrop-blur-md rounded-[20px] shadow-sm border border-white/60 p-6">
        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4" noValidate>
            <div>
              <label className={labelCls}>Adresse email</label>
              <input type="email" autoComplete="email" required className={inputCls} placeholder="alex@exemple.com" value={email} onChange={e => setEmail(e.target.value)} />
            </div>

            <div>
              <label className={labelCls}>Mot de passe</label>
              <PasswordInput autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
            </div>

            <div className="text-right">
              <button type="button" onClick={handleForgot} className="text-xs text-[#6c63ff] font-medium">Mot de passe oublié ?</button>
            </div>

            {error && <p className="text-xs text-red-600 bg-red-50 rounded-[8px] px-3 py-2">{error}</p>}
            {info && <p className="text-xs text-green-700 bg-green-50 rounded-[8px] px-3 py-2">{info}</p>}

            <button type="submit" disabled={loading} className="w-full h-12 bg-[#6c63ff] text-white font-semibold rounded-[12px] disabled:opacity-60 transition-opacity">
              {loading ? 'Connexion...' : 'Se connecter'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4" noValidate>
            <div>
              <label className={labelCls}>Pseudo</label>
              <input type="text" autoComplete="username" required className={inputCls} placeholder="Ton pseudo" value={pseudo} onChange={e => setPseudo(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Prénom</label>
                <input type="text" autoComplete="given-name" required className={inputCls} placeholder="Alex" value={firstName} onChange={e => setFirstName(e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Nom</label>
                <input type="text" autoComplete="family-name" required className={inputCls} placeholder="Martin" value={lastName} onChange={e => setLastName(e.target.value)} />
              </div>
            </div>

            <div>
              <label className={labelCls}>Adresse email</label>
              <input type="email" autoComplete="email" required className={inputCls} placeholder="ton@email.com" value={regEmail} onChange={e => setRegEmail(e.target.value)} />
            </div>

            <div>
              <label className={labelCls}>Mot de passe</label>
              <PasswordInput autoComplete="new-password" value={regPwd} onChange={e => setRegPwd(e.target.value)} />
              {regPwd.length > 0 && (
                <div className="mt-2">
                  <div className="flex gap-1 mb-1">
                    {[0, 1, 2].map(i => (
                      <div key={i} className="flex-1 h-1 rounded-full transition-colors" style={{ background: i < strength ? STRENGTH_COLORS[strength - 1] : '#e8e2f5' }} />
                    ))}
                  </div>
                  <p className="text-xs font-medium" style={{ color: strength > 0 ? STRENGTH_COLORS[strength - 1] : '#736694' }}>
                    Mot de passe {STRENGTH_LABELS[strength - 1] ?? 'trop court'} {strength === 3 ? '✓' : ''}
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className={labelCls}>Confirmer le mot de passe</label>
              <PasswordInput autoComplete="new-password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} />
            </div>

            <div className="flex items-center gap-2">
              <div
                onClick={() => setCgu(v => !v)}
                style={{
                  width: 20, height: 20, minWidth: 20, borderRadius: 5,
                  background: cgu ? '#6c63ff' : 'white',
                  border: cgu ? '2px solid #6c63ff' : '2px solid #c4b5fd',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.15s', flexShrink: 0, cursor: 'pointer',
                }}
              >
                {cgu && (
                  <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
                    <polyline points="1.5,5.5 4.5,8.5 9.5,2.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </div>
              <span onClick={() => setCgu(v => !v)} className="text-xs text-[#736694] leading-snug cursor-pointer select-none">
                J'accepte les{' '}
                <a href="/conditions/" target="_blank" rel="noopener" onClick={e => e.stopPropagation()} className="text-[#6c63ff] underline">conditions d'utilisation</a>
                {' '}et la{' '}
                <a href="/confidentialite/" target="_blank" rel="noopener" onClick={e => e.stopPropagation()} className="text-[#6c63ff] underline">politique de confidentialité</a>
              </span>
            </div>

            {error && <p className="text-xs text-red-600 bg-red-50 rounded-[8px] px-3 py-2">{error}</p>}
            {info && <p className="text-xs text-green-700 bg-green-50 rounded-[8px] px-3 py-2">{info}</p>}

            <button type="submit" disabled={loading} className="w-full h-12 bg-[#6c63ff] text-white font-semibold rounded-[12px] disabled:opacity-60 transition-opacity">
              {loading ? 'Création...' : 'Créer mon compte'}
            </button>
          </form>
        )}
      </div>

      <p className="mt-3 text-center text-xs text-[#736694]">
        Un seul compte pour toutes les apps Haderos.
      </p>

      <div className="mt-5 text-center">
        {mode === 'login' ? (
          <>
            <p className="text-sm text-[#736694] mb-3">Pas encore de compte ?</p>
            <button onClick={() => switchMode('register')} className="w-full h-12 border border-[#6c63ff] text-[#6c63ff] font-semibold rounded-[12px] bg-white/60 backdrop-blur-sm">
              S'inscrire
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-[#736694] mb-3">Déjà un compte Haderos ?</p>
            <button onClick={() => switchMode('login')} className="w-full h-12 border border-[#6c63ff] text-[#6c63ff] font-semibold rounded-[12px] bg-white/60 backdrop-blur-sm">
              Se connecter
            </button>
          </>
        )}
      </div>
    </AuthShell>
  )
}
