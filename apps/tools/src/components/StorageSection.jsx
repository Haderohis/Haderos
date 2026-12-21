import { useEffect, useState, useCallback } from 'react'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { migratePhotos, findUnusedPhotos, deletePhotos, serverPhotoUsage, isSupabasePhoto, moveServerPhotosToNextcloud } from '../lib/photos'

// Retiré de Paramètres le 2026-12-21 (« pour le moment », demande utilisateur). Gardé pour le remettre.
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

export default function StorageSection() {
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
