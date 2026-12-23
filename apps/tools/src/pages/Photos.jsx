import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import ContentSwap from '../components/ContentSwap'
import Pill from '../components/Pill'
import AppHeader from '../components/AppHeader'
import EmptyState from '../components/EmptyState'
import { TextField } from '../components/FormFields'
import { NOMIN } from '../components/TravelParts'
import { PhotoViewer, SharePicker } from './Timeline'
import { forget, keep, recall, useRemembered } from '../lib/remember'
import { ncStatus, ncSetup, ncReset, ncList, ncUpload, ncDelete, ncQuota, ncShare, ncShared, ncUnshare } from '../lib/nextcloud'
import BottomSheet from '../components/BottomSheet'
import { displayName } from '../components/TravelParts'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { takenEpoch } from '../lib/photoMeta'
import { AURORE, teinte } from '../lib/palette'

// Photos (onglet à part du menu). Tous les comptes : chacun son dossier dans le Nextcloud du propriétaire,
// partage photo par photo (« Partagées avec moi »). : les photos du Nextcloud de l'utilisateur (offre o2switch),
// limitées au dossier « Photos-site » et aux fichiers dont il est propriétaire (filtré côté serveur),
// parcourues dossier par dossier, en grille. Ajout de photos dans le dossier ouvert.
// Connexion : adresse + identifiant + mot de passe d'application, gardés sur le serveur (server/api/nextcloud.php).

const PATH_KEY = 'photos_site_path'
const PAGE = 240

// Photo ajoutée depuis l'app (Timeline, Voyage) : « <id du compte>_<uuid>.jpg » → référence « hd:<id>/<uuid>.jpg »
const APP_NAME = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_([0-9a-f-]{36}\.(?:jpg|png|webp))$/
const appRef = (name) => { const m = name.match(APP_NAME); return m ? `hd:${m[1]}/${m[2]}` : null }

// Où sont utilisées ces photos de l'app → { ref: [{ kind: 'timeline'|'trip'|'item', id, title, photos? }] }
async function findUses(refs) {
  const uses = {}
  const add = (ref, u) => { (uses[ref] ??= []).push(u) }
  for (let i = 0; i < refs.length; i += 80) {
    const chunk = refs.slice(i, i + 80)
    const [tl, tr, it, duo] = await Promise.all([
      supabase.from('timeline_moments').select('id, title, photo').in('photo', chunk),
      supabase.from('trips').select('id, title, cover').in('cover', chunk),
      supabase.from('trip_items').select('id, title, photos').overlaps('photos', chunk),
      supabase.from('duo_games').select('id, name, photo').in('photo', chunk),
    ])
    for (const r of tl.data ?? []) add(r.photo, { kind: 'timeline', id: r.id, title: r.title })
    for (const r of duo.data ?? []) add(r.photo, { kind: 'duo', id: r.id, title: r.name })
    for (const r of tr.data ?? []) add(r.cover, { kind: 'trip', id: r.id, title: r.title })
    for (const r of it.data ?? []) for (const p of r.photos ?? []) if (chunk.includes(p)) add(p, { kind: 'item', id: r.id, title: r.title, photos: r.photos })
  }
  return uses
}

// Retire la photo des éléments qui l'utilisent (seulement les miens : les règles RLS refusent le reste)
async function detach(ref, list) {
  for (const u of list) {
    if (u.kind === 'timeline') await supabase.from('timeline_moments').update({ photo: null }).eq('id', u.id)
    else if (u.kind === 'duo') await supabase.from('duo_games').update({ photo: null }).eq('id', u.id)
    else if (u.kind === 'trip') await supabase.from('trips').update({ cover: null }).eq('id', u.id)
    else await supabase.from('trip_items').update({ photos: u.photos.filter(p => p !== ref) }).eq('id', u.id)
  }
}
const SOURCE = { timeline: 'la Timeline', duo: 'Play Together', trip: 'un voyage', item: 'un voyage' }

