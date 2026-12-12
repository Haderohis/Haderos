import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@haderos/auth'
import BottomSheet from './BottomSheet'
import { Icon, THEMES, ErrorBox, inputCls, labelCls, primaryBtn } from '../lib/ui'

function pad(n) { return String(n).padStart(2, '0') }

const STEPS = ['Nom', 'Infos', 'Options']

// Création (event absent) ou modification (event fourni) d'une soirée, en 3 étapes.
export default function EventSheet({ event, onClose, onSaved }) {
  const navigate = useNavigate()
  const d = event?.starts_at ? new Date(event.starts_at) : null
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [customTheme, setCustomTheme] = useState(!!event?.theme && !THEMES.includes(event.theme))
  const [f, setF] = useState({
    title: event?.title ?? '',
    date: d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '',
    time: d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '20:00',
    location: event?.location ?? '',
    theme: event?.theme ?? 'Sans thème',
    opt_items: event?.opt_items ?? true,
    opt_sleep: event?.opt_sleep ?? false,
    opt_games: event?.opt_games ?? true,
  })
  const set = (k, v) => setF(prev => ({ ...prev, [k]: v }))

  function next(e) {
    e.preventDefault()
    setError('')
    if (step === 0 && !f.title.trim()) { setError('Donne un nom à ta soirée.'); return }
    if (step < STEPS.length - 1) setStep(step + 1)
    else save()
  }

  async function save() {
    setSaving(true)
    const row = {
      title: f.title.trim(),
      starts_at: f.date ? new Date(`${f.date}T${f.time || '20:00'}`).toISOString() : null,
      location: f.location.trim() || null,
      theme: f.theme.trim() || null,
      opt_items: f.opt_items, opt_sleep: f.opt_sleep, opt_games: f.opt_games,
    }
    const { data, error } = event
      ? await supabase.from('party_events').update(row).eq('id', event.id).select().single()
      : await supabase.from('party_events').insert(row).select().single()
    setSaving(false)
    if (error) { setError(error.message); return }
    onClose()
    if (event) onSaved?.(data)
    else navigate(`/e/${data.id}`, { state: { justCreated: true } })
  }

  const last = step === STEPS.length - 1

  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={next} className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{event ? 'Modifier la soirée' : 'Nouvelle soirée'}</h2>
          <button type="button" aria-label="Fermer" onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-muted"><Icon name="x" size={20} /></button>
        </div>

        <div className="flex gap-1.5" aria-label={`Étape ${step + 1} sur ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1 flex flex-col gap-1">
              <span className={`h-1 rounded-full ${i <= step ? 'bg-primary' : 'bg-soft'}`} />
              <span className={`text-[11px] font-semibold ${i === step ? 'text-primary' : 'text-muted'}`}>{i + 1}. {s}</span>
            </div>
          ))}
        </div>

        {step === 0 && (
          <label className="flex flex-col gap-1.5">
            <span className={labelCls}>Nom de la soirée</span>
            <input className={inputCls} value={f.title} onChange={e => set('title', e.target.value)} placeholder="Ex. : Anniv de Léa" autoFocus />
          </label>
        )}

        {step === 1 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className={labelCls}>Date</span>
                <input type="date" className={inputCls} value={f.date} onChange={e => set('date', e.target.value)} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={labelCls}>Heure</span>
                <input type="time" className={inputCls} value={f.time} onChange={e => set('time', e.target.value)} />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className={labelCls}>Lieu</span>
              <input className={inputCls} value={f.location} onChange={e => set('location', e.target.value)} placeholder="Adresse ou « chez moi »" />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className={labelCls}>Thème</span>
              <div className="flex flex-wrap gap-2">
                {THEMES.map(t => {
                  const on = !customTheme && f.theme === t
                  return (
                    <button type="button" key={t} aria-pressed={on} onClick={() => { setCustomTheme(false); set('theme', t) }}
                      className={`px-3.5 py-2 rounded-full text-[13px] font-medium border-[1.5px] ${on ? 'bg-primary text-white border-primary' : 'bg-white text-muted border-[#ece6f7]'}`}>
                      {t}
                    </button>
                  )
                })}
                <button type="button" aria-pressed={customTheme} onClick={() => { setCustomTheme(true); set('theme', '') }}
                  className={`px-3.5 py-2 rounded-full text-[13px] font-medium border-[1.5px] ${customTheme ? 'bg-primary text-white border-primary' : 'bg-white text-muted border-[#ece6f7]'}`}>
                  + Autre
                </button>
              </div>
              {customTheme && <input className={inputCls} value={f.theme} onChange={e => set('theme', e.target.value)} placeholder="Ton thème" autoFocus />}
            </div>
          </>
        )}

        {step === 2 && (
          <section className="flex flex-col">
            <Toggle icon="bag" title="Qui ramène quoi" sub="Une liste que chacun coche" on={f.opt_items} onChange={v => set('opt_items', v)} />
            <Toggle icon="bed" title="Dormir sur place" sub="Les invités réservent un couchage" on={f.opt_sleep} onChange={v => set('opt_sleep', v)} />
            <Toggle icon="dice" title="Jeux de soirée" sub="Jouer avec les inscrits" on={f.opt_games} onChange={v => set('opt_games', v)} />
          </section>
        )}

        <ErrorBox>{error}</ErrorBox>

        <div className="flex gap-2.5 pt-1">
          {step > 0 && (
            <button type="button" onClick={() => { setError(''); setStep(step - 1) }} className="h-[52px] px-5 rounded-[14px] bg-soft text-primary text-[14px] font-semibold">Retour</button>
          )}
          <button type="submit" disabled={saving} className={`${primaryBtn} flex-1`}>
            {saving ? 'Enregistrement…' : !last ? 'Suivant' : event ? 'Enregistrer' : 'Créer et inviter'}
          </button>
        </div>
      </form>
    </BottomSheet>
  )
}

function Toggle({ icon, title, sub, on, onChange }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className="w-9 h-9 rounded-[10px] bg-soft text-primary flex items-center justify-center"><Icon name={icon} size={18} /></span>
      <span className="flex-1 flex flex-col">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-muted">{sub}</span>
      </span>
      <button type="button" role="switch" aria-label={title} aria-checked={on} onClick={() => onChange(!on)}
        className={`w-[46px] h-7 p-[3px] rounded-full flex shrink-0 transition-colors ${on ? 'bg-primary justify-end' : 'bg-[#d5d3dc] justify-start'}`}>
        <span className="w-[22px] h-[22px] rounded-full bg-white shadow" />
      </button>
    </div>
  )
}
