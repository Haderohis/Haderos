import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { supabase } from '@haderos/auth'
import { Icon, Avatar, Spinner, ErrorBox, inputCls, labelCls, primaryBtn } from '../../lib/ui'
import BottomSheet from '../../components/BottomSheet'

export const CATEGORIES = ['À boire', 'À manger', 'Divers']

export default function Apports() {
  const { event, members, user, isOrga } = useOutletContext()
  const [items, setItems] = useState(null)
  const [sheet, setSheet] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('party_items').select('*').eq('event_id', event.id).order('created_at')
    if (error) setError(error.message)
    setItems(data ?? [])
  }, [event.id])

  useEffect(() => {
    load()
    const ch = supabase.channel(`items-${event.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'party_items', filter: `event_id=eq.${event.id}` }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [event.id, load])

  async function setTaken(item, taken_by) {
    setItems(list => list.map(i => i.id === item.id ? { ...i, taken_by } : i))
    const { error } = await supabase.from('party_items').update({ taken_by }).eq('id', item.id)
    if (error) { setError(error.message); load() }
  }

  async function removeItem(item) {
    if (!confirm(`Retirer « ${item.name} » de la liste ?`)) return
    await supabase.from('party_items').delete().eq('id', item.id)
    load()
  }

  if (items === null) return <Spinner />

  const nameOf = id => members.find(m => m.user_id === id)?.display_name ?? '?'
  const done = items.filter(i => i.taken_by).length
  const cats = [...CATEGORIES, ...new Set(items.map(i => i.category).filter(c => !CATEGORIES.includes(c)))]

  return (
    <>
      <main className="flex-1 flex flex-col gap-3.5 px-4 pt-3.5 pb-28">
        <div className="flex flex-col gap-2 p-3.5 bg-white rounded-2xl">
          <div className="flex justify-between items-baseline">
            <span className="text-base font-bold">Qui ramène quoi</span>
            <span className="text-[13px] font-semibold text-primary">{done} / {items.length} pris</span>
          </div>
          <div aria-hidden="true" className="h-2 rounded bg-soft overflow-hidden">
            <div className="h-2 rounded bg-primary transition-all" style={{ width: items.length ? `${Math.round(done / items.length * 100)}%` : 0 }} />
          </div>
        </div>
        <ErrorBox>{error}</ErrorBox>

        {items.length === 0 && (
          <p className="text-sm text-muted text-center py-8">
            La liste est vide. {isOrga ? 'Ajoute ce dont la soirée a besoin.' : 'Propose quelque chose à ramener !'}
          </p>
        )}

        {cats.map(cat => {
          const list = items.filter(i => i.category === cat)
          if (list.length === 0) return null
          return (
            <section key={cat} className="flex flex-col px-3.5 py-1.5 bg-white rounded-2xl">
              <h2 className="text-[13px] font-semibold text-muted uppercase tracking-wide pt-2 pb-1">{cat}</h2>
              {list.map(item => {
                const mine = item.taken_by === user.id
                const taken = !!item.taken_by
                const canDelete = isOrga || item.created_by === user.id
                return (
                  <div key={item.id} className="flex items-center gap-3 py-2.5 border-t first:border-t-0 border-soft">
                    <span className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-white ${taken ? 'bg-primary' : 'border-2 border-accent'}`}>
                      {taken && <Icon name="check" size={14} />}
                    </span>
                    <span className="flex-1 min-w-0 flex flex-col">
                      <span className={`text-sm font-semibold ${taken && !mine ? 'text-muted' : ''}`}>{item.name}</span>
                      <span className="text-xs text-muted truncate">
                        {taken ? `${mine ? 'Toi' : nameOf(item.taken_by)}${item.detail ? ' · ' + item.detail : ''}` : `${item.detail ? item.detail + ' · ' : ''}personne pour l'instant`}
                      </span>
                    </span>
                    {taken && !mine && <Avatar name={nameOf(item.taken_by)} id={item.taken_by} size={28} ring={false} />}
                    {!taken && <button onClick={() => setTaken(item, user.id)} className="h-9 px-3 rounded-[10px] bg-primary text-white text-xs font-semibold">Je prends</button>}
                    {mine && <button onClick={() => setTaken(item, null)} className="h-9 px-3 rounded-[10px] bg-soft text-primary text-xs font-semibold">Annuler</button>}
                    {canDelete && (
                      <button aria-label={`Retirer ${item.name}`} onClick={() => removeItem(item)} className="w-8 h-8 flex items-center justify-center text-accent"><Icon name="trash" size={16} /></button>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
      </main>
      <div className="fixed left-0 right-0 bottom-6 px-4 max-w-lg mx-auto">
        <button onClick={() => setSheet(true)} className={`${primaryBtn} w-full`}><Icon name="plus" size={18} />{isOrga ? 'Ajouter un objet' : 'Proposer un objet'}</button>
      </div>
      {sheet && <AddItemSheet eventId={event.id} onClose={() => setSheet(false)} onAdded={load} userId={user.id} />}
    </>
  )
}

function AddItemSheet({ eventId, onClose, onAdded, userId }) {
  const [name, setName] = useState('')
  const [detail, setDetail] = useState('')
  const [category, setCategory] = useState('À boire')
  const [takeIt, setTakeIt] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    const { error } = await supabase.from('party_items').insert({
      event_id: eventId, name: name.trim(), detail: detail.trim() || null, category, taken_by: takeIt ? userId : null,
    })
    setBusy(false)
    if (error) { setError(error.message); return }
    onAdded()
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">Ajouter à la liste</h2>
        <label className="flex flex-col gap-1.5">
          <span className={labelCls}>Quoi ?</span>
          <input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Ex. : Chips" autoFocus />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={labelCls}>Quantité ou précision</span>
          <input className={inputCls} value={detail} onChange={e => setDetail(e.target.value)} placeholder="Ex. : 3 paquets" />
        </label>
        <div className="flex gap-2">
          {CATEGORIES.map(c => (
            <button type="button" key={c} aria-pressed={category === c} onClick={() => setCategory(c)}
              className={`flex-1 h-10 rounded-xl text-[13px] font-semibold border-[1.5px] ${category === c ? 'bg-primary text-white border-primary' : 'bg-white text-muted border-[#ece6f7]'}`}>
              {c}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2.5 text-sm font-medium">
          <input type="checkbox" checked={takeIt} onChange={e => setTakeIt(e.target.checked)} className="w-5 h-5 accent-primary" />
          C'est moi qui le ramène
        </label>
        <ErrorBox>{error}</ErrorBox>
        <button type="submit" disabled={busy || !name.trim()} className={primaryBtn}>Ajouter</button>
      </form>
    </BottomSheet>
  )
}