export default function Photos() {
  const [status, setStatus] = useRemembered('photos.status', null) // { configured, owner, url, user } | { error }
  const [tab, setTab] = useState('mine') // mine | shared

  const loadStatus = useCallback(() => {
    ncStatus().then(setStatus).catch(e => setStatus({ error: e.code }))
  }, [])
  useEffect(() => { loadStatus() }, [loadStatus])

  return (
    <div className="min-h-dvh bg-base overflow-x-clip">
      <AppHeader title="Photos" />
      <main className="relative pt-[92px] pb-28 px-4">
        <div className="max-w-xl mx-auto flex flex-col gap-4">
          {!status ? (
            <div className="h-[320px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : status.error ? (
            <EmptyState kicker="Photos" title="Serveur injoignable" subtitle="La passerelle Nextcloud ne répond pas pour le moment (elle ne tourne que sur haderos.com)." />
          ) : !status.configured ? (
            <SetupCard onDone={loadStatus} />
          ) : (
            <>
              <div className="relative h-11 p-1 rounded-full bg-surface border border-line grid grid-cols-2 text-[13px] font-semibold">
                <Pill className="inset-y-1 rounded-full bg-primary" />
                {[['mine', 'Mes photos'], ['shared', 'Partagées avec moi']].map(([k, l]) => (
                  <button key={k} data-on={tab === k} onClick={() => setTab(k)} style={NOMIN}
                    className={`relative rounded-full ${tab === k ? 'text-on-primary' : 'text-muted'}`}>{l}</button>
                ))}
              </div>
              <ContentSwap id={tab} className="flex flex-col gap-4">
                {tab === 'mine' ? <Browser status={status} onReset={loadStatus} /> : <SharedView />}
              </ContentSwap>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

const SETUP_ERRORS = {
  login: 'Nextcloud a refusé l’identifiant ou le mot de passe d’application.',
  unreachable: 'Pas de Nextcloud à cette adresse (vérifie l’adresse, en https).',
  fields: 'Remplis les trois champs (adresse en https).',
  not_owner: 'Nextcloud est déjà relié à un autre compte.',
}

function SetupCard({ initial = {}, onDone, onCancel }) {
  const [url, setUrl] = useState(initial.url ?? '')
  const [user, setUser] = useState(initial.user ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setBusy(true); setError('')
    try { await ncSetup(url.trim(), user.trim(), password.trim()); onDone() } catch (e) { setError(SETUP_ERRORS[e.code] ?? 'La connexion a échoué, réessaie.') }
    setBusy(false)
  }

  return (
    <section className="rounded-[24px] bg-surface border border-line p-5 flex flex-col gap-4">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Photos</p>
        <p className="text-[20px] font-semibold tracking-tight text-dark mt-1">Relier ton Nextcloud</p>
        <p className="text-[13px] text-muted mt-1.5 leading-relaxed">
          Tes photos restent dans ton Nextcloud ; l’app les affiche ici. Les identifiants sont gardés sur le serveur du site, jamais dans le navigateur.
        </p>
      </div>
      <ol className="text-[13px] text-muted leading-relaxed list-decimal pl-5 flex flex-col gap-1">
        <li>Dans Nextcloud : ton avatar → <span className="text-dark font-semibold">Paramètres personnels</span> → <span className="text-dark font-semibold">Sécurité</span>.</li>
        <li>En bas, « Appareils et sessions » : nomme l’app « HadeTools » puis <span className="text-dark font-semibold">Créer un nouveau mot de passe d’application</span>.</li>
        <li>Copie l’identifiant et le mot de passe affichés dans les champs ci-dessous.</li>
      </ol>
      <TextField label="Adresse du Nextcloud" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://cloud.exemple.fr" inputMode="url" autoCapitalize="none" autoCorrect="off" />
      <TextField label="Identifiant" value={user} onChange={e => setUser(e.target.value)} autoCapitalize="none" autoCorrect="off" />
      <TextField label="Mot de passe d’application" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="off" />
      {error && <p className="text-[13px] font-medium" style={{ color: teinte('#FF6B5E') }}>{error}</p>}
      <div className="flex gap-2">
        {onCancel && <button onClick={onCancel} className="h-12 px-5 rounded-full bg-soft border border-line text-dark text-[14px] font-semibold">Annuler</button>}
        <button onClick={save} disabled={busy || !url.trim() || !user.trim() || !password.trim()}
          className="flex-1 h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-50">
          {busy ? 'Connexion…' : 'Relier Nextcloud'}
        </button>
      </div>
    </section>
  )
}

// Liste déjà vue de ce dossier, en attendant la mise à jour (les liens des images durent au moins 1 h)
function knownList(path) {
  const known = recall(`photos.list.${path}`)
  return known && Date.now() - known.at < 50 * 60 * 1000 ? known.data : null
}

function Browser({ status, onReset }) {
  const [path, setPath] = useState(() => localStorage.getItem(PATH_KEY) || '') // '' = racine (Photos-site)
  const [data, setData] = useState(() => knownList(path)) // { path, items } | { error }
  const [shown, setShown] = useState(PAGE)
  const [viewer, setViewer] = useState(null)
  const [sel, setSel] = useState(null) // mode sélection : Set des chemins cochés (null = pas en sélection)
  const [confirmMany, setConfirmMany] = useState(false)
  const [deleting, setDeleting] = useState(null) // { done, total }
  const [vanish, setVanish] = useState({}) // animation de suppression : { chemin: 'pending' | 'out' }
  const mark = (paths, v) => setVanish(o => { const n = { ...o }; for (const p of paths) { if (v) n[p] = v; else delete n[p] } return n })
  // La vignette s'envole (animation .del-out), puis on la retire de la grille
  const vanishThenDrop = async (paths) => {
    mark(paths, 'out')
    await new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520))
    forget('photos.list.') // la liste gardée montrerait encore les photos supprimées
    setData(d => d?.items ? { ...d, items: d.items.filter(i => !paths.includes(i.path)) } : d)
    mark(paths, null)
  }
  const [sharing, setSharing] = useState(null) // photo dont on règle le partage
  const [upload, setUpload] = useState(null) // { done, total }
  const [menu, setMenu] = useState(false)
  const [msg, setMsg] = useToast()
  const [uses, setUses] = useRemembered('photos.uses', {}) // photos de l'app → où elles sont utilisées
  const [quota, setQuota] = useRemembered('photos.quota', null) // { used, available }
  const loadQuota = useCallback(() => { ncQuota().then(setQuota).catch(() => setQuota(null)) }, [])
  useEffect(() => { loadQuota() }, [loadQuota])

  const lastList = useRef(0)
  const load = useCallback((p) => {
    const turn = ++lastList.current
    setData(knownList(p)); setShown(PAGE); setSel(null)
    ncList(p).then(d => {
      keep(`photos.list.${p}`, { at: Date.now(), data: d })
      if (turn !== lastList.current) return // dossier changé entre-temps
      setData(d); localStorage.setItem(PATH_KEY, d.path)
    })
      .catch(e => {
        if (turn !== lastList.current) return
        if (e.code === 'not_found' && p) { setPath(''); return }
        setData({ error: e.code })
      })
  }, [])
  useEffect(() => { load(path) }, [path, load])

  // Tri et filtres sur la date de PRISE de vue (taken, lue par le serveur), sinon date du fichier
  const { folders, allMedia } = useMemo(() => {
    const items = data?.items ?? []
    return {
      folders: items.filter(i => i.dir).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })),
      allMedia: items.filter(i => !i.dir).sort((a, b) => takenOf(b).localeCompare(takenOf(a))),
    }
  }, [data])

  useEffect(() => {
    const refs = allMedia.map(m => appRef(m.name)).filter(Boolean)
    if (refs.length) findUses(refs).then(setUses).catch(() => {})
  }, [allMedia])

  const [filter, setFilter] = useState(NO_FILTER) // { src: 'all'|'photos'|'timeline'|'trip'|'duo', from: 'AAAA-MM-JJ'|'', to }
  const [filtersOpen, setFiltersOpen] = useState(false)
  const sourceOf = useCallback((m) => { const k = uses[appRef(m.name)]?.[0]?.kind; return k === 'timeline' || k === 'duo' ? k : k ? 'trip' : 'photos' }, [uses])
  const media = useMemo(() => applyFilter(allMedia, filter, sourceOf), [allMedia, filter, sourceOf])
  const activeFilters = filterCount(filter)

  const remove = async (item) => {
    await ncDelete(item.path)
    const ref = appRef(item.name)
    if (ref && uses[ref]) await detach(ref, uses[ref]).catch(() => {})
    setViewer(null)
    await new Promise(r => setTimeout(r, 180)) // le plein écran se ferme, puis la vignette part
    await vanishThenDrop([item.path])
    loadQuota()
    setMsg('Photo supprimée (récupérable quelques jours dans la corbeille de Nextcloud).')
  }

  const toggle = (item) => setSel(s => {
    const n = new Set(s ?? [])
    n.has(item.path) ? n.delete(item.path) : n.add(item.path)
    return n
  })
  useEffect(() => { setConfirmMany(false) }, [sel])

  // Suppression groupée : une par une (corbeille Nextcloud), et retirées de la Timeline / des voyages qui les utilisent
  const removeMany = async () => {
    const list = media.filter(m => sel?.has(m.path))
    if (!list.length) return
    setDeleting({ done: 0, total: list.length })
    const gone = new Set()
    mark(list.map(m => m.path), 'pending')
    for (const [i, item] of list.entries()) {
      try {
        await ncDelete(item.path)
        gone.add(item.path)
        mark([item.path], 'out') // chaque photo part dès qu'elle est supprimée
        const ref = appRef(item.name)
        if (ref && uses[ref]) await detach(ref, uses[ref]).catch(() => {})
      } catch { mark([item.path], null) /* compté plus bas */ }
      setDeleting({ done: i + 1, total: list.length })
    }
    await vanishThenDrop([...gone])
    setDeleting(null); setSel(null)
    loadQuota()
    const n = gone.size
    setMsg(n === list.length
      ? `${n} photo${n > 1 ? 's' : ''} supprimée${n > 1 ? 's' : ''} (récupérable${n > 1 ? 's' : ''} quelques jours dans la corbeille de Nextcloud).`
      : `${n} sur ${list.length} supprimée${n > 1 ? 's' : ''} : réessaie pour les autres.`)
  }
  const selUsed = sel ? media.filter(m => sel.has(m.path) && uses[appRef(m.name)]?.length).length : 0

  const root = data?.root ?? '/Photos-site'
  const shownPath = data?.path ?? (path || root)
  const crumbs = shownPath.slice(root.length).split('/').filter(Boolean)

  const onFiles = async (files) => {
    if (!files.length) return
    // Une carte par photo dans le panneau d'envoi : aperçu local, anneau de progression, coche à la fin
    const list = files.map((f, i) => ({ id: `${Date.now()}-${i}`, preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : null, video: f.type.startsWith('video/'), p: 0, state: 'wait' }))
    const patch = (id, v) => setUpload(u => u && { ...u, items: u.items.map(it => it.id === id ? { ...it, ...v } : it) })
    setMsg(''); setUpload({ items: list, finished: false })
    let ok = 0
    for (const [i, f] of files.entries()) {
      const id = list[i].id
      patch(id, { state: 'send' })
      try { await ncUpload(shownPath, f, p => patch(id, { p }), await takenEpoch(f)); ok++; patch(id, { p: 1, state: 'done' }) }
      catch { patch(id, { state: 'error' }) }
    }
    setUpload(u => u && { ...u, finished: true })
    loadQuota()
    load(path)
    await new Promise(r => setTimeout(r, 1100)) // le temps de voir les coches avant que le panneau descende
    setUpload(u => u && { ...u, leaving: true })
    await new Promise(r => setTimeout(r, 320))
    list.forEach(it => it.preview && URL.revokeObjectURL(it.preview))
    setUpload(null)
    setMsg(ok === files.length ? `${ok} photo${ok > 1 ? 's' : ''} ajoutée${ok > 1 ? 's' : ''}.` : `${ok} sur ${files.length} ajoutée${ok > 1 ? 's' : ''} : réessaie pour les autres.`)
  }

  const disconnect = async () => {
    setMenu(false)
    await ncReset().catch(() => {})
    localStorage.removeItem(PATH_KEY)
    forget('photos.')
    onReset()
  }

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Nextcloud</p>
            <nav className="flex flex-wrap items-center gap-1 mt-1.5 text-[15px] font-semibold tracking-tight">
              <button onClick={() => setPath(root)} style={NOMIN} className={crumbs.length ? 'text-muted' : 'text-dark'}>Mes photos</button>
              {crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1 min-w-0">
                  <span className="text-muted">/</span>
                  <button onClick={() => setPath(root + '/' + crumbs.slice(0, i + 1).join('/'))} style={NOMIN}
                    className={`truncate max-w-[160px] ${i === crumbs.length - 1 ? 'text-dark' : 'text-muted'}`}>{c}</button>
                </span>
              ))}
            </nav>
            {data?.items && <div className="flex items-center gap-3 mt-1 text-[12px]">
              <p className="text-muted">{activeFilters ? `${media.length} sur ${allMedia.length}` : media.length} photo{allMedia.length > 1 ? 's' : ''} et vidéo{allMedia.length > 1 ? 's' : ''}{folders.length > 0 && ` · ${folders.length} dossier${folders.length > 1 ? 's' : ''}`}</p>
            </div>}
          </div>
          <div className="flex items-center gap-2 shrink-0 relative">
            {status.owner && <button onClick={() => setMenu(m => !m)} style={NOMIN} aria-label="Options" className="w-10 h-10 rounded-full bg-soft border border-line text-dark flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
            </button>}
            {menu && status.owner && (
              <div className="absolute right-0 top-12 z-10 w-[240px] rounded-[16px] bg-surface border border-line shadow-lg p-2 text-[13px]">
                <p className="px-3 py-2 text-muted truncate">{status.user} · {status.url.replace(/^https?:\/\//, '')}</p>
                <button onClick={disconnect} className="w-full text-left px-3 py-2.5 rounded-[10px] font-semibold" style={{ color: teinte('#FF6B5E') }}>Déconnecter Nextcloud</button>
              </div>
            )}
          </div>
        </div>
        {quota && <QuotaBar {...quota} />}
      </section>

      <ContentSwap id={`${path}|${filter.src}|${filter.from}|${filter.to}`} className="flex flex-col gap-4">
      {!data ? (
        <div className="grid grid-cols-3 gap-1.5">{Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-square rounded-[12px] bg-surface border border-line animate-pulse" />)}</div>
      ) : data.error ? (
        <EmptyState kicker="Nextcloud" title={data.error === 'login' ? 'Connexion refusée' : data.error === 'no_root' ? 'Dossier Photos-site introuvable' : 'Nextcloud injoignable'}
          subtitle={data.error === 'login' ? 'Le mot de passe d’application a peut-être été supprimé : déconnecte puis relie Nextcloud.'
            : data.error === 'no_root' ? 'Crée un dossier « Photos-site » à la racine de ton Nextcloud, puis reviens ici.' : 'Réessaie dans un instant.'} />
      ) : (
        <>
          {folders.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {folders.map(f => (
                <button key={f.path} onClick={() => setPath(f.path)} style={NOMIN}
                  className="h-14 rounded-[16px] bg-surface border border-line px-3.5 flex items-center gap-2.5 text-left">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className="text-muted shrink-0"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
                  <span className="text-[14px] font-semibold text-dark truncate">{f.name}</span>
                </button>
              ))}
            </div>
          )}
          {allMedia.length === 0 && folders.length === 0 && <EmptyState size="sm" kicker="Dossier" title="Aucune photo ici" subtitle="Ajoute des photos ou ouvre un autre dossier." />}
          {allMedia.length > 0 && media.length === 0 && (
            <div className="flex flex-col gap-3">
              <EmptyState size="sm" kicker="Filtres" title="Aucune photo" subtitle="Aucune photo de ce dossier ne correspond à ces filtres." />
              <button onClick={() => setFilter(NO_FILTER)} className="h-11 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark">Retirer les filtres</button>
            </div>
          )}
          {/* Rangées par jour de prise de vue (la plus récente en haut), comme la galerie du téléphone */}
          {ranked(byDay(media.slice(0, shown))).map(g => (
            <section key={g.key} data-day={g.full} className="flex flex-col gap-2">
              <p data-animate className="text-[15px] font-semibold text-dark px-0.5 pt-1">{g.label}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {g.items.map((m, i) => <Tile key={m.path} rank={g.start + i} item={m} source={uses[appRef(m.name)]?.[0]?.kind}
                  selecting={!!sel} selected={!!sel?.has(m.path)} vanish={vanish[m.path]}
                  onLongPress={() => { if (!sel) setSel(new Set([m.path])); else toggle(m) }}
                  onOpen={() => sel ? toggle(m) : m.type.startsWith('video/') ? window.open(m.file, '_blank') : setViewer(m)} />)}
              </div>
            </section>
          ))}
          {/* Chargement de la suite en arrivant en bas (et pendant le glisser de la poignée) */}
          {media.length > shown && <LoadMore onVisible={() => setShown(s => s + PAGE)} />}
          {media.length > 24 && <FastScroller />}
        </>
      )}
      </ContentSwap>

      {sharing && <ShareSheet items={Array.isArray(sharing) ? sharing : [sharing]} onClose={() => setSharing(null)}
        onSaved={(shares, text) => {
          forget('photos.list.')
          setData(d => d?.items ? { ...d, items: d.items.map(i => i.path in shares ? { ...i, share: shares[i.path] } : i) } : d)
          if (Array.isArray(sharing)) setSel(null)
          setSharing(null); setMsg(text)
        }} />}

      {filtersOpen && <FilterSheet value={filter} all={allMedia} sourceOf={sourceOf} onClose={() => setFiltersOpen(false)}
        onApply={(f) => { setFilter(f); setFiltersOpen(false); setShown(PAGE) }} />}

      {sel && (
        <>
          {/* Barre du haut (par-dessus l'en-tête) : fermer, nombre, tout sélectionner */}
          <div className="fixed top-0 inset-x-0 h-[76px] z-40 glass-header flex items-center gap-3 px-4 upl-in">
            <button onClick={() => setSel(null)} disabled={!!deleting} aria-label="Quitter la sélection" style={NOMIN}
              className="w-11 h-11 rounded-full bg-soft border border-line text-dark flex items-center justify-center disabled:opacity-50">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
            </button>
            <p className="flex-1 text-[17px] font-semibold text-dark tracking-tight">
              {deleting ? `Suppression… ${deleting.done} / ${deleting.total}` : sel.size ? `${sel.size} sélectionnée${sel.size > 1 ? 's' : ''}` : 'Sélectionne des photos'}
            </p>
            {!deleting && <button onClick={() => setSel(sel.size === media.length ? new Set() : new Set(media.map(m => m.path)))} style={NOMIN}
              className="h-9 px-3.5 rounded-full text-[13px] font-semibold text-dark bg-soft border border-line">
              {sel.size === media.length ? 'Aucune' : 'Tout'}
            </button>}
          </div>

          {/* Dock d'actions en bas : icônes de même poids, la suppression en corail */}
          <div className="fixed bottom-4 inset-x-0 z-20 flex justify-center pointer-events-none upl-in">
            <div className="pointer-events-auto flex items-stretch gap-1 p-1.5 rounded-[24px] bg-surface/95 backdrop-blur border border-line shadow-[0_12px_30px_-10px_rgb(0_0_0/0.8)]">
              {[
                { key: 'share', label: 'Partager', onClick: () => setSharing(media.filter(m => sel.has(m.path))),
                  icon: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M18 14.5a5 5 0 0 1 3 4.5" /></> },
                { key: 'delete', label: 'Supprimer', danger: true, onClick: () => setConfirmMany(true),
                  icon: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /> },
              ].map(b => (
                <button key={b.key} onClick={b.onClick} disabled={!sel.size || !!deleting} style={{ ...NOMIN, ...(b.danger ? { color: teinte('#FF6B5E') } : {}) }}
                  className={`w-[92px] h-[60px] rounded-[18px] flex flex-col items-center justify-center gap-1 text-[12px] font-semibold disabled:opacity-35 transition-colors active:bg-soft ${b.danger ? '' : 'text-dark'}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{b.icon}</svg>
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Confirmation de la suppression groupée */}
      {sel && confirmMany && !deleting && (
        <BottomSheet onClose={() => setConfirmMany(false)}>
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] w-fit" style={{ color: teinte('#FF6B5E') }}>Supprimer</p>
              <p className="text-[18px] font-semibold tracking-tight text-dark mt-1">{sel.size} photo{sel.size > 1 ? 's' : ''}</p>
              <p className="text-[13px] text-muted mt-1.5">
                {selUsed > 0 ? `${selUsed} ${selUsed > 1 ? 'sont aussi utilisées' : 'est aussi utilisée'} dans la Timeline, un voyage ou Play Together : elle${selUsed > 1 ? 's' : ''} en ${selUsed > 1 ? 'seront retirées' : 'sera retirée'}. ` : ''}
                {sel.size > 1 ? 'Elles iront' : 'Elle ira'} dans la corbeille de Nextcloud, récupérable{sel.size > 1 ? 's' : ''} quelques jours.
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setConfirmMany(false)} style={NOMIN} className="h-12 px-5 rounded-full bg-soft border border-line text-dark text-[14px] font-semibold">Annuler</button>
              <button onClick={() => { setConfirmMany(false); removeMany() }} style={{ ...NOMIN, background: teinte('#FF6B5E') }}
                className="flex-1 h-12 rounded-full text-white text-[14px] font-semibold">
                Supprimer {sel.size > 1 ? `les ${sel.size} photos` : 'la photo'}
              </button>
            </div>
          </div>
        </BottomSheet>
      )}

      {/* Bouton d'ajout fixé en bas, comme sur les autres pages ; pendant l'envoi, panneau animé au-dessus */}
      {!sel && <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto">
        {upload && <UploadTray {...upload} />}
        <div className="flex items-center gap-2">
        <label className={`relative overflow-hidden flex-1 h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer ${upload ? 'pointer-events-none' : ''}`}>
          {upload && <span className="absolute inset-y-0 left-0 bg-aurora opacity-50 transition-[width] duration-300 ease-out" style={{ width: `${overall(upload.items) * 100}%` }} />}
          <span className="relative flex items-center gap-2">
            {upload
              ? (upload.finished ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="upl-pop"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="upl-arrow"><path d="M12 19V6M6 11l6-6 6 6" /></svg>)
              : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>}
            {upload ? (upload.finished ? 'Envoyé' : `Envoi… ${upload.items.filter(i => i.state === 'done' || i.state === 'error').length} / ${upload.items.length}`) : 'Ajouter des photos'}
          </span>
          <input type="file" accept="image/*,video/*" multiple className="hidden" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; onFiles(f) }} />
        </label>
        {/* Filtres : icône seule, avec le nombre de filtres actifs */}
        {allMedia.length > 0 && (
          <button onClick={() => setFiltersOpen(true)} aria-label={activeFilters ? `Filtres (${activeFilters} actifs)` : 'Filtres'} style={NOMIN}
            className={`relative w-12 h-12 shrink-0 rounded-full flex items-center justify-center border ${activeFilters ? 'bg-primary text-on-primary border-transparent' : 'bg-surface text-dark border-line'}`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            {activeFilters > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-aurora text-black text-[11px] font-bold flex items-center justify-center upl-pop">{activeFilters}</span>
            )}
          </button>
        )}
        </div>
      </div>}

      <Toast msg={msg} onDone={() => setMsg('')} />
      {viewer && (() => {
        const u = uses[appRef(viewer.name)] ?? []
        const where = [...new Set(u.map(x => SOURCE[x.kind]))].join(' et ')
        const pics = media.filter(m => !m.type.startsWith('video/'))
        const i = pics.findIndex(m => m.path === viewer.path)
        return <PhotoViewer src={viewer.full || viewer.file} name={viewer.name.replace(/\.[^.]+$/, '')} onClose={() => setViewer(null)}
          onPrev={i > 0 ? () => setViewer(pics[i - 1]) : null} onNext={i >= 0 && i < pics.length - 1 ? () => setViewer(pics[i + 1]) : null}
          preload={[pics[i - 1], pics[i + 1]].map(m => m && (m.full || m.file))}
          onDelete={() => remove(viewer).catch(() => setMsg('La suppression a échoué, réessaie.'))}
          onShare={() => { setSharing(viewer); setViewer(null) }} shareLabel={viewer.share?.with?.length ? `Partagée (${viewer.share.with.length})` : 'Partager'}
          deleteNote={u.length ? `Elle sera aussi retirée de ${where} (${u.map(x => x.title).filter(Boolean).join(', ')}).` : 'Elle ira dans la corbeille de Nextcloud.'} />
      })()}
    </>
  )
}

const fmtBytes = (n) => {
  if (n < 1024 ** 2) return `${Math.max(0, Math.round(n / 1024))} Ko`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(n < 10 * 1024 ** 2 ? 1 : 0).replace('.', ',')} Mo`
  return `${(n / 1024 ** 3).toFixed(n < 100 * 1024 ** 3 ? 1 : 0).replace('.', ',')} Go`
}

// Stockage du Nextcloud : ce que je stocke, ce que stockent les autres comptes, la place libre. available < 0 : pas de limite.
function QuotaBar({ mine = 0, others = 0, used = 0, available }) {
  const unlimited = !(available >= 0)
  const total = unlimited ? mine + others : used + Math.max(0, available)
  const pct = n => (total > 0 ? Math.min(100, (n / total) * 100) : 0)
  const warn = !unlimited && pct(used) > 90
  return (
    <div className="flex flex-col gap-1.5">
      <div className="h-2 rounded-full bg-elevated overflow-hidden">
        <div className="bar-fill h-full flex">
        {mine > 0 && <div className={`h-full ${warn ? '' : 'bg-aurora'}`} style={{ width: `${Math.max(pct(mine), 1.5)}%`, ...(warn ? { background: teinte('#FF6B5E') } : {}) }} />}
        {others > 0 && <div className="h-full" style={{ width: `${Math.max(pct(others), 1.5)}%`, background: teinte('#5A5A66') }} />}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
        <span className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full bg-aurora" />Moi <span className="text-dark font-semibold">{fmtBytes(mine)}</span></span>
        <span className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full" style={{ background: teinte('#5A5A66') }} />Autres comptes <span className="text-dark font-semibold">{fmtBytes(others)}</span></span>
        <span className="ml-auto">{unlimited ? 'place illimitée' : `${fmtBytes(Math.max(0, available))} libres`}</span>
      </div>
    </div>
  )
}

const overall = (items) => items.reduce((a, i) => a + (i.state === 'error' ? 1 : i.p), 0) / Math.max(1, items.length)

// Panneau d'envoi : les photos arrivent une à une, chaque aperçu a son anneau qui se remplit puis une coche,
// et elles s'envolent vers la grille à la fin.
function UploadTray({ items, finished, leaving }) {
  const R = 15, C = 2 * Math.PI * R
  return (
    <div className={`mb-2 rounded-[20px] bg-surface/95 backdrop-blur border border-line p-2.5 shadow-lg ${leaving ? 'upl-out' : 'upl-in'}`}>
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
        {items.map((it, i) => (
          <div key={it.id} className={`relative w-14 h-14 shrink-0 rounded-[12px] overflow-hidden bg-soft upl-card ${finished && it.state === 'done' ? 'upl-fly' : ''}`}
            style={{ animationDelay: finished ? `${i * 60}ms` : `${Math.min(i, 8) * 70}ms` }}>
            {it.preview ? <img src={it.preview} alt="" className={`w-full h-full object-cover transition duration-300 ${it.state === 'done' ? '' : 'brightness-[.55]'}`} />
              : <div className="w-full h-full flex items-center justify-center text-muted text-[10px]">{it.video ? 'Vidéo' : 'Fichier'}</div>}
            <div className="absolute inset-0 flex items-center justify-center">
              {it.state === 'done' ? (
                <span className="w-6 h-6 rounded-full bg-aurora flex items-center justify-center upl-pop">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" className="upl-check" /></svg>
                </span>
              ) : it.state === 'error' ? (
                <span className="w-6 h-6 rounded-full flex items-center justify-center upl-pop" style={{ background: teinte('#FF6B5E') }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round"><path d="M7 7l10 10M17 7L7 17" /></svg>
                </span>
              ) : (
                <svg width="36" height="36" viewBox="0 0 36 36" className={it.state === 'wait' ? 'opacity-60' : ''}>
                  <circle cx="18" cy="18" r={R} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="3" />
                  <circle cx="18" cy="18" r={R} fill="none" stroke="url(#upl-grad)" strokeWidth="3" strokeLinecap="round"
                    strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(it.state === 'send' ? 0.04 : 0, it.p))} transform="rotate(-90 18 18)"
                    style={{ transition: 'stroke-dashoffset .3s ease-out' }} />
                </svg>
              )}
            </div>
          </div>
        ))}
      </div>
      <svg width="0" height="0" className="absolute"><defs><linearGradient id="upl-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={AURORE[0]} /><stop offset="1" stopColor={AURORE[3]} /></linearGradient></defs></svg>
    </div>
  )
}

// Messages d'info (ajout, suppression, partage) en toast au-dessus du bouton du bas, comme dans les objectifs.
// msg = { text, n } : n change à chaque message, pour rejouer l'animation même si le texte est le même.
function useToast() {
  const [msg, set] = useState(null)
  return [msg, (text) => set(text ? { text, n: Date.now() } : null)]
}
function Toast({ msg, onDone }) {
  if (!msg) return null
  const error = /échoué|impossible|réessaie/i.test(msg.text)
  return (
    <div key={msg.n} role="status" onAnimationEnd={onDone}
      className="sync-toast fixed left-4 right-4 bottom-[76px] z-30 max-w-md mx-auto rounded-[16px] border bg-elevated/95 backdrop-blur px-4 py-3 text-[13px] flex items-start gap-3 shadow-[0_12px_30px_-10px_rgb(0_0_0/0.8)]"
      style={error ? { color: teinte('#FF6B5E'), borderColor: teinte('#FF6B5E55'), animationDuration: '7s' } : { borderColor: 'var(--c-line-strong, rgba(255,255,255,0.12))' }}>
      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${error ? '' : 'bg-aurora'}`} style={error ? { background: teinte('#FF6B5E') } : undefined} />
      <span className={`flex-1 ${error ? '' : 'text-dark'}`}>{msg.text}</span>
      <button onClick={onDone} className="text-muted" style={NOMIN} aria-label="Fermer">×</button>
    </div>
  )
}

// ─── Filtres : date de prise de vue + provenance ─────────────────────────────
const NO_FILTER = { src: 'all', from: '', to: '' }
const SOURCES = [['all', 'Tout'], ['photos', 'Photos'], ['timeline', 'Timeline'], ['trip', 'Voyages'], ['duo', 'Play Together']]
const pad = (n) => String(n).padStart(2, '0')
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
// « AAAA-MM-JJ HH:MM:SS » : date de prise de vue (EXIF) si connue, sinon date du fichier
function takenOf(m) {
  if (m.taken) return m.taken
  const d = new Date((m.mtime || 0) * 1000)
  return `${localDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
function applyFilter(list, f, sourceOf) {
  return list.filter(m => {
    if (f.src !== 'all' && sourceOf(m) !== f.src) return false
    const day = takenOf(m).slice(0, 10)
    if (f.from && day < f.from) return false
    if (f.to && day > f.to) return false
    return true
  })
}
const DAY_FMT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const DAY_YEAR_FMT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const FULL_FMT = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
// Groupes par jour : « 5 mars » (l'année en plus si ce n'est pas cette année) ; full = « 5 mars 2026 » pour la bulle
function byDay(list) {
  const groups = []
  const year = String(new Date().getFullYear())
  for (const m of list) {
    const key = takenOf(m).slice(0, 10)
    const last = groups[groups.length - 1]
    if (last?.key === key) { last.items.push(m); continue }
    const d = new Date(key + 'T12:00:00')
    groups.push({ key, label: (key.startsWith(year) ? DAY_FMT : DAY_YEAR_FMT).format(d), full: FULL_FMT.format(d), items: [m] })
  }
  return groups
}

// Rang de la première photo de chaque groupe, pour que la cascade continue d'un groupe à l'autre
function ranked(groups) {
  let start = 0
  return groups.map(g => { const r = { ...g, start }; start += g.items.length; return r })
}

function LoadMore({ onVisible }) {
  const ref = useRef(null)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) onVisible() }, { rootMargin: '800px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [onVisible])
  return <div ref={ref} className="h-px" />
}

// Poignée de défilement rapide à droite (comme la galerie du téléphone) : apparaît quand on fait défiler,
// se glisse du doigt, et une bulle montre la date des photos en haut de l'écran.
const TRACK_TOP = 96, TRACK_BOTTOM = 92, THUMB = 52
function FastScroller() {
  const [visible, setVisible] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [pos, setPos] = useState(0) // 0..1
  const [label, setLabel] = useState('')
  const hide = useRef(null)
  const drag = useRef(false)
  const raf = useRef(0)
  const update = useCallback(() => {
    const max = document.documentElement.scrollHeight - window.innerHeight
    setPos(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0)
    let cur = ''
    for (const el of document.querySelectorAll('[data-day]')) {
      if (el.getBoundingClientRect().top > 140) break
      cur = el.dataset.day
    }
    setLabel(cur || document.querySelector('[data-day]')?.dataset.day || '')
  }, [])
  useEffect(() => {
    const onScroll = () => {
      cancelAnimationFrame(raf.current)
      raf.current = requestAnimationFrame(update)
      setVisible(true)
      clearTimeout(hide.current)
      hide.current = setTimeout(() => { if (!drag.current) setVisible(false) }, 1500)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); clearTimeout(hide.current); cancelAnimationFrame(raf.current) }
  }, [update])
  const scrollTo = (clientY) => {
    const track = window.innerHeight - TRACK_TOP - TRACK_BOTTOM - THUMB
    const p = Math.min(1, Math.max(0, (clientY - TRACK_TOP - THUMB / 2) / track))
    window.scrollTo({ top: p * (document.documentElement.scrollHeight - window.innerHeight), behavior: 'instant' }) // le html a scroll-behavior: smooth
  }
  const onDown = (e) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = true; setDragging(true); setVisible(true); clearTimeout(hide.current)
  }
  const onMove = (e) => { if (drag.current) scrollTo(e.clientY) }
  const onUp = () => {
    drag.current = false; setDragging(false)
    hide.current = setTimeout(() => setVisible(false), 1200)
  }
  const top = `calc(${TRACK_TOP}px + ${pos} * (100dvh - ${TRACK_TOP + TRACK_BOTTOM + THUMB}px))`
  return (
    <div className={`fixed right-1.5 z-20 flex items-center gap-2 transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`} style={{ top }}>
      {label && (
        <span className={`h-11 px-4 rounded-full bg-elevated/95 backdrop-blur border border-line text-[15px] font-semibold text-dark flex items-center whitespace-nowrap shadow-[0_10px_24px_-8px_rgb(0_0_0/0.8)] transition-all duration-200 ${dragging ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2'}`}>{label}</span>
      )}
      <button aria-label="Faire défiler par date" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        className="w-10 rounded-[14px] bg-elevated/95 backdrop-blur border border-line flex flex-col items-center justify-center gap-1 text-dark shadow-[0_10px_24px_-8px_rgb(0_0_0/0.8)]"
        style={{ ...NOMIN, height: THUMB, touchAction: 'none' }}>
        <svg width="12" height="8" viewBox="0 0 12 8" fill="currentColor"><path d="M6 0l6 8H0z" /></svg>
        <svg width="12" height="8" viewBox="0 0 12 8" fill="currentColor"><path d="M6 8L0 0h12z" /></svg>
      </button>
    </div>
  )
}

const filterCount = (f) => (f.src !== 'all' ? 1 : 0) + (f.from || f.to ? 1 : 0)
function FilterSheet({ value, all, sourceOf, onClose, onApply }) {
  const [f, setF] = useState(value)
  const count = applyFilter(all, f, sourceOf).length
  const now = new Date()
  const years = [...new Set(all.map(m => takenOf(m).slice(0, 4)))].sort().reverse().slice(0, 6)
  const monthStart = localDate(new Date(now.getFullYear(), now.getMonth(), 1))
  const monthEnd = localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  const quick = [
    { label: 'Toutes', from: '', to: '' },
    { label: 'Ce mois-ci', from: monthStart, to: monthEnd },
    { label: '30 derniers jours', from: localDate(new Date(now.getTime() - 29 * 864e5)), to: localDate(now) },
    ...years.map(y => ({ label: y, from: `${y}-01-01`, to: `${y}-12-31` })),
  ]
  const field = 'h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[14px] text-dark [color-scheme:dark]'
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Filtres</p>
          <p className="text-[18px] font-semibold tracking-tight text-dark mt-1">Afficher les photos</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-semibold text-muted">Provenance</p>
          <div className="relative flex flex-wrap gap-1.5">
            <Pill axis="xy" className="rounded-full bg-primary" />
            {SOURCES.map(([k, label]) => (
              <button key={k} data-on={f.src === k} onClick={() => setF(x => ({ ...x, src: k }))} style={NOMIN}
                className={`relative h-8 px-3 rounded-full text-[12px] font-semibold border ${f.src === k ? 'text-on-primary border-transparent' : 'bg-soft text-dark border-line'}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-semibold text-muted">Date de prise de vue</p>
          <div className="relative flex flex-wrap gap-1.5">
            <Pill axis="xy" className="rounded-full bg-primary" />
            {quick.map(q => {
              const on = f.from === q.from && f.to === q.to
              return (
                <button key={q.label} data-on={on} onClick={() => setF(x => ({ ...x, from: q.from, to: q.to }))} style={NOMIN}
                  className={`relative h-8 px-3 rounded-full text-[12px] font-semibold border ${on ? 'text-on-primary border-transparent' : 'bg-soft text-dark border-line'}`}>{q.label}</button>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-1">
            <label className="flex flex-col gap-1 text-[11px] text-muted">Du
              <input type="date" value={f.from} max={f.to || undefined} onChange={e => setF(x => ({ ...x, from: e.target.value }))} className={field} />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted">Au
              <input type="date" value={f.to} min={f.from || undefined} onChange={e => setF(x => ({ ...x, to: e.target.value }))} className={field} />
            </label>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setF(NO_FILTER)} style={NOMIN} className="h-12 px-5 rounded-full bg-soft border border-line text-dark text-[14px] font-semibold">Réinitialiser</button>
          <button onClick={() => onApply(f)} style={NOMIN} className="flex-1 h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold">
            {count ? `Voir ${count} photo${count > 1 ? 's' : ''}` : 'Aucune photo'}
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}

// Pastille en haut à gauche : la photo vient de la Timeline, d'un voyage ou de Play Together
const SOURCE_ICON = {
  timeline: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M6 3v18" /><circle cx="6" cy="7" r="2.2" fill="#fff" /><circle cx="6" cy="17" r="2.2" /><path d="M11 7h9M11 17h6" /></svg>,
  trip: <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" /></svg>,
  duo: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round"><rect x="3" y="2" width="18" height="20" rx="2.5" /><path d="M3 17h18" /><circle cx="8.6" cy="9.5" r="2.3" fill="#fff" stroke="none" /><circle cx="15.4" cy="9.5" r="2.3" fill="#fff" stroke="none" /></svg>,
}
SOURCE_ICON.item = SOURCE_ICON.trip

// Rang des photos animées à l'ouverture (l'écran en montre une quinzaine) ; les suivantes sont déjà là
const CASCADE = 18

// Appui long = passer en sélection (comme la galerie Android) ; en sélection, une touche coche/décoche
function Tile({ item, rank, source, onOpen, onLongPress, selecting, selected, vanish }) {
  const [failed, setFailed] = useState(false)
  const video = item.type.startsWith('video/')
  const press = useRef(null)
  const start = (e) => {
    if (!onLongPress) return
    const x = e.clientX, y = e.clientY
    clearTimeout(press.current?.t)
    press.current = { x, y, long: false, t: setTimeout(() => { press.current.long = true; navigator.vibrate?.(15); onLongPress() }, 450) }
  }
  const move = (e) => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) clearTimeout(p.t) }
  const end = () => clearTimeout(press.current?.t)
  return (
    <button data-cell={rank < CASCADE ? rank : undefined} onClick={() => { if (press.current?.long) { press.current = null; return } onOpen() }}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={end}
      onContextMenu={e => onLongPress && e.preventDefault()}
      style={{ ...NOMIN, WebkitTouchCallout: 'none', userSelect: 'none' }}
      className={`relative aspect-square rounded-[12px] overflow-hidden bg-soft border transition-transform duration-150 ${selected ? 'border-transparent scale-[.92]' : 'border-line'} ${vanish === 'out' ? 'del-out' : vanish === 'pending' ? 'del-pending' : ''}`}>
      {item.thumb && !failed
        ? <img src={item.thumb} alt={item.name} loading="lazy" decoding="async" onError={() => setFailed(true)} className="w-full h-full object-cover" />
        : <span className="absolute inset-0 flex items-center justify-center p-2 text-[11px] text-muted text-center break-all">{item.name}</span>}
      {item.share?.with?.length > 0 && (
        <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur flex items-center justify-center" title="Partagée">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8" /></svg>
        </span>
      )}
      {source && (
        <span className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur flex items-center justify-center" title={{ timeline: 'Timeline', duo: 'Play Together' }[source] ?? 'Voyage'}>
          {SOURCE_ICON[source]}
        </span>
      )}
      {video && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-9 h-9 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z" /></svg>
          </span>
        </span>
      )}
      {vanish && (
        <span className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ background: teinte('rgba(255,107,94,.28)') }}>
          <span className="w-9 h-9 rounded-full flex items-center justify-center upl-pop" style={{ background: teinte('#FF6B5E') }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3" className={vanish === 'out' ? 'del-lid' : ''} /><path d="M6 7l1 13h10l1-13" /></svg>
          </span>
        </span>
      )}
      {selecting && !vanish && (
        <span className={`absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center border-2 ${selected ? 'bg-aurora border-transparent upl-pop' : 'bg-black/35 border-white/80'}`}>
          {selected && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
        </span>
      )}
      {selected && <span className="absolute inset-0 rounded-[12px] ring-2 ring-inset pointer-events-none" style={{ boxShadow: teinte('inset 0 0 0 2px #7FD4F0') }} />}
    </button>
  )
}

// Choisir avec quels comptes partager une photo (vide = ne plus la partager)
// Partage d'une ou plusieurs photos. Plusieurs : on part des personnes qui ont déjà TOUTES les photos ;
// ajouter quelqu'un l'ajoute à chaque photo, retirer une de ces personnes la retire de chaque photo,
// les autres partages propres à une photo ne bougent pas.
function ShareSheet({ items, onClose, onSaved }) {
  const { user } = useAuth()
  const common = useMemo(() => {
    const lists = items.map(i => i.share?.with ?? [])
    return lists.length ? lists[0].filter(id => lists.every(l => l.includes(id))) : []
  }, [items])
  const [shared, setShared] = useState([])
  const [busy, setBusy] = useState(null) // { done, total }
  const [error, setError] = useState('')
  useEffect(() => {
    if (!common.length) return
    supabase.from('profiles').select('id, first_name, last_name, display_name').in('id', common)
      .then(({ data }) => setShared(common.map(id => (data ?? []).find(p => p.id === id) ?? { id })))
  }, [common])
  const many = items.length > 1
  const save = async () => {
    setError('')
    const chosen = shared.map(p => p.id)
    const removed = common.filter(id => !chosen.includes(id))
    const out = {}
    let fail = 0
    setBusy({ done: 0, total: items.length })
    for (const [i, it] of items.entries()) {
      const next = [...new Set([...(it.share?.with ?? []).filter(id => !removed.includes(id)), ...chosen])]
      try { out[it.path] = (await ncShare(it.path, next)).share } catch { fail++ }
      setBusy({ done: i + 1, total: items.length })
    }
    setBusy(null)
    if (fail === items.length) { setError('Le partage a échoué, réessaie.'); return }
    const ok = items.length - fail
    onSaved(out, fail ? `${ok} sur ${items.length} enregistrée${ok > 1 ? 's' : ''} : réessaie pour les autres.`
      : !many ? (chosen.length ? 'Partage enregistré.' : 'La photo n’est plus partagée.')
      : chosen.length ? `${items.length} photos partagées.` : `${items.length} photos mises à jour.`)
  }
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Partager</p>
          {many ? (
            <>
              <div className="flex items-center mt-2">
                {items.slice(0, 5).map((it, i) => (
                  <span key={it.path} className="w-10 h-10 rounded-[10px] overflow-hidden border-2 border-surface bg-soft shrink-0" style={{ marginLeft: i ? -12 : 0, rotate: `${(i % 2 ? 4 : -4)}deg` }}>
                    {it.thumb && <img src={it.thumb} alt="" className="w-full h-full object-cover" />}
                  </span>
                ))}
                <p className="text-[18px] font-semibold tracking-tight text-dark ml-3">{items.length} photos</p>
              </div>
              <p className="text-[12px] text-muted mt-2">Les personnes choisies verront toutes ces photos dans « Partagées avec moi ». Les partages déjà faits photo par photo sont gardés.</p>
            </>
          ) : (
            <>
              <p className="text-[18px] font-semibold tracking-tight text-dark mt-1 truncate">{items[0].name}</p>
              <p className="text-[12px] text-muted mt-1">Les personnes choisies la verront dans « Partagées avec moi ». Retire tout le monde pour arrêter de la partager.</p>
            </>
          )}
        </div>
        {user && <SharePicker user={user} shared={shared} onChange={setShared} />}
        {error && <p className="text-[13px] font-medium" style={{ color: teinte('#FF6B5E') }}>{error}</p>}
        <button onClick={save} disabled={!!busy || (many && !shared.length && !common.length)} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-50">
          {busy ? (many ? `Enregistrement… ${busy.done} / ${busy.total}` : 'Enregistrement…') : 'Enregistrer'}
        </button>
      </div>
    </BottomSheet>
  )
}

// Photos que d'autres comptes m'ont partagées
function SharedView() {
  const [items, setItems] = useState(null)
  const [people, setPeople] = useState({})
  const [viewer, setViewer] = useState(null)
  const [uses, setUses] = useState({}) // provenance (pastille), comme dans « Mes photos »
  const [msg, setMsg] = useToast()
  const unshare = async (it) => {
    await ncUnshare(it.id)
    setItems(list => list.filter(x => x.id !== it.id))
    setViewer(null)
    setMsg('Partage retiré. La photo reste chez la personne qui l’a partagée.')
  }
  useEffect(() => {
    ncShared().then(async (list) => {
      setItems(list.sort((a, b) => b.mtime - a.mtime))
      const refs = list.map(i => appRef(i.name)).filter(Boolean)
      if (refs.length) findUses(refs).then(setUses).catch(() => {})
      const ids = [...new Set(list.map(i => i.from))]
      if (ids.length) {
        const { data } = await supabase.from('profiles').select('id, first_name, last_name, display_name').in('id', ids)
        setPeople(Object.fromEntries((data ?? []).map(p => [p.id, p])))
      }
    }).catch(() => setItems([]))
  }, [])
  if (!items) return <div className="grid grid-cols-3 gap-1.5">{Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-square rounded-[12px] bg-surface border border-line animate-pulse" />)}</div>
  if (!items.length) return <><Toast msg={msg} onDone={() => setMsg('')} /><EmptyState kicker="Partage" title="Rien pour l’instant" subtitle="Les photos que d’autres comptes te partagent apparaîtront ici." /></>
  const groups = []
  for (const it of items) {
    const g = groups.find(x => x.from === it.from)
    if (g) g.items.push(it); else groups.push({ from: it.from, items: [it] })
  }
  return (
    <>
      <Toast msg={msg} onDone={() => setMsg('')} />
      {ranked(groups).map(g => (
        <section key={g.from} className="flex flex-col gap-2">
          <p data-animate className="text-[13px] font-semibold text-dark">De {displayName(people[g.from])}</p>
          <div className="grid grid-cols-3 gap-1.5">
            {g.items.map((m, i) => <Tile key={m.id} rank={g.start + i} item={m} source={uses[appRef(m.name)]?.[0]?.kind} onOpen={() => m.type?.startsWith('video/') ? window.open(m.file, '_blank') : setViewer(m)} />)}
          </div>
        </section>
      ))}
      {viewer && (() => {
        const pics = groups.flatMap(g => g.items).filter(m => !m.type?.startsWith('video/'))
        const i = pics.findIndex(m => m.id === viewer.id)
        return <PhotoViewer src={viewer.full || viewer.file} name={viewer.name.replace(/\.[^.]+$/, '')} onClose={() => setViewer(null)}
        onPrev={i > 0 ? () => setViewer(pics[i - 1]) : null} onNext={i >= 0 && i < pics.length - 1 ? () => setViewer(pics[i + 1]) : null}
        preload={[pics[i - 1], pics[i + 1]].map(m => m && (m.full || m.file))}
        onDelete={() => unshare(viewer).catch(() => setMsg('Impossible de retirer le partage, réessaie.'))}
        deleteLabels={{ idle: 'Retirer le partage', confirm: 'Confirmer', busy: 'Retrait…' }}
        deleteNote={`La photo ne sera plus dans tes partages. Elle reste chez ${displayName(people[viewer.from])}.`} />
      })()}
    </>
  )
}
