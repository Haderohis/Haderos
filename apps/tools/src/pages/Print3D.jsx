import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppHeader from '../components/AppHeader'
import ContentSwap from '../components/ContentSwap'
import EmptyState from '../components/EmptyState'
import TopTabs from '../components/TopTabs'
import { BottomButton } from '../components/print3d/Parts'
import { BulkSheet, ImportedSheet, JobSheet, JobsTab } from '../components/print3d/Jobs'
import { ConnectSheet, PrinterCard, PrinterSheet, SyncToast } from '../components/print3d/Printer'
import { SpoolSheet, SpoolsTab } from '../components/print3d/Spools'
import { MaintenanceTab, TaskSheet } from '../components/print3d/Maintenance'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { scrollToTop } from '../lib/scroll'
import { bambu, bambuMessage, fetchCover, planImport } from '../lib/bambu'
import { thumbnail } from '../lib/threemf'
import { DEFAULT_TASKS, careList, pace, withRemaining } from '../lib/print3d'
import { GUIDES } from '../lib/print3dGuides'
import { publishCare } from '../lib/printCare'
import { GuideSheet } from '../components/print3d/Guide'

const TABS = [['jobs', 'Impressions'], ['spools', 'Filament'], ['care', 'Entretien']]
const TAB_KEY = 'print3d_tab'
// Tout sauf la photo (chargée seulement pour les lignes affichées)
const JOB_COLUMNS = 'id,title,printed_at,duration_minutes,failed,filaments,file_name,link,notes'
const isMissingTable = (e) => !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message ?? ''))

// Supabase renvoie 1000 lignes au maximum : le stock a besoin de toutes les impressions
async function allJobs(userId, columns = `${JOB_COLUMNS},external_id,hidden`) {
  const rows = []
  for (;;) {
    const { data, error } = await supabase.from('print_jobs').select(columns).eq('user_id', userId)
      .order('printed_at', { ascending: false }).order('id').range(rows.length, rows.length + 999)
    // Script SQL d'avant la liaison Bambu Lab : l'onglet marche, sans l'import
    if (error?.code === '42703' && columns !== JOB_COLUMNS) return { ...await allJobs(userId, JOB_COLUMNS), old: true }
    if (error) return { error }
    rows.push(...data)
    if (data.length < 1000) return { data: rows }
  }
}

const SYNC_EVERY = 2 * 60 * 1000
let lastSync = { user: null, at: 0 }

