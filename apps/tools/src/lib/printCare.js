import { useEffect } from 'react'
import { supabase } from './supabase'
import { useRemembered } from './remember'
import { careList } from './print3d'

// Entretiens de l'imprimante à faire, pour la cloche. Rien n'est écrit dans `notifications` : le rappel est
// calculé, donc il reste tant que l'entretien n'est pas noté comme fait, et part tout seul ensuite.
const EVENT = 'print-care'
const EVERY = 15 * 60 * 1000
let last = { user: null, at: 0 }

/** La page Impression 3D donne sa liste à jour, sans attendre la prochaine lecture. */
export function publishCare(care) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: care.filter(t => t.status.due).map(t => t.name) }))
}

async function loadCare(userId) {
  const { data: tasks, error } = await supabase.from('print_maintenance').select('*').eq('user_id', userId).eq('active', true)
  if (error) return // table absente ou réseau : ne rien changer
  const jobs = []
  let columns = 'printed_at,duration_minutes,filaments,hidden'
  while (tasks.length) {
    const { data, error: e } = await supabase.from('print_jobs').select(columns).eq('user_id', userId).order('printed_at').order('id').range(jobs.length, jobs.length + 999)
    if (e?.code === '42703' && columns.endsWith(',hidden')) { columns = columns.replace(',hidden', ''); continue } // print3d.sql pas relancé
    if (e) return
    jobs.push(...data)
    if (data.length < 1000) break
  }
  publishCare(careList(tasks, jobs.filter(j => !j.hidden)))
}

export function usePrintCare(userId) {
  const [due, setDue] = useRemembered('print3d.due', [], { persist: true })
  useEffect(() => {
    if (!userId) return
    const update = (e) => setDue(old => (old.join('|') === e.detail.join('|') ? old : e.detail))
    window.addEventListener(EVENT, update)
    if (last.user !== userId || Date.now() - last.at > EVERY) { last = { user: userId, at: Date.now() }; loadCare(userId) }
    return () => window.removeEventListener(EVENT, update)
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
  return due
}
