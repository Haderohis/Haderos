import { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePC } from '../hooks/usePC'
import AppHeader from '../components/AppHeader'
import AgendaSwitch from '../components/AgendaSwitch'
import EmptyState from '../components/EmptyState'
import AnimatedNumber from '../components/AnimatedNumber'
import Globe from '../components/Globe'
import { TripCard, TripSheet, Icon, NOMIN, isMissingTable } from '../components/TravelParts'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { STATUS, tripStatus, flag, countryName, daysBetween } from '../lib/travel'
import { toDateStr } from '../lib/date'

// Voyage (3e onglet de l'Agenda) : globe des pays (couleur selon passé / en cours / à venir),
// puis la frise chronologique des voyages. Toucher un pays du globe = filtre la frise.

const PRIORITY = { current: 3, past: 2, future: 1 }

export default function Travel() {
  const pc = usePC()
  const { user } = useAuth()
  const me = useProfile(user)
  const navigate = useNavigate()
  const [trips, setTrips] = useRemembered('travel.trips', [])
  const [profiles, setProfiles] = useRemembered('travel.profiles', {})
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [country, setCountry] = useState(null)
  const [sheet, setSheet] = useState(false)

  const load = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase.from('trips').select('*').order('start_date', { ascending: true })
    if (isMissingTable(error)) { setMissing(true); setLoading(false); return }
    setMissing(false)
    const list = data ?? []
    setTrips(list)
    const ids = [...new Set(list.flatMap(t => [t.user_id, ...(t.shared_with ?? [])]).filter(id => id !== user.id))]
    if (ids.length) {
      const { data: ps } = await supabase.from('profiles').select('id, first_name, last_name, display_name').in('id', ids)
      setProfiles(Object.fromEntries((ps ?? []).map(p => [p.id, p])))
    }
    setLoading(false)
  }, [user])
  useEffect(() => { load() }, [load])

  const today = toDateStr(new Date())

  // Couleur de chaque pays : en cours > visité > prévu
  const countryStatus = useMemo(() => {
    const out = {}
    for (const t of trips) {
      const st = tripStatus(t, today)
      for (const c of t.countries ?? []) if (!out[c] || PRIORITY[st] > PRIORITY[out[c]]) out[c] = st
    }
    return out
  }, [trips, today])
  // Visité = dégradé aurore (comme les accents de l'app), en cours = orange, prévu = bleu
  const colors = useMemo(() => Object.fromEntries(Object.entries(countryStatus).map(([c, st]) => [c, st === 'past' ? 'aurora' : STATUS[st].color])), [countryStatus])

  const visited = Object.values(countryStatus).filter(s => s !== 'future').length
  const travelDays = trips.filter(t => tripStatus(t, today) !== 'future')
    .reduce((n, t) => n + daysBetween(t.start_date, t.end_date < today ? t.end_date : today) + 1, 0)

  const shown = country ? trips.filter(t => t.countries.includes(country)) : trips
  const byYear = useMemo(() => {
    const groups = []
    for (const t of shown) {
      const y = t.start_date.slice(0, 4)
      if (!groups.length || groups[groups.length - 1].year !== y) groups.push({ year: y, items: [] })
      groups[groups.length - 1].items.push(t)
    }
    return groups
  }, [shown])

  return (
    <div className="min-h-dvh bg-base overflow-x-clip">
      <AppHeader title="Agenda" />
      <AgendaSwitch current="/travel" />

      <main className="relative pt-[140px] pb-28 px-4 pc:px-8 pc:pb-10">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page">
          {missing ? (
            <EmptyState kicker="Configuration" title="Tables à créer"
              subtitle="Lance le script supabase/travel_migration.sql dans Supabase (SQL Editor) pour activer les voyages." />
          ) : loading && !trips.length ? (
            <div className="h-[380px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : (
            <div className="contents pc:grid pc:grid-cols-2 pc:gap-6 pc:items-start">
              {/* PC : le globe reste à gauche, les voyages défilent à droite */}
              <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0 pc:sticky pc:top-[140px]">
              <section className="rounded-[24px] bg-surface border border-line overflow-hidden">
                <div className="p-4 pb-0 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Voyages</p>
                    <p className="text-[34px] leading-none font-semibold tracking-tight text-dark mt-1.5">
                      <AnimatedNumber value={visited} /><span className="text-[15px] text-muted font-medium ml-1.5">pays visité{visited > 1 ? 's' : ''}</span>
                    </p>
                  </div>
                  <div className="text-right text-[12px] text-muted leading-relaxed pt-1">
                    <p><span className="text-dark font-semibold">{trips.length}</span> voyage{trips.length > 1 ? 's' : ''}</p>
                    <p><span className="text-dark font-semibold">{travelDays}</span> jour{travelDays > 1 ? 's' : ''} sur la route</p>
                  </div>
                </div>
                <Globe colors={colors} selected={country} height={pc ? 460 : 320}
                  onPick={(c) => setCountry(c && countryStatus[c] ? (c === country ? null : c) : null)} />
                <div className="px-4 pb-4 flex items-center gap-3 flex-wrap">
                  {['past', 'current', 'future'].map(k => (
                    <span key={k} className="flex items-center gap-1.5 text-[12px] text-muted">
                      <span className={`w-2.5 h-2.5 rounded-full ${k === 'past' ? 'bg-aurora' : ''}`} style={k === 'past' ? undefined : { background: STATUS[k].color }} />
                      {k === 'past' ? 'Visité' : k === 'current' ? 'En cours' : 'Prévu'}
                    </span>
                  ))}
                  <span className="ml-auto text-[11px] text-accent">{pc ? 'Glisse pour tourner, + et − pour zoomer' : 'Glisse pour tourner, pince pour zoomer'}</span>
                </div>
              </section>

              {country && (
                <button onClick={() => setCountry(null)} style={NOMIN}
                  className="self-start h-8 pl-3 pr-2 rounded-full bg-primary text-on-primary text-[12px] font-semibold flex items-center gap-1.5">
                  <span className="text-[14px] leading-none">{flag(country)}</span>{countryName(country)}
                  <Icon name="close" size={13} />
                </button>
              )}

              </div>

              <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
              {trips.length === 0 ? (
                <EmptyState kicker="Voyages" title="Aucun voyage" subtitle="Ajoute un voyage passé ou à venir : ses pays se colorent sur le globe." />
              ) : (
                byYear.map(g => (
                  <section key={g.year} className="flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                      <span className="h-9 px-4 rounded-full border border-line-strong bg-surface text-[17px] font-semibold tracking-tight text-dark flex items-center">{g.year}</span>
                      <span className="flex-1 h-px bg-line" />
                      <span className="text-[12px] text-muted">{g.items.length} voyage{g.items.length > 1 ? 's' : ''}</span>
                    </div>
                    <div className="relative flex flex-col gap-3 pl-4">
                      <span className="absolute left-[5px] top-2 bottom-2 w-px bg-line-strong" />
                      {g.items.map(t => (
                        <TripCard key={t.id} t={t} mine={t.user_id === user.id} profiles={profiles} onOpen={() => navigate(`/travel/${t.id}`)} />
                      ))}
                    </div>
                  </section>
                ))
              )}
              </div>
            </div>
          )}
        </div>
      </main>

      {!missing && (
        <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto pc-action">
          <button onClick={() => setSheet(true)} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold flex items-center justify-center gap-2">
            <Icon name="plus" size={16} />Nouveau voyage
          </button>
        </div>
      )}

      {sheet && <TripSheet user={user} me={me} onClose={() => setSheet(false)} onSaved={() => { setSheet(false); load() }} />}
    </div>
  )
}
