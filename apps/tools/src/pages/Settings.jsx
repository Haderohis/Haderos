import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useProfile, setCachedProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import AppHeader from '../components/AppHeader'
import GlobalShareSection from '../components/GlobalShareSection'
import ThemeSection from '../components/ThemeSection'
import { NAV_ITEMS } from '../components/Drawer'
import { TextField } from '../components/FormFields'
import { useTheme } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import { REQUIRED_TABS, OPTIONAL_TABS, useHiddenTabs } from '../lib/tabs'

export default function Settings() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const { theme } = useTheme()
  const isCottagecore = theme === 'cottagecore'
  const profile = useProfile(user)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!loading && !user) navigate('/login')
  }, [user, loading])

  useEffect(() => {
    if (profile) {
      setFirstName(profile.first_name ?? '')
      setLastName(profile.last_name ?? '')
      setDisplayName(profile.display_name ?? '')
    }
  }, [profile])

  async function handleSaveProfile() {
    if (!user) return
    setSaving(true)
    const next = {
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      display_name: displayName.trim(),
    }
    const { error } = await supabase.from('profiles').upsert({ id: user.id, ...next }, { onConflict: 'id' })
    if (!error) setCachedProfile(user.id, next)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="relative min-h-dvh bg-base overflow-hidden">

      <div className="absolute -left-16 -top-4 w-72 h-72 rounded-full bg-[#c4b5fd] opacity-30 blur-3xl blob pointer-events-none" />
      <div className="absolute left-32 top-14 w-64 h-64 rounded-full bg-[#a5f3fc] opacity-25 blur-3xl blob pointer-events-none" />
      <div className="absolute -left-8 top-52 w-60 h-60 rounded-full bg-[#bbf7d0] opacity-20 blur-3xl blob pointer-events-none" />
      <div className="absolute left-40 top-[460px] w-64 h-64 rounded-full bg-[#fed7aa] opacity-25 blur-3xl blob pointer-events-none" />

      <AppHeader title="Paramètres" />

      <main className="pt-[92px] px-4 pb-8 flex flex-col gap-4 pc-wide pc:mx-auto pc:grid pc:grid-cols-2 pc:gap-4 pc:items-start">

        <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
        {/* Section Profil */}
        <div className={`bg-surface border backdrop-blur-md rounded-[24px] p-5 relative ${isCottagecore ? 'cc-border' : 'border-line'}`}>
          {isCottagecore && <>
            <LeafBig   width={26} rotate={-40} style={{ position:'absolute', left:0,    top:0,     zIndex:10, pointerEvents:'none', transform:'translate(-50%, -50%)' }} />
            <Flower    width={16} rotate={15}  style={{ position:'absolute', left:'50%',top:0,     zIndex:10, pointerEvents:'none', transform:'translateY(-50%)' }} />
            <Mushroom  width={20} rotate={10}  style={{ position:'absolute', right:0,   top:0,     zIndex:10, pointerEvents:'none', transform:'translate(50%, -50%)' }} />
            <LeafSmall width={14} rotate={50}  style={{ position:'absolute', left:0,    top:'50%', zIndex:10, pointerEvents:'none', transform:'translateX(-50%)' }} />
            <LeafSmall width={14} rotate={-35} style={{ position:'absolute', right:0,   top:'45%', zIndex:10, pointerEvents:'none', transform:'translateX(50%)' }} />
            <Flower    width={16} rotate={-20} style={{ position:'absolute', left:'30%',bottom:0,  zIndex:10, pointerEvents:'none', transform:'translateY(50%)' }} />
            <LeafBig   width={22} rotate={25}  style={{ position:'absolute', right:0,   bottom:0,  zIndex:10, pointerEvents:'none', transform:'translate(50%, 50%)' }} />
          </>}
          <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em] mb-4">Profil</p>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="Prénom"
                value={firstName}
                onChange={e => setFirstName(e.target.value)}
                placeholder="Prénom"
              />
              <TextField
                label="Nom"
                value={lastName}
                onChange={e => setLastName(e.target.value)}
                placeholder="Nom"
              />
            </div>
            <TextField
              label="Pseudo"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="Pseudo affiché"
            />
            <button
              onClick={handleSaveProfile}
              disabled={saving}
              className="mt-1 h-12 bg-primary text-on-primary font-semibold rounded-full text-[14px] disabled:opacity-60 transition-opacity"
            >
              {saved ? 'Enregistré ✓' : saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
        </div>

        {/* Section Onglets : afficher / masquer (Accueil et Calendrier obligatoires) */}
        <TabsSection />

        </div>

        <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
        {/* Choix du thème : Liquid Chrome (défaut) ou Ciel doré */}
        <ThemeSection />

        {/* Partage global : agenda + collection + mot du jour */}
        <GlobalShareSection user={user} />
        </div>

        <p className="pc-full text-[12px] text-muted text-center">
          <a href="/confidentialite/" target="_blank" rel="noopener" className="underline">Confidentialité</a>
          {' · '}
          <a href="/conditions/" target="_blank" rel="noopener" className="underline">Conditions d’utilisation</a>
        </p>
      </main>
    </div>
  )
}

// Grille compacte d'icônes : allumée = affichée dans le menu, éteinte = masquée.
function TabsSection() {
  const { isHidden, toggle } = useHiddenTabs()
  const [failed, setFailed] = useState(false)
  const change = async (path) => { setFailed(false); setFailed(!(await toggle(path))) }
  const icon = (path, on) => NAV_ITEMS.find(n => n.path === path)?.icon(on)
  const tile = 'relative h-[62px] rounded-[16px] border flex flex-col items-center justify-center gap-1 transition-colors'
  return (
    <div className="bg-surface border border-line rounded-[24px] p-5">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em]">Onglets</p>
        <p className="text-[12px] text-muted">Touche pour afficher ou masquer</p>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {REQUIRED_TABS.map(t => (
          <div key={t.path} className={`${tile} bg-soft border-line`} title="Toujours affiché">
            {icon(t.path, true)}
            <span className="text-[11px] font-medium text-dark">{t.label}</span>
            <svg aria-label="Toujours affiché" className="absolute top-1.5 right-1.5" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </div>
        ))}
        {OPTIONAL_TABS.map(t => {
          const on = !isHidden(t.path)
          return (
            <button key={t.path} onClick={() => change(t.path)} role="switch" aria-checked={on}
              className={`${tile} ${on ? 'bg-soft border-line-strong' : 'border-dashed border-line opacity-45'}`}>
              {icon(t.path, on)}
              <span className={`text-[11px] font-medium ${on ? 'text-dark' : 'text-muted'}`}>{t.label}</span>
              {on && <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-aurora" />}
            </button>
          )
        })}
      </div>
      {failed && <p role="alert" className="text-[12px] text-muted mt-3">Pas enregistré. Vérifie ta connexion et réessaie.</p>}
    </div>
  )
}
