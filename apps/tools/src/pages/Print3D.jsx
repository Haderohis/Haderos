import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppHeader from '../components/AppHeader'
import ContentSwap from '../components/ContentSwap'
import EmptyState from '../components/EmptyState'
import Pill from '../components/Pill'
import { BottomButton } from '../components/print3d/Parts'
import { BulkSheet, JobSheet, JobsTab } from '../components/print3d/Jobs'
import { SpoolSheet, SpoolsTab } from '../components/print3d/Spools'
import { MaintenanceTab, TaskSheet } from '../components/print3d/Maintenance'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { scrollToTop } from '../lib/scroll'
import { DEFAULT_TASKS, pace, taskStatus, withRemaining } from '../lib/print3d'

const TABS = [['jobs', 'Impressions'], ['spools', 'Filament'], ['care', 'Entretien']]
const TAB_KEY = 'print3d_tab'
// Tout sauf la photo (chargée seulement pour les lignes affichées)
const JOB_COLUMNS = 'id,title,printed_at,duration_minutes,failed,filaments,file_name,link,notes'
const isMissingTable = (e) => !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message ?? ''))

// Supabase renvoie 1000 lignes au maximum : le stock a besoin de toutes les impressions
async function allJobs(userId) {
  const rows = []
  for (;;) {
    const { data, error } = await supabase.from('print_jobs').select(JOB_COLUMNS).eq('user_id', userId)
      .order('printed_at', { ascending: false }).order('id').range(rows.length, rows.length + 999)
    if (error) return { error }
    rows.push(...data)
    if (data.length < 1000) return { data: rows }
  }
}

export default function Print3D() {
  const { user } = useAuth()
  const [tab, setTab] = useState(() => { const t = localStorage.getItem(TAB_KEY); return TABS.some(([id]) => id === t) ? t : 'jobs' })
  const [jobs, setJobs] = useRemembered('print3d.jobs', null)
  const [spools, setSpools] = useRemembered('print3d.spools', null)
  const [tasks, setTasks] = useRemembered('print3d.tasks', null)
  const [thumbs, setThumbs] = useRemembered('print3d.thumbs', {})
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState(null)
  const [sheet, setSheet] = useState(null) // { kind: 'job'|'bulk'|'spool'|'task', … }
  const asked = useRef(new Set(Object.keys(thumbs)))

  useEffect(() => { localStorage.setItem(TAB_KEY, tab); scrollToTop() }, [tab])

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
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])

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
  const care = useMemo(() => (tasks ?? []).filter(t => t.active).map(t => ({ ...t, status: taskStatus(t, jobs ?? [], rhythm) })).sort((a, b) => b.status.ratio - a.status.ratio), [tasks, jobs, rhythm])
  const dueCount = care.filter(t => t.status.due).length
  const ready = jobs && spools && tasks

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
  const markDone = async (task) => {
    const err = await write(supabase.from('print_maintenance').update({ done_at: [...(task.done_at ?? []), new Date().toISOString()] }).eq('id', task.id))
    if (err) setError(err)
  }

  return (
    <div className="min-h-dvh bg-base">
      <AppHeader title="Impression 3D" />
      <main className="relative pt-[92px] pb-28 px-4">
        <div className="max-w-xl mx-auto flex flex-col gap-4">
          <div className="relative flex p-1 rounded-full bg-surface border border-line">
            <Pill className="inset-y-1 rounded-full bg-primary" />
            {TABS.map(([id, label]) => (
              <button key={id} data-on={tab === id} onClick={() => setTab(id)} style={{ minWidth: 0, minHeight: 0 }}
                className={`relative flex-1 h-9 rounded-full text-[13px] font-semibold ${tab === id ? 'text-on-primary' : 'text-muted'}`}>
                {label}{id === 'care' && dueCount > 0 && <span className="ml-1 opacity-70">{dueCount}</span>}
              </button>
            ))}
          </div>
          {error && <div role="alert" className="rounded-[16px] border border-danger/40 px-4 py-3 text-[13px] text-danger">{error}</div>}
          <ContentSwap id={tab} className="flex flex-col gap-4">
            {missing ? (
              <EmptyState kicker="Configuration" title="Tables à créer" subtitle="Lance le script supabase/print3d.sql dans Supabase (SQL Editor) pour activer cet onglet." />
            ) : !ready ? (
              !error && <div className="h-[160px] rounded-[24px] bg-surface border border-line animate-pulse" />
            ) : tab === 'jobs' ? (
              <JobsTab jobs={jobs} thumbs={thumbs} onVisible={loadThumbs} onOpen={job => setSheet({ kind: 'job', job })} />
            ) : tab === 'spools' ? (
              <SpoolsTab spools={stock} jobs={jobs} onOpen={spool => setSheet({ kind: 'spool', spool })} onAdd={preset => setSheet({ kind: 'spool', preset })} />
            ) : (
              <MaintenanceTab tasks={care} hours={jobs.reduce((a, j) => a + j.duration_minutes, 0) / 60} rhythm={rhythm} onOpen={task => setSheet({ kind: 'task', task })} onDone={markDone} />
            )}
          </ContentSwap>
        </div>
      </main>

      {!missing && ready && (
        <BottomButton onClick={() => setSheet({ kind: { jobs: 'job', spools: 'spool', care: 'task' }[tab] })}>
          {{ jobs: 'Ajouter une impression', spools: 'Ajouter une bobine', care: 'Ajouter un entretien' }[tab]}
        </BottomButton>
      )}

      {sheet?.kind === 'job' && (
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
          onAgain={() => { const { material, finish, brand, color_name, color, spool_grams } = sheet.spool; setSheet({ kind: 'spool', preset: { material, finish, brand, color_name, color, spool_grams } }) }} />
      )}
      {sheet?.kind === 'task' && (
        <TaskSheet task={sheet.task} onClose={close}
          onSave={values => write(sheet.task ? supabase.from('print_maintenance').update(values).eq('id', sheet.task.id)
            : supabase.from('print_maintenance').insert({ ...values, key: crypto.randomUUID(), user_id: user.id }))}
          onDelete={() => write(supabase.from('print_maintenance').update({ active: false }).eq('id', sheet.task.id))} />
      )}
    </div>
  )
}
