import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { supabase } from '@haderos/auth'
import { Icon, Avatar, Spinner, ErrorBox, inputCls, labelCls, primaryBtn } from '../../lib/ui'
import BottomSheet from '../../components/BottomSheet'

export default function Couchage() {
  const { event, members, user, isOrga } = useOutletContext()
  const [beds, setBeds] = useState(null)
  const [spots, setSpots] = useState([])
  const [error, setError] = useState('')
  const [sheet, setSheet] = useState(null) // null | 'new' | bed

  const load = useCallback(async () => {
    const [{ data: b, error: e }, { data: s }] = await Promise.all([
      supabase.from('party_beds').select('*').eq('event_id', event.id).order('created_at'),
      supabase.from('party_bed_spots').select('*').eq('event_id', event.id).order('created_at'),
    ])
    if (e) setError(e.message)
    setBeds(b ?? [])
    setSpots(s ?? [])
  }, [event.id])

  useEffect(() => {
    load()
    const ch = supabase.channel(`spots-${event.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'party_bed_spots', filter: `event_id=eq.${event.id}` }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [event.id, load])

  async function join(bed) {
    setError('')
    const { error } = await supabase.from('party_bed_spots').insert({ bed_id: bed.id, event_id: event.id, user_id: user.id })
    if (error) setError(error.message.includes('complet') ? 'Ce couchage est complet.' : error.message)
    load()
  }
  async function leave() {
    await supabase.from('party_bed_spots').delete().eq('event_id', event.id).eq('user_id', user.id)
    load()
  }

  if (beds === null) return <Spinner />

  const nameOf = id => members.find(m => m.user_id === id)?.display_name ?? '?'
  const mySpot = spots.find(s => s.user_id === user.id)
  const cap = beds.reduce((n, b) => n + b.capacity, 0)
  const organizer = members.find(m => m.role === 'organizer')

  return (
    <>
      <main className={`flex-1 flex flex-col gap-3 px-4 pt-3.5 ${isOrga ? 'pb-28' : 'pb-8'}`}>
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-soft">
          <span className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center"><Icon name="bed" /></span>
          <span className="flex-1 flex flex-col">
            <span className="text-sm font-bold">{spots.length} / {cap} places prises</span>
            <span className="text-xs text-muted">{mySpot ? 'Ta place est réservée' : 'Tu ne dors pas encore sur place'}</span>
          </span>
        </div>
        <ErrorBox>{error}</ErrorBox>

        {beds.length === 0 && (
          <p className="text-sm text-muted text-center py-8">
            {isOrga ? 'Ajoute les couchages disponibles (lit, canapé, matelas…).' : `${organizer?.display_name ?? "L'orga"} n'a pas encore ajouté de couchage.`}
          </p>
        )}

        {beds.map(bed => {
          const people = spots.filter(s => s.bed_id === bed.id)
          const free = bed.capacity - people.length
          const isMine = mySpot?.bed_id === bed.id
          return (
            <div key={bed.id} className="flex flex-col gap-2.5 p-3.5 bg-white rounded-2xl">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-[10px] bg-soft text-primary flex items-center justify-center"><Icon name="bed" size={18} /></span>
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="text-sm font-semibold">{bed.name}</span>
                  <span className="text-xs text-muted">{people.length} / {bed.capacity} place{bed.capacity > 1 ? 's' : ''}</span>
                </span>
                <span className={`px-2 py-1 rounded-md text-[11px] font-semibold ${free <= 0 ? 'bg-soft text-muted' : 'bg-amber-100 text-amber-800'}`}>
                  {free <= 0 ? 'Complet' : free === 1 ? '1 place libre' : `${free} places libres`}
                </span>
                {isOrga && (
                  <button aria-label={`Modifier ${bed.name}`} onClick={() => setSheet(bed)} className="w-8 h-8 flex items-center justify-center text-accent"><Icon name="edit" size={16} /></button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {people.map(p => (
                  <span key={p.user_id} className="inline-flex items-center gap-1.5 pl-0.5 pr-2.5 py-0.5 rounded-full bg-soft text-xs font-semibold">
                    <Avatar name={nameOf(p.user_id)} id={p.user_id} size={22} ring={false} />
                    {p.user_id === user.id ? 'Toi' : nameOf(p.user_id)}
                  </span>
                ))}
                {free > 0 && !mySpot && (
                  <button onClick={() => join(bed)} className="ml-auto h-9 px-3 rounded-[10px] bg-primary text-white text-xs font-semibold">Je dors ici</button>
                )}
                {isMine && (
                  <button onClick={leave} className="ml-auto h-9 px-3 rounded-[10px] bg-soft text-primary text-xs font-semibold">Libérer ma place</button>
                )}
              </div>
            </div>
          )
        })}
        {beds.length > 0 && (
          <p className="text-xs text-muted text-center px-4">{organizer?.display_name ?? "L'orga"} a ajouté ces couchages. Tu peux aussi venir avec ton sac de couchage.</p>
        )}
      </main>
      {isOrga && (
        <div className="fixed left-0 right-0 bottom-6 px-4 max-w-lg mx-auto">
          <button onClick={() => setSheet('new')} className={`${primaryBtn} w-full`}><Icon name="plus" size={18} />Ajouter un couchage</button>
        </div>
      )}
      {sheet && <BedSheet eventId={event.id} bed={sheet === 'new' ? null : sheet} onClose={() => setSheet(null)} onSaved={load} />}
    </>
  )
}

function BedSheet({ eventId, bed, onClose, onSaved }) {
  const [name, setName] = useState(bed?.name ?? '')
  const [capacity, setCapacity] = useState(bed?.capacity ?? 2)
  const [error, setError] = useState('')
  const suggestions = ['Lit double', 'Canapé du salon', 'Matelas gonflable', 'Sol du salon (ton duvet)']

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) return
    const row = { name: name.trim(), capacity }
    const { error } = bed
      ? await supabase.from('party_beds').update(row).eq('id', bed.id)
      : await supabase.from('party_beds').insert({ ...row, event_id: eventId })
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }
  async function remove() {
    if (!confirm(`Supprimer « ${bed.name} » ?`)) return
    await supabase.from('party_beds').delete().eq('id', bed.id)
    onSaved(); onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">{bed ? 'Modifier le couchage' : 'Nouveau couchage'}</h2>
        <label className="flex flex-col gap-1.5">
          <span className={labelCls}>Nom</span>
          <input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Ex. : Chambre d'amis · lit double" autoFocus={!bed} />
        </label>
        {!bed && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map(s => (
              <button type="button" key={s} onClick={() => setName(s)} className="px-3 py-1.5 rounded-full bg-soft text-primary text-xs font-semibold">{s}</button>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Places</span>
          <span className="flex items-center gap-3">
            <button type="button" aria-label="Moins" onClick={() => setCapacity(Math.max(1, capacity - 1))} className="w-9 h-9 rounded-[10px] bg-soft text-primary text-lg font-semibold">−</button>
            <strong className="w-6 text-center">{capacity}</strong>
            <button type="button" aria-label="Plus" onClick={() => setCapacity(capacity + 1)} className="w-9 h-9 rounded-[10px] bg-soft text-primary text-lg font-semibold">+</button>
          </span>
        </div>
        <ErrorBox>{error}</ErrorBox>
        <button type="submit" disabled={!name.trim()} className={primaryBtn}>{bed ? 'Enregistrer' : 'Ajouter'}</button>
        {bed && <button type="button" onClick={remove} className="h-11 text-sm font-semibold text-red-600">Supprimer ce couchage</button>}
      </form>
    </BottomSheet>
  )
}
