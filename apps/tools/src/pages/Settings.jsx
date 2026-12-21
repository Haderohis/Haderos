import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useProfile, setCachedProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import AppHeader from '../components/AppHeader'
import PushCheck from '../components/PushCheck'
import { TextField } from '../components/FormFields'
import { useTheme, THEMES } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import { REQUIRED_TABS, OPTIONAL_TABS, useHiddenTabs } from '../lib/tabs'
import { migratePhotos, findUnusedPhotos, deletePhotos, serverPhotoUsage, isSupabasePhoto, moveServerPhotosToNextcloud } from '../lib/photos'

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

        {/* Section Stockage : place utilisée (base + fichiers) et déplacement des photos */}
        <PushCheck />

        <StorageSection />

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

// ─── Stockage ───────────────────────────────────────────────────────────────
// Limites de l'offre gratuite Supabase : base 500 Mo, fichiers 1 Go (à changer si l'offre change).
const FILES_LIMIT = 1024 * 1024 * 1024
const DB_LIMIT = 500 * 1024 * 1024
const fmtBytes = (b) => b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2).replace('.', ',')} Go` : b >= 1024 ** 2 ? `${(b / 1024 ** 2).toFixed(1).replace('.', ',')} Mo` : `${Math.max(0, Math.round(b / 1024))} Ko`

function Gauge({ label, used, limit, detail }) {
  const pct = Math.min(100, (used / limit) * 100)
  const warn = pct >= 80
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-medium text-dark">{label}</span>
        <span className="text-[12px] text-muted"><span className="text-dark font-semibold">{fmtBytes(used)}</span> / {fmtBytes(limit)}</span>
      </div>
      <div className="h-2 rounded-full bg-elevated overflow-hidden">
        <div className={`h-full rounded-full ${warn ? '' : 'bg-aurora'}`} style={{ width: `${Math.max(pct, 1.5)}%`, ...(warn ? { background: '#FF6B5E' } : {}) }} />
      </div>
      {detail && <span className="text-[12px] text-muted">{detail}</span>}
    </div>
  )
}

function StorageSection() {
  const { user } = useAuth()
  const [usage, setUsage] = useState(null)
  const [state, setState] = useState('loading') // loading | ok | missing
  const [moving, setMoving] = useState(null) // { done, total }
  const [unused, setUnused] = useState(null) // [{ ref, size }]
  const [server, setServer] = useState(undefined) // { files, bytes } | null (serveur injoignable)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('app_storage_usage')
    if (error) { setState('missing'); return }
    setUsage(data); setState('ok')
    serverPhotoUsage().then(setServer)
    if (user) findUnusedPhotos(user.id).then(setUnused).catch(() => setUnused(null))
  }, [user])
  useEffect(() => { load() }, [load])

  const move = async () => {
    setMsg(''); setMoving({ done: 0, total: 0 })
    try {
      const n = await migratePhotos(user.id, (done, total) => setMoving({ done, total }))
      setMsg(n ? `${n} photo${n > 1 ? 's' : ''} déplacée${n > 1 ? 's' : ''} ${server?.nextcloud ? 'dans Nextcloud' : 'sur le serveur'}.` : 'Aucune photo à déplacer.')
    } catch (e) {
      setMsg('Déplacement interrompu : ' + (e.message ?? 'erreur') + '. Relance-le, il reprend où il s’est arrêté.')
    }
    setMoving(null); load()
  }

  const toNextcloud = async () => {
    setMsg(''); setMoving({ done: 0, total: server.local_count })
    try {
      const n = await moveServerPhotosToNextcloud(done => setMoving({ done, total: server.local_count }))
      setMsg(`${n} photo${n > 1 ? 's' : ''} déplacée${n > 1 ? 's' : ''} dans Nextcloud.`)
    } catch (e) {
      setMsg('Déplacement interrompu : ' + (e.message ?? 'erreur') + '. Relance-le, il reprend où il s’est arrêté.')
    }
    setMoving(null); load()
  }

  const clean = async () => {
    setMsg('')
    await deletePhotos(unused.map(u => u.ref))
    setMsg(`${unused.length} photo${unused.length > 1 ? 's' : ''} inutilisée${unused.length > 1 ? 's' : ''} supprimée${unused.length > 1 ? 's' : ''}.`)
    setUnused([]); load()
  }

  // Mes fichiers Supabase encore utilisés (= pas dans la liste des inutilisées) → à déplacer
  const unusedSb = (unused ?? []).filter(u => isSupabasePhoto(u.ref)).reduce((n, u) => n + u.size, 0)
  const hasSupabasePhotos = (usage?.my_photos_bytes ?? 0) > unusedSb

  return (
    <div className="bg-surface border border-line rounded-[24px] p-5 flex flex-col gap-4">
      <div>
        <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em]">Stockage</p>
        <p className="text-[12px] text-muted mt-1">Les photos vont dans ton Nextcloud (relié dans l’onglet Photos), sinon sur le serveur du site. Le reste est sur l’offre gratuite Supabase, partagée par tous les comptes.</p>
      </div>
      {state === 'loading' && <div className="h-[88px] rounded-[16px] bg-elevated animate-pulse" />}
      {state === 'missing' && (
        <p className="text-[13px] text-muted">Lance <span className="text-dark font-semibold">supabase/photos_storage.sql</span> dans Supabase (SQL Editor) pour activer la jauge et le stockage des photos.</p>
      )}
      {state === 'ok' && usage && (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] font-semibold text-dark">{server?.nextcloud ? 'Mes photos (Nextcloud)' : 'Mes photos sur le serveur'}</span>
              <span className="text-[12px] text-muted"><span className="text-dark font-semibold">{server ? fmtBytes(server.bytes) : '—'}</span> · illimité</span>
            </div>
            <span className="text-[12px] text-muted">
              {server === undefined ? 'Chargement…' : server === null ? 'Serveur injoignable pour le moment : les nouvelles photos vont dans Supabase en attendant.'
                : `${server.files.length} photo${server.files.length > 1 ? 's' : ''}${server.nextcloud ? ` · dossier Photos-site de Nextcloud${server.local_count ? `, dont ${server.local_count} encore sur le serveur` : ''}` : ' · relie Nextcloud dans l’onglet Photos pour les y ranger'}.`}
            </span>
          </div>
          <Gauge label="Base de données" used={usage.db_bytes} limit={DB_LIMIT}
            detail={usage.inline_count > 0 ? `Dont ${fmtBytes(usage.inline_bytes)} pour ${usage.inline_count} de tes photos encore dans la base.` : 'Textes, événements, séances… (plus aucune de tes photos).'} />
          <Gauge label="Fichiers Supabase" used={usage.files_bytes} limit={FILES_LIMIT}
            detail={`Billets des vols ${fmtBytes(usage.docs_bytes)}${usage.photos_bytes ? ` · anciennes photos ${fmtBytes(usage.photos_bytes)}` : ''}`} />
          {server && (usage.inline_count > 0 || hasSupabasePhotos) && (
            <button onClick={move} disabled={!!moving}
              className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-60">
              {moving ? `Déplacement… ${moving.done} / ${moving.total}` : `Déplacer mes anciennes photos ${server.nextcloud ? 'dans Nextcloud' : 'sur le serveur'}`}
            </button>
          )}
          {server?.nextcloud && server.local_count > 0 && (
            <button onClick={toNextcloud} disabled={!!moving}
              className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-60">
              {moving ? `Déplacement… ${moving.done} / ${moving.total}` : `Déplacer ${server.local_count} photo${server.local_count > 1 ? 's' : ''} du serveur vers Nextcloud`}
            </button>
          )}
          {unused?.length > 0 && (
            <button onClick={clean} className="h-11 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark">
              Supprimer {unused.length} photo{unused.length > 1 ? 's' : ''} inutilisée{unused.length > 1 ? 's' : ''} ({fmtBytes(unused.reduce((n, u) => n + u.size, 0))})
            </button>
          )}
        </>
      )}
      {msg && <p className="text-[12px] text-muted">{msg}</p>}
    </div>
  )
}
