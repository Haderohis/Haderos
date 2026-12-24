import { useEffect, useMemo, useState } from 'react'
import RevealText from '../components/RevealText'
import GoalsCard from '../components/GoalsCard'
import DailyMessage from '../components/DailyMessage'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { toDateStr } from '../lib/date'
import { useHiddenTabs } from '../lib/tabs'
import { addDays, fmtTime } from '../lib/health'
import { useHealthCards } from '../components/HealthCards'
import { usePC } from '../hooks/usePC'
import AppHeader from '../components/AppHeader'
import LiquidShader from '../components/LiquidShader'
import CielHero from '../components/CielHero'
import KoiPond from '../components/KoiPond'
import { CIEL, KOI } from '../lib/palette'

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Home() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const profile = useProfile(user)
  const { isHidden } = useHiddenTabs()

  const today = useMemo(() => new Date(), [])
  const todayStr = toDateStr(today)

  const [todayEvents, setTodayEvents] = useRemembered(`home.today.${todayStr}`, null, { persist: true }) // événements du calendrier aujourd'hui (les miens + partagés)
  const [tomorrowEvents, setTomorrowEvents] = useRemembered(`home.tomorrow.${todayStr}`, [], { persist: true }) // événements qui commencent demain → encart de rappel

  useEffect(() => {
    if (!loading && !user) navigate('/login')
  }, [user, loading])

  useEffect(() => {
    if (!user) return
    supabase
      .from('calendar_events')
      .select('id, title, event_date, end_date, start_time')
      .lte('event_date', todayStr)
      .or(`end_date.gte.${todayStr},and(end_date.is.null,event_date.eq.${todayStr})`)
      .order('start_time', { ascending: true, nullsFirst: true })
      .then(({ data }) => setTodayEvents(data ?? []))
    supabase
      .from('calendar_events')
      .select('id, title, event_date, end_date, start_time')
      .eq('event_date', toDateStr(addDays(today, 1)))
      .order('start_time', { ascending: true, nullsFirst: true })
      .then(({ data }) => setTomorrowEvents(data ?? []))
  }, [user])

  const firstName = profile?.first_name || profile?.display_name || ''
  const health = useHealthCards({ user, today, firstName, morning: true })
  const pc = usePC()
  const dateLabel = today.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  // Encart du haut : shader animé + bonjour
  const hero = (
    <section className="relative h-[210px] pc:h-[260px] rounded-[28px] overflow-hidden border border-line">
      {CIEL ? <CielHero /> : KOI ? <KoiPond /> : <LiquidShader />}
    <div className="voile absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
    {todayEvents && <TodayEventBadge events={todayEvents} onClick={() => navigate('/calendar')} />}
    <div className="relative h-full flex flex-col justify-end p-5">
      <p className="text-[12px] font-medium text-white/70 first-letter:uppercase">{dateLabel}</p>
      <h2 className="accueil-titre text-[34px] leading-[1.05] font-semibold tracking-tight text-white overflow-hidden pb-1.5 -mb-1.5">
        <RevealText text={firstName ? `Bonjour ${firstName}` : 'Bonjour'} wrap />
      </h2>
    </div>
  </section>
  )
  // Mot du jour (partage global, Paramètres → Partage)
  const message = <DailyMessage user={user} profile={profile} />
  // Rappel : événement(s) demain (n'apparaît que s'il y en a)
  const tomorrow = tomorrowEvents.length > 0 && <TomorrowCard events={tomorrowEvents} onClick={() => navigate('/calendar')} />
  // Objectifs (masquable dans Réglages → Onglets)
  const goals = !isHidden('/goals') && <GoalsCard user={user} />

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-base">
      <AppHeader title="Toolbox" />

      <main className="absolute inset-0 overflow-y-auto">
        <div className="px-4 pt-[92px] pb-10 flex flex-col gap-3 max-w-[720px] mx-auto pc-wide pc:grid pc:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] pc:gap-4 pc:items-start">

          {pc ? (
            // PC : ma journée et mes objectifs à gauche, message, rappel et sport à droite
            <>
              <div className="flex flex-col gap-4 min-w-0">
                {hero}
                {health.metrics}
                {goals}
              </div>
              <div className="flex flex-col gap-4 min-w-0">
                {message}
                {tomorrow}
                {health.sport}
              </div>
            </>
          ) : (
            <>
              {hero}
              {message}
              {tomorrow}
              {/* Sommeil, poids, sport (HealthCards, partagé avec l'onglet Santé) */}
              {health.cards}
              {goals}
            </>
          )}
        </div>
      </main>

      {health.sheets}
    </div>
  )
}

// ─── Événement du jour (verre dépoli, en haut à droite de l'encart) ───────────

function TodayEventBadge({ events, onClick }) {
  const first = events[0]
  const more = events.length - 1
  return (
    <div
      onClick={onClick}
      role="button"
      aria-label="Voir le calendrier"
      className="absolute top-3 right-3 z-10 max-w-[62%] min-h-0 min-w-0 cursor-pointer rounded-[16px] px-3 py-2
                 bg-white/10 backdrop-blur-xl border border-white/20 shadow-[0_8px_24px_rgba(0,0,0,0.25)]
                 text-white"
    >
      <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-white/70">
        <span className={`w-1.5 h-1.5 rounded-full ${first ? 'bg-aurora' : 'bg-white/40'}`} />
        Aujourd'hui
      </p>
      {first ? (
        <p className="text-[13px] font-semibold leading-tight truncate mt-0.5">
          {first.start_time && <span className="text-white/70 font-medium">{fmtTime(first.start_time)} · </span>}
          {first.title}
          {more > 0 && <span className="text-white/70 font-medium"> +{more}</span>}
        </p>
      ) : (
        <p className="text-[13px] font-medium leading-tight mt-0.5 text-white/90">Aucun événement</p>
      )}
    </div>
  )
}

// Rappel des événements de demain, entre l'encart du haut et Sommeil / Poids
function TomorrowCard({ events, onClick }) {
  return (
    <button onClick={onClick} className="relative overflow-hidden w-full text-left rounded-[24px] border border-line bg-surface p-4 flex items-center gap-3.5">
      <div className="absolute inset-0 bg-aurora opacity-[0.08] pointer-events-none" />
      <div className="relative w-11 h-11 shrink-0 rounded-full bg-aurora flex items-center justify-center">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      </div>
      <div className="relative flex-1 min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Demain · n’oublie pas</p>
        <div className="mt-0.5 flex flex-col">
          {events.slice(0, 3).map(e => (
            <p key={e.id} className="text-[15px] font-semibold tracking-tight text-dark truncate">
              {e.start_time && <span className="text-muted font-medium">{fmtTime(e.start_time)} · </span>}
              {e.title}
            </p>
          ))}
          {events.length > 3 && <p className="text-[12px] text-muted">+{events.length - 3} autre{events.length - 3 > 1 ? 's' : ''}</p>}
        </div>
      </div>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="relative shrink-0"><path d="M9 18l6-6-6-6" /></svg>
    </button>
  )
}
