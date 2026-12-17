import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useProfile, setCachedProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import AppHeader from '../components/AppHeader'
import { TextField } from '../components/FormFields'
import { useTheme, THEMES } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import { REQUIRED_TABS, OPTIONAL_TABS, useHiddenTabs } from '../lib/tabs'

export default function Settings() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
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

      <main className="pt-[92px] px-4 pb-8 flex flex-col gap-4">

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

        {/* Section Thème */}
        <div className={`bg-surface border backdrop-blur-md rounded-[24px] p-5 relative ${isCottagecore ? 'cc-border' : 'border-line'}`}>
          {isCottagecore && <>
            <LeafBig   width={28} rotate={-30} style={{ position:'absolute', left:0,    top:0,      zIndex:10, pointerEvents:'none', transform:'translate(-50%, -50%)' }} />
            <Flower    width={18} rotate={20}  style={{ position:'absolute', left:'40%',top:0,      zIndex:10, pointerEvents:'none', transform:'translateY(-50%)' }} />
            <LeafSmall width={14} rotate={-50} style={{ position:'absolute', right:0,   top:0,      zIndex:10, pointerEvents:'none', transform:'translate(50%, -50%)' }} />
            <Mushroom  width={24} rotate={15}  style={{ position:'absolute', left:0,    top:'40%',  zIndex:10, pointerEvents:'none', transform:'translateX(-50%)' }} />
            <LeafSmall width={14} rotate={-40} style={{ position:'absolute', left:0,    top:'65%',  zIndex:10, pointerEvents:'none', transform:'translateX(-50%)' }} />
            <Flower    width={18} rotate={-25} style={{ position:'absolute', right:0,   top:'35%',  zIndex:10, pointerEvents:'none', transform:'translateX(50%)' }} />
            <LeafSmall width={16} rotate={60}  style={{ position:'absolute', left:'42%',bottom:0,   zIndex:10, pointerEvents:'none', transform:'translateY(50%)' }} />
            <LeafBig   width={20} rotate={30}  style={{ position:'absolute', right:0,   top:'60%',  zIndex:10, pointerEvents:'none', transform:'translateX(50%)' }} />
            <Mushroom  width={18} rotate={-10} style={{ position:'absolute', right:0,   bottom:0,   zIndex:10, pointerEvents:'none', transform:'translate(50%, 50%)' }} />
          </>}
          <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em] mb-4">Thème</p>

          <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
            {THEMES.map(t => {
              const active = theme === t.id
              return (
                <div
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={`relative rounded-[12px] overflow-hidden cursor-pointer transition-all border-2 shrink-0 w-[110px] ${
                    active ? 'border-primary shadow-md' : 'border-transparent'
                  }`}
                >
                  {/* Preview */}
                  <div
                    className="h-[68px] flex flex-col justify-between p-2.5"
                    style={{ backgroundColor: t.dark ? '#0E0E10' : `rgb(${t.preview} / 0.1)` }}
                  >
                    <div className="flex items-center gap-1">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: `rgb(${t.preview})` }} />
                      <div className="h-1.5 rounded-full flex-1" style={{ backgroundColor: `rgb(${t.preview} / 0.3)` }} />
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="h-1.5 rounded-full w-3/4" style={{ backgroundColor: `rgb(${t.preview} / 0.25)` }} />
                      <div className="h-1.5 rounded-full w-1/2" style={{ backgroundColor: `rgb(${t.preview} / 0.15)` }} />
                    </div>
                    <div className="h-4 rounded-full flex items-center justify-center" style={t.dark ? { backgroundImage: 'linear-gradient(90deg, #7FD4F0, #B7A9F7, #F3A6C8, #FF8A4C)' } : { backgroundColor: `rgb(${t.preview})` }}>
                      <div className="w-6 h-1 rounded-full bg-white/60" />
                    </div>
                  </div>

                  {/* Label */}
                  <div className="px-2.5 py-1.5 flex items-center justify-between bg-elevated">
                    <span className="text-[12px] font-semibold" style={{ color: `rgb(${t.preview})` }}>
                      {t.label}
                    </span>
                    {active && (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" fill={`rgb(${t.preview})`} />
                        <path d="M8 12l3 3 5-5" stroke={t.dark ? "#000" : "white"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </main>
    </div>
  )
}

function TabsSection() {
  const { isHidden, toggle } = useHiddenTabs()
  const row = 'flex items-center justify-between gap-3 h-12'
  return (
    <div className="bg-surface border border-line rounded-[24px] p-5">
      <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em]">Onglets</p>
      <p className="text-[12px] text-muted mt-1 mb-2">Choisis les onglets du menu. Masquer Sport ou Objectifs retire aussi leur carte de l’accueil.</p>
      <div className="flex flex-col divide-y divide-line">
        {REQUIRED_TABS.map(t => (
          <div key={t.path} className={row}>
            <span className="text-[14px] font-medium text-dark">{t.label}</span>
            <span className="text-[12px] text-muted">Toujours affiché</span>
          </div>
        ))}
        {OPTIONAL_TABS.map(t => {
          const on = !isHidden(t.path)
          return (
            <button key={t.path} onClick={() => toggle(t.path)} className={`${row} w-full text-left`} role="switch" aria-checked={on} style={{ minHeight: 0 }}>
              <span className="min-w-0">
                <span className={`block text-[14px] font-medium ${on ? 'text-dark' : 'text-muted'}`}>{t.label}</span>
              </span>
              <span className={`w-12 h-7 shrink-0 rounded-full p-0.5 flex transition-colors ${on ? 'bg-aurora justify-end' : 'bg-elevated border border-line-strong justify-start'}`}>
                <span className="w-6 h-6 rounded-full bg-white" />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
