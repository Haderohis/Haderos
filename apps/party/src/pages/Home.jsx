import { Link } from 'react-router-dom'
import { useAuth } from '@haderos/auth'
import PartyLogo from '../components/PartyLogo'

export default function Home() {
  const { user, loading, signOut } = useAuth()

  return (
    <div className="min-h-screen bg-[#f6f4f9] flex flex-col items-center justify-center px-6 relative overflow-hidden">
      <div className="absolute top-[-80px] left-[-60px] w-72 h-72 rounded-full bg-[#6c63ff] blur-3xl opacity-20 pointer-events-none" />
      <div className="absolute bottom-[-60px] right-[-60px] w-72 h-72 rounded-full bg-yellow-300 blur-3xl opacity-15 pointer-events-none" />

      <div className="z-10 flex flex-col items-center text-center">
        <div className="mb-5"><PartyLogo size={64} /></div>
        <h1 className="text-4xl font-bold text-[#211738] tracking-tight">HadeParty</h1>
        <p className="text-[#736694] mt-2 text-base">Gestion d'événements — en construction.</p>

        {!loading && (
          user ? (
            <div className="mt-6 flex flex-col items-center gap-3">
              <p className="text-sm text-[#211738]">Connecté en tant que <span className="font-semibold">{user.email}</span></p>
              <button onClick={signOut} className="h-10 px-5 border border-[#6c63ff] text-[#6c63ff] font-semibold rounded-[12px] bg-white/60">
                Se déconnecter
              </button>
            </div>
          ) : (
            <Link to="/login" className="mt-6 h-12 px-6 inline-flex items-center bg-[#6c63ff] text-white font-semibold rounded-[12px]">
              Se connecter
            </Link>
          )
        )}

        <a href="/" className="mt-8 text-sm text-[#6c63ff] font-medium">← Retour à l'accueil</a>
      </div>
    </div>
  )
}