export default function Print3D() {
  const { user } = useAuth()
  const [tab, setTab] = useState(() => { const t = localStorage.getItem(TAB_KEY); return TABS.some(([id]) => id === t) ? t : 'jobs' })
  const [allRows, setJobs] = useRemembered('print3d.jobs', null)
  const jobs = useMemo(() => allRows?.filter(j => !j.hidden) ?? null, [allRows])
  const [spools, setSpools] = useRemembered('print3d.spools', null)
  const [tasks, setTasks] = useRemembered('print3d.tasks', null)
  const [thumbs, setThumbs] = useRemembered('print3d.thumbs', {})
  const [account, setAccount] = useRemembered('print3d.bambu', null, { persist: true }) // dernière réponse de bambu-sync
  const [note, setNote] = useState(null) // import en cours
  const [syncing, setSyncing] = useState(false)
  const [toast, setToast] = useState(null) // résultat du bouton Synchroniser : { text, error }
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState(null)
  const [sheet, setSheet] = useState(null) // { kind: 'job'|'bulk'|'spool'|'task'|'connect'|'printer', … }
  const asked = useRef(new Set(Object.keys(thumbs)))

  useEffect(() => { localStorage.setItem(TAB_KEY, tab); scrollToTop() }, [tab])
  const location = useLocation()
  useEffect(() => { if (location.state?.tab) setTab(location.state.tab) }, [location]) // rappel de la cloche → Entretien

  const load = useCallback(async () => {
    if (!user) return
    const own = (table) => supabase.from(table).select('*').eq('user_id', user.id).order('created_at')
    let [j, s, t] = await Promise.all([allJobs(user.id), own('print_spools'), own('print_maintenance')])
    if ([j, s, t].some(r => isMissingTable(r.error))) { setMissing(true); return }
    // Première ouverture : les entretiens de la P1S. Déjà créés sur un autre appareil = laissés tels quels.
    if (!t.error && !t.data.length) {
      await supabase.from('print_maintenance').upsert(DEFAULT_TASKS.map(d => ({ every_hours: null, every_grams: null, every_days: null, ...d, user_id: user.id })), { onConflict: 'user_id,key', ignoreDuplicates: true })
      t = await own('print_maintenance')
    }
    const failed = j.error || s.error || t.error
    setMissing(false)
    setError(failed ? `Le chargement n’a pas marché. ${failed.message}` : null)
    if (failed) return // garder les dernières données connues plutôt que d'afficher un stock faux
    setJobs(j.data); setSpools(s.data); setTasks(t.data)
    if (j.old) { setAccount({ connected: false }); return null } // print3d.sql pas encore relancé : pas d'import
    return { jobs: j.data, spools: s.data }
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  const merge = ({ tasks: _, ...res }) => setAccount(old => ({ ...(res.connected === false ? {} : old), ...res, error: res.error }))

  // Nouvelles impressions du compte Bambu Lab → print_jobs, puis leurs images (les liens de Bambu Lab expirent).
  // Renvoie { imported } ou { error } (texte), pour le message du bouton Synchroniser.
  const importJobs = async (data) => {
    const newest = data.jobs.find(j => j.external_id)?.external_id // triées, la plus récente d'abord
    const res = await bambu('tasks', { since: newest })
    const { printer: _, ...rest } = res // l'état de l'imprimante vient de « status », plus récent
    merge(res.tasks ? { ...rest, synced_at: new Date().toISOString() } : rest)
    if (!res.tasks) return { error: res.error ? bambuMessage(res) : 'Relie d’abord ton imprimante.' }
    const { rows, links } = planImport(res.tasks, data.jobs, withRemaining(data.spools, data.jobs))
    if (rows.length) setNote(`Import de ${rows.length} impression${rows.length > 1 ? 's' : ''}…`)
    const results = [...await Promise.all(links.map(l => supabase.from('print_jobs').update({ external_id: l.external_id }).eq('id', l.id)))]
    for (let i = 0; i < rows.length; i += 200) {
      results.push(await supabase.from('print_jobs').upsert(rows.slice(i, i + 200).map(r => ({ ...r, user_id: user.id })), { onConflict: 'user_id,external_id', ignoreDuplicates: true }))
    }
    if (rows.length || links.length) await load()
    const failed = results.find(r => r.error)?.error
    if (failed) return { unsaved: true, error: `Des impressions n’ont pas pu être importées. ${failed.message}` }

    const covers = new Map(res.tasks.filter(t => t.cover).map(t => [t.id, t.cover]))
    const ids = [...covers.keys()]
    const todo = []
    for (let i = 0; i < ids.length; i += 200) {
      const { data: found } = await supabase.from('print_jobs').select('id,external_id').eq('user_id', user.id).eq('hidden', false).is('photo', null).in('external_id', ids.slice(i, i + 200))
      todo.push(...(found ?? []))
    }
    let misses = 0
    for (let i = 0; i < todo.length && mounted.current && misses < 8; i += 4) {
      if (todo.length > 4) setNote(`Images ${i} / ${todo.length}`)
      await Promise.all(todo.slice(i, i + 4).map(async (job) => {
        try {
          const blob = await fetchCover(covers.get(job.external_id))
          if (!blob) throw new Error('cover')
          const photo = await thumbnail(blob)
          await supabase.from('print_jobs').update({ photo }).eq('id', job.id)
          setThumbs(old => ({ ...old, [job.id]: photo }))
          misses = 0
        } catch { misses++ } // l'impression garde l'icône par défaut, l'image sera redemandée plus tard
      }))
    }
    return { imported: rows.length }
  }

  const sync = async (force = false, data) => {
    if (!force && lastSync.user === user.id && Date.now() - lastSync.at < SYNC_EVERY) return
    lastSync = { user: user.id, at: Date.now() }
    if (force || account?.connected) setSyncing(true)
    try {
      const [result] = await Promise.all([importJobs(data), bambu('status').then(merge)])
      if (result.unsaved && !force) setError(result.error) // les soucis de Bambu Lab restent dans la fiche de l'imprimante
      return result
    } finally { setNote(null); setSyncing(false) }
  }
  useEffect(() => { load().then(data => { if (data) sync(false, data) }) }, [load]) // eslint-disable-line react-hooks/exhaustive-deps
  const syncNow = async () => {
    close(); setToast(null); setSyncing(true)
    const data = await load()
    if (!data) { setSyncing(false); return }
    const { imported, error: e } = await sync(true, data)
    const s = imported > 1 ? 's' : ''
    setToast(e ? { error: true, text: e } : { text: imported ? `${imported} nouvelle${s} impression${s} importée${s}` : 'À jour : aucune nouvelle impression' })
  }

  // Miniatures des lignes affichées, une seule fois chacune
  const loadThumbs = (visible) => {
    const ids = visible.filter(id => !asked.current.has(id))
    if (!ids.length) return
    ids.forEach(id => asked.current.add(id))
    supabase.from('print_jobs').select('id,photo').in('id', ids).then(({ data, error: e }) => {
      if (e) { ids.forEach(id => asked.current.delete(id)); return }
      setThumbs(old => ({ ...old, ...Object.fromEntries(data.map(r => [r.id, r.photo])) }))
    })
  }

  const stock = useMemo(() => withRemaining(spools ?? [], jobs ?? []), [spools, jobs])
  const rhythm = useMemo(() => pace(jobs ?? []), [jobs])
  const care = useMemo(() => careList(tasks ?? [], jobs ?? [], rhythm), [tasks, jobs, rhythm])
  useEffect(() => { if (tasks && jobs) publishCare(care) }, [care]) // eslint-disable-line react-hooks/exhaustive-deps
  const dueCount = care.filter(t => t.status.due).length
  const ready = jobs && spools && tasks
  const linked = !!account?.connected || account?.error === 'reconnect'

  const close = () => setSheet(null)
  // Exécute une écriture → texte d'erreur (la fenêtre reste ouverte), ou null (fermée et rechargée)
  const write = async (query) => {
    const { error: e } = await query
    if (e) return `Rien n’a été enregistré. ${e.message}`
    close()
    await load()
    return null
  }

  const saveJob = async (values, id) => {
    if (!id) return write(supabase.from('print_jobs').insert({ ...values, user_id: user.id }))
    const err = await write(supabase.from('print_jobs').update(values).eq('id', id))
    if (!err && 'photo' in values) setThumbs(old => ({ ...old, [id]: values.photo }))
    return err
  }
  // Une bobine pleine de 1 kg, identique à une autre, dans le stock ; annulable depuis la bulle
  const adding = useRef(false)
  const addKilo = async ({ material, finish, brand, color_name, color }) => {
    if (adding.current) return
    adding.current = true
    const { data, error: e } = await supabase.from('print_spools').insert({ user_id: user.id, material, finish, brand, color_name, color, spool_grams: 1000, start_grams: 1000 }).select('id').single()
    if (!e) await load()
    adding.current = false
    if (e) { setToast({ error: true, text: `La bobine n’a pas été ajoutée. ${e.message}` }); return }
    setToast({
      id: data.id, text: `1 kg de ${[color_name, material, finish].filter(Boolean).join(' ')} ajouté au stock`, action: 'Annuler',
      onAction: async () => {
        setToast(null)
        const { error: undo } = await supabase.from('print_spools').delete().eq('id', data.id)
        if (undo) setToast({ error: true, text: `L’ajout n’a pas été annulé. ${undo.message}` })
        else load()
      },
    })
  }
  const saveSpool = async (values, count, id) => {
    // Un emplacement de l'AMS ne contient qu'une bobine : l'ancienne en sort
    if (values.ams_slot) {
      let q = supabase.from('print_spools').update({ ams_slot: null }).eq('user_id', user.id).eq('ams_slot', values.ams_slot)
      if (id) q = q.neq('id', id)
      const { error: e } = await q
      if (e) return `Rien n’a été enregistré. ${e.message}`
    }
    return write(id ? supabase.from('print_spools').update(values).eq('id', id)
      : supabase.from('print_spools').insert(Array.from({ length: count }, (_, i) => ({ ...values, user_id: user.id, ams_slot: i ? null : values.ams_slot }))))
  }
  const saveDone = (task, date = new Date()) => write(supabase.from('print_maintenance').update({ done_at: [...(task.done_at ?? []), date.toISOString()] }).eq('id', task.id))
  const markDone = async (task) => {
    const err = await saveDone(task)
    if (err) setError(err)
  }

  return (
    <div className="min-h-dvh bg-base">
      <AppHeader title="Impression 3D" />
      <main className="relative pt-[92px] pb-28 px-4 pc:px-8 pc:pb-10">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page">
          <TopTabs label="Vue" value={tab} onChange={setTab} options={TABS.map(([id, label]) => [id, id === 'care' && dueCount > 0
            ? <>{label}<span aria-label={`${dueCount} à faire`} className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-warn text-black text-[11px] font-bold leading-none align-[1px]">{dueCount}</span></>
            : label])} />
          {error && <div role="alert" className="rounded-[16px] border border-danger/40 px-4 py-3 text-[13px] text-danger">{error}</div>}
          <ContentSwap id={tab} className="flex flex-col gap-4">
            {missing ? (
              <EmptyState kicker="Configuration" title="Tables à créer" subtitle="Lance le script supabase/print3d.sql dans Supabase (SQL Editor) pour activer cet onglet." />
            ) : !ready ? (
              !error && <div className="h-[160px] rounded-[24px] bg-surface border border-line animate-pulse" />
            ) : tab === 'jobs' ? (
              <div className="contents pc:grid pc:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] pc:gap-6 pc:items-start pc:[grid-template-rows:auto_1fr]">
              {account && <PrinterCard account={account} note={note} syncing={syncing} onSync={syncNow} onAccount={merge} onConnect={() => setSheet({ kind: 'connect' })} onOpen={() => setSheet({ kind: 'printer' })} />}
              <JobsTab jobs={jobs} linked={linked} thumbs={thumbs} onVisible={loadThumbs} onOpen={job => setSheet({ kind: 'job', job })} />
              </div>
            ) : tab === 'spools' ? (
              <SpoolsTab spools={stock} jobs={jobs} onOpen={spool => setSheet({ kind: 'spool', spool })} onAdd={preset => setSheet({ kind: 'spool', preset })} onMore={addKilo} />
            ) : (
              <MaintenanceTab tasks={care} hours={jobs.reduce((a, j) => a + j.duration_minutes, 0) / 60} rhythm={rhythm} onOpen={task => setSheet({ kind: 'task', task })} onDone={markDone} />
            )}
          </ContentSwap>
        </div>
      </main>

      {/* Compte relié : les impressions arrivent toutes seules, pas d'ajout à la main (demande utilisateur) */}
      {!missing && ready && !(tab === 'jobs' && (linked || !account)) && (
        <BottomButton onClick={() => setSheet({ kind: { jobs: 'job', spools: 'spool', care: 'task' }[tab] })}>
          {{ jobs: 'Ajouter une impression', spools: 'Ajouter une bobine', care: 'Ajouter un entretien' }[tab]}
        </BottomButton>
      )}

      {toast && <SyncToast key={toast.id ?? toast.text} raised={tab !== 'jobs' || !linked} {...toast} onClose={() => setToast(null)} />}

      {sheet?.kind === 'job' && sheet.job?.external_id && (
        <ImportedSheet job={sheet.job} photo={thumbs[sheet.job.id]} spools={stock} onClose={close}
          onSave={values => write(supabase.from('print_jobs').update(values).eq('id', sheet.job.id))}
          onDelete={() => write(supabase.from('print_jobs').update({ hidden: true }).eq('id', sheet.job.id))} /> // masquée, sinon elle reviendrait à la prochaine synchro
      )}
      {sheet?.kind === 'job' && !sheet.job?.external_id && (
        <JobSheet key={sheet.job?.id ?? `copie-${sheet.copy?.id}`} job={sheet.job} copy={sheet.copy} photo={thumbs[(sheet.job ?? sheet.copy)?.id]} spools={stock} onClose={close}
          onSave={values => saveJob(values, sheet.job?.id)}
          onDelete={() => write(supabase.from('print_jobs').delete().eq('id', sheet.job.id))}
          onCopy={() => setSheet({ kind: 'job', copy: sheet.job })}
          onBulk={(files, unread) => setSheet({ kind: 'bulk', files, unread })} />
      )}
      {sheet?.kind === 'bulk' && (
        <BulkSheet files={sheet.files} unread={sheet.unread} spools={stock} onClose={close}
          onSave={rows => write(supabase.from('print_jobs').insert(rows.map(r => ({ ...r, user_id: user.id }))))} />
      )}
      {sheet?.kind === 'spool' && (
        <SpoolSheet key={sheet.spool?.id ?? 'nouvelle'} spool={sheet.spool} preset={sheet.preset} onClose={close}
          onSave={(values, count) => saveSpool(values, count, sheet.spool?.id)}
          onDelete={() => write(supabase.from('print_spools').delete().eq('id', sheet.spool.id))}
          onMore={() => { close(); addKilo(sheet.spool) }} />
      )}
      {sheet?.kind === 'connect' && <ConnectSheet email={user?.email} onClose={close} onConnected={res => { merge(res); syncNow() }} />}
      {sheet?.kind === 'printer' && <PrinterSheet account={account} onClose={close} onDisconnected={() => { setAccount({ connected: false }); close() }} />}
      {sheet?.kind === 'task' && GUIDES[sheet.task?.key] && (
        <GuideSheet task={sheet.task} guide={GUIDES[sheet.task.key]} onClose={close} onDone={date => saveDone(sheet.task, date)} />
      )}
      {sheet?.kind === 'task' && !GUIDES[sheet.task?.key] && (
        <TaskSheet task={sheet.task} onClose={close}
          onSave={values => write(sheet.task ? supabase.from('print_maintenance').update(values).eq('id', sheet.task.id)
            : supabase.from('print_maintenance').insert({ ...values, key: crypto.randomUUID(), user_id: user.id }))}
          onDelete={() => write(supabase.from('print_maintenance').update({ active: false }).eq('id', sheet.task.id))} />
      )}
    </div>
  )
}
