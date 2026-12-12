import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '@haderos/auth'
import { Page, Header, BackLink, Icon, THEMES, ErrorBox, Spinner, inputCls, labelCls, primaryBtn } from '../lib/ui'

function pad(n) { return String(n).padStart(2, '0') }

export default function CreateEvent() {
  const { id } = useParams() // présent en mode édition
  const navigate = useNavigate()
  const [loading, setLoading] = useState(!!id)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [customTheme, setCustomTheme] = useState(false)
  const [f, setF] = useState({
    title: '', date: '', time: '20:00', location: '', theme: 'Sans thème', message: '',
    opt_items: true, opt_sleep: false, opt_games: true,
  })
  const set = (k, v) => setF(prev => ({ ...prev, [k]: v }))

  useEffect(() => {
    if (!id) return
    supabase.from('party_events').select('*').eq('id', id).single().then(({ data, error }) => {
      if (error) { setError(error.message); setLoading(false); return }
      const d = data.starts_at ? new Date(data.starts_at) : null
      setF({
        title: data.title, location: data.location ?? '', theme: data.theme ?? 'Sans thème', message: data.message ?? '',
        date: d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '',
        time: d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '20:00',
        opt_items: data.opt_items, opt_sleep: data.opt_sleep, opt_games: data.opt_games,
      })
      if (data.theme && !THEMES.includes(data.theme)) setCustomTheme(true)
      setLoading(false)
    })
  }, [id])

  async function submit(e) {
    e.preventDefault()
    if (!f.title.trim()) { setError('Donne un nom à ta soirée.'); return }
    setSaving(true); setError('')
    const starts_at = f.date ? new Date(`${f.date}T${f.time || '20:00'}`).toISOString() : null
    const row = {
      title: f.title.trim(), starts_at, location: f.location.trim() || null, theme: f.theme.trim() || null,
      message: f.message.trim() || null, opt_items: f.opt_items, opt_sleep: f.opt_sleep, opt_games: f.opt_games,
    }
    const q = id
      ? supabase.from('party_events').update(row).eq('id', id).select().single()
      : supabase.from('party_events').insert(row).select().single()
    const { data, error } = await q
    setSaving(false)
    if (error) { setError(error.message); return }
    navigate(`/e/${data.id}`, { replace: true, state: { justCreated: !id } })
  }

  return (
    <Page>
      <Header title={id ? 'Modifier la soirée' : 'Nouvelle soirée'} left={<BackLink to={id ? `/e/${id}` : '/'} />} />
      {loading ? <Spinner /> : (
        <form onSubmit={submit} className="flex-1 flex flex-col">
          <main className="flex-1 flex flex-col gap-4 px-4 pt-3 pb-32">
            <label className="flex flex-col gap-1.5">
              <span className={labelCls}>Nom de la soirée</span>
              <input className={inputCls} value={f.title} onChange={e => set('title', e.target.value)} placeholder="Ex. : Anniv de Léa" autoFocus={!id} />
            </label>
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
              {customTheme && (
                <input className={inputCls} value={f.theme} onChange={e => set('theme', e.target.value)} placeholder="Ton thème" autoFocus />
              )}
            </div>

            <label className="flex flex-col gap-1.5">
              <span className={labelCls}>Message pour les invités</span>
              <textarea rows={3} className={`${inputCls} h-auto py-3 resize-none`} value={f.message} onChange={e => set('message', e.target.value)} placeholder="Dress code, infos pratiques…" />
            </label>

            <section className="flex flex-col bg-white rounded-2xl px-3.5 py-2">
              <h2 className="text-base font-bold pt-2 pb-1">Options</h2>
              <Toggle icon="bag" title="Qui ramène quoi" sub="Une liste que chacun coche" on={f.opt_items} onChange={v => set('opt_items', v)} />
              <Toggle icon="bed" title="Dormir sur place" sub="Les invités réservent un couchage" on={f.opt_sleep} onChange={v => set('opt_sleep', v)} />
              <Toggle icon="dice" title="Jeux de soirée" sub="Jouer avec les inscrits" on={f.opt_games} onChange={v => set('opt_games', v)} />
            </section>
            <ErrorBox>{error}</ErrorBox>
          </main>
          <div className="fixed left-0 right-0 bottom-6 px-4 max-w-lg mx-auto">
            <button type="submit" disabled={saving} className={`${primaryBtn} w-full`}>
              {saving ? 'Enregistrement…' : id ? 'Enregistrer' : 'Créer et inviter'}
            </button>
          </div>
        </form>
      )}
    </Page>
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
