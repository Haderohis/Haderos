import { useEffect, useMemo, useRef, useState } from 'react'
import BottomSheet from '../BottomSheet'
import EmptyState from '../EmptyState'
import AnimatedNumber from '../AnimatedNumber'
import { TextField, DateField, SegmentedControl, SubmitButton, FieldLabel } from '../FormFields'
import { DeleteButton, Dot, FormError, ICON, SectionTitle, SheetHeader } from './Parts'
import { fmtDate, fmtDuration, fmtGrams, jobGrams, matchSpool, parseNum, spoolLabel } from '../../lib/print3d'
import { read3mf, thumbnail } from '../../lib/threemf'
import { toDateStr } from '../../lib/date'

const PAGE = 30
const timeOf = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

function Thumb({ src, size = 'w-14 h-14' }) {
  return (
    <span className={`${size} shrink-0 rounded-[12px] bg-soft border border-line overflow-hidden flex items-center justify-center text-muted`}>
      {src ? <img src={src} alt="" className="w-full h-full object-contain" /> : (
        <svg width="24" height="24" viewBox="0 0 24 24" {...ICON} strokeWidth={1.5}><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></svg>
      )}
    </span>
  )
}

export function JobsTab({ jobs, linked, thumbs, onVisible, onOpen }) {
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const month = toDateStr(new Date()).slice(0, 7)
  const current = jobs.filter(j => toDateStr(j.printed_at).slice(0, 7) === month)
  const q = query.trim().toLowerCase()
  const found = q ? jobs.filter(j => [j.title, j.file_name, j.notes, ...(j.filaments ?? []).flatMap(f => [f.material, f.color_name])].some(t => t?.toLowerCase().includes(q))) : jobs
  const visible = found.slice(0, shown)
  useEffect(() => { onVisible(visible.map(j => j.id)) }) // la page ne demande que les images qu'elle n'a pas
  const groups = []
  for (const j of visible) {
    const label = new Date(j.printed_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] })
    groups.at(-1).items.push(j)
  }

  if (!jobs.length) return <EmptyState kicker="Impressions" title="Aucune impression" subtitle={linked ? 'Tes prochaines impressions s’ajouteront ici toutes seules.' : 'Ajoute un fichier .3mf découpé dans Bambu Studio : durée, filament et image se remplissent tout seuls.'} />

  return (
    <>
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
      <section className="rounded-[24px] bg-surface border border-line p-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted mb-3">Ce mois-ci</p>
        <div className="grid grid-cols-3 gap-3">
          {[
            ['Impressions', current.length, undefined],
            ['Durée', current.reduce((a, j) => a + j.duration_minutes, 0) / 60, v => `${Math.round(v)} h`],
            ['Filament', current.reduce((a, j) => a + jobGrams(j), 0), fmtGrams],
          ].map(([label, value, format]) => (
            <div key={label}>
              <p className="text-[24px] font-semibold tracking-tight text-dark leading-none whitespace-nowrap"><AnimatedNumber value={value} format={format} /></p>
              <p className="text-[12px] text-muted mt-1.5">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {jobs.length > 8 && (
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Chercher une impression, un filament…" aria-label="Chercher une impression"
          className="h-11 w-full rounded-full bg-surface border border-line px-4 text-[14px] text-dark placeholder:text-accent outline-none focus:border-line-strong" />
      )}
      </div>

      {/* PC : la liste occupe toute la colonne de droite */}
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0 pc:col-start-2 pc:row-start-1 pc:row-span-2">
      {!found.length && <EmptyState size="sm" kicker="Recherche" title="Rien trouvé" subtitle="Essaie un autre mot." />}

      {groups.map(g => (
        <div key={g.label} className="flex flex-col gap-2">
          <SectionTitle>{g.label}</SectionTitle>
          <div className="rounded-[24px] bg-surface border border-line overflow-hidden">
            {g.items.map(j => (
              <button key={j.id} onClick={() => onOpen(j)} className="w-full flex items-center gap-3 px-4 py-3 border-b border-line last:border-0 text-left">
                <Thumb src={thumbs[j.id]} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold text-dark truncate">{j.title}</span>
                  <span className="block text-[12px] text-muted truncate">
                    {fmtDate(j.printed_at)} · {fmtDuration(j.duration_minutes)} · {fmtGrams(jobGrams(j))}
                    {j.failed && <span className="text-danger font-medium"> · Ratée</span>}
                  </span>
                </span>
                <span className="flex -space-x-1">{(j.filaments ?? []).slice(0, 4).map((f, i) => <Dot key={i} color={f.color} size={14} />)}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {found.length > shown && <button onClick={() => setShown(s => s + PAGE)} className="h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Voir plus</button>}
      </div>
    </>
  )
}

const fromFile = (f, spools) => ({ spool_id: matchSpool(f, spools)?.id ?? '', grams: String(f.grams).replace('.', ','), origin: f })
const fromJob = (f) => ({ spool_id: f.spool_id ?? '', grams: String(f.grams).replace('.', ','), origin: f })

// Lignes du formulaire → jsonb. Sans bobine choisie, on garde le type et la couleur du fichier (rien n'est retiré du stock).
function toFilaments(lines, spools) {
  return lines.map(l => {
    const s = spools.find(x => x.id === l.spool_id)
    const grams = Math.max(0, parseNum(l.grams) ?? 0)
    if (s) return { spool_id: s.id, material: s.material, color_name: s.color_name, color: s.color, grams }
    return { spool_id: null, material: l.origin?.material ?? 'PLA', color_name: l.origin?.color_name ?? null, color: l.origin?.color ?? '#808080', grams }
  }).filter(f => f.grams > 0)
}

const plateJob = (file, plate, filaments, photo, date) => ({
  title: file.plates.length > 1 ? `${file.title} (plateau ${plate.index})` : file.title,
  printed_at: date.toISOString(), duration_minutes: plate.minutes, failed: false, filaments,
  file_name: file.fileName, link: null, notes: null, photo,
})

function SpoolSelect({ value, onChange, spools, outside }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} aria-label="Bobine"
      className="flex-1 min-w-0 h-full bg-transparent text-[14px] text-dark outline-none field-picker">
      <option value="">{outside}</option>
      {spools.filter(s => !s.finished || s.id === value).map(s => (
        <option key={s.id} value={s.id}>{s.color_name} · {spoolLabel(s)}{s.ams_slot ? ` · AMS ${s.ams_slot}` : ''}</option>
      ))}
    </select>
  )
}

/** Impression venue de Bambu Lab : à consulter, seuls le nom et la bobine se modifient (demandes utilisateur). */
export function ImportedSheet({ job, photo, spools, onClose, onSave, onDelete }) {
  const [title, setTitle] = useState(job.title)
  const [filaments, setFilaments] = useState(job.filaments ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const end = new Date(job.printed_at)
  const changed = title.trim() !== job.title || filaments.some((f, i) => f.spool_id !== job.filaments[i].spool_id)
  const choose = (i, id) => setFilaments(fs => fs.map((f, k) => {
    if (k !== i) return f
    const s = spools.find(x => x.id === id)
    return s ? { ...f, spool_id: s.id, material: s.material, color_name: s.color_name, color: s.color } : { ...f, spool_id: null }
  }))
  const sum = (list, id) => list.reduce((a, f) => a + (f.spool_id === id ? Number(f.grams) || 0 : 0), 0)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null)
    const err = await onSave({ title: title.trim(), filaments })
    if (err) { setError(err); setBusy(false) }
  }
  const row = (label, value) => (
    <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-line last:border-0">
      <span className="text-[13px] text-muted shrink-0">{label}</span>
      <span className="text-[14px] font-semibold text-dark text-right">{value}</span>
    </div>
  )
  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SheetHeader title="Impression" subtitle="Importée de Bambu Lab" onClose={onClose} />
        <div className="flex items-end gap-3">
          <Thumb src={photo} size="w-[68px] h-[68px]" />
          <div className="flex-1 min-w-0"><TextField label="Nom" required value={title} onChange={e => setTitle(e.target.value)} /></div>
        </div>
        <div className="rounded-[20px] bg-surface border border-line overflow-hidden">
          {row('Résultat', job.failed ? <span className="text-danger">Ratée</span> : 'Réussie')}
          {row('Terminée', `${end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${timeOf(end)}`)}
          {row('Durée', fmtDuration(job.duration_minutes))}
          {row('Filament', fmtGrams(jobGrams(job)))}
        </div>
        {filaments.length > 0 && (
          <div className="flex flex-col gap-2">
            <FieldLabel>Bobine{filaments.length > 1 ? 's' : ''} utilisée{filaments.length > 1 ? 's' : ''}</FieldLabel>
            {filaments.map((f, i) => {
              const spool = spools.find(s => s.id === f.spool_id)
              const left = spool && f.spool_id !== job.filaments[i].spool_id ? spool.left + (spool.finished ? 0 : sum(job.filaments, spool.id)) : null // changée : ce qu'il y reste avant cette impression
              return (
                <div key={i} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 h-12 rounded-[12px] bg-soft flex items-center gap-2 pl-3">
                      <Dot color={f.color} size={16} />
                      <SpoolSelect value={f.spool_id ?? ''} onChange={id => choose(i, id)} spools={spools} outside={`${job.filaments[i].material} hors stock`} />
                    </div>
                    <span className="w-[64px] shrink-0 text-right text-[14px] font-semibold text-dark">{fmtGrams(Number(f.grams))}</span>
                  </div>
                  {left !== null && sum(filaments, spool.id) > left && <p className="text-[12px] text-warn">Il ne reste que {fmtGrams(left)} sur cette bobine.</p>}
                </div>
              )
            })}
          </div>
        )}
        {job.notes && <p className="text-[13px] text-muted break-words">{job.notes}</p>}
        {/^https?:\/\//i.test(job.link ?? '') && <a href={job.link} target="_blank" rel="noopener noreferrer" className="text-[13px] text-dark underline">Ouvrir le modèle</a>}
        <FormError>{error}</FormError>
        {changed && <SubmitButton disabled={busy || !title.trim()}>{busy ? 'Un instant…' : 'Enregistrer'}</SubmitButton>}
        <div className="flex"><DeleteButton onDelete={async () => { const err = await onDelete(); if (err) setError(err) }} /></div>
      </form>
    </BottomSheet>
  )
}

/** `job` : impression à modifier ; `copy` : même impression refaite (nouvelle date). `onSave(values)` renvoie une erreur ou null. */
export function JobSheet({ job, copy, photo: initialPhoto, spools, onClose, onSave, onDelete, onCopy, onBulk }) {
  const base = job ?? copy
  const when = job ? new Date(job.printed_at) : new Date()
  const [title, setTitle] = useState(base?.title ?? '')
  const [date, setDate] = useState(toDateStr(when))
  const [time, setTime] = useState(timeOf(when))
  const [hours, setHours] = useState(base ? String(Math.floor(base.duration_minutes / 60)) : '')
  const [minutes, setMinutes] = useState(base ? String(base.duration_minutes % 60) : '')
  const [failed, setFailed] = useState(job?.failed ?? false)
  const [lines, setLines] = useState(() => base?.filaments?.length ? base.filaments.map(fromJob) : [{ spool_id: '', grams: '' }])
  const [link, setLink] = useState(base?.link ?? '')
  const [notes, setNotes] = useState(job?.notes ?? '')
  const [photo, setPhoto] = useState() // undefined = inchangée
  const [file, setFile] = useState(null)
  const [plate, setPlate] = useState(null)
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const picker = useRef(null)
  const photoPicker = useRef(null)
  const shownPhoto = photo === undefined ? initialPhoto : photo

  const applyPlate = async (f, p) => {
    setFile(f)
    setPlate(p.index)
    setTitle(plateJob(f, p, [], null, f.date).title)
    if (f.sliced) {
      setHours(String(Math.floor(p.minutes / 60)))
      setMinutes(String(p.minutes % 60))
      setLines(p.filaments.length ? p.filaments.map(x => fromFile(x, spools)) : [{ spool_id: '', grams: '' }])
    }
    setPhoto(p.image ? await thumbnail(p.image).catch(() => null) : null)
  }

  const pickFiles = async (e) => {
    const files = [...e.target.files]
    e.target.value = ''
    if (!files.length) return
    setError(null); setInfo(null); setBusy(true)
    const read = await Promise.all(files.map(f => read3mf(f).catch(() => null)))
    setBusy(false)
    const good = read.filter(Boolean)
    if (!good.length) { setError(files.length > 1 ? 'Aucun de ces fichiers n’est un .3mf lisible.' : 'Ce fichier n’est pas un .3mf lisible.'); return }
    if (files.length > 1) { onBulk(good, files.length - good.length); return }
    if (!good[0].sliced) setInfo('Ce fichier n’a pas été découpé : durée et filament sont à remplir. Dans Bambu Studio, découpe le plateau puis exporte le fichier de découpe.')
    await applyPlate(good[0], good[0].plates[0])
  }

  const setLine = (i, patch) => setLines(ls => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const before = new Map() // déjà compté par cette impression : à ne pas retirer deux fois du reste affiché
  for (const f of job?.filaments ?? []) if (f.spool_id) before.set(f.spool_id, (before.get(f.spool_id) ?? 0) + Number(f.grams))
  const available = (s) => s.left + (s.finished ? 0 : before.get(s.id) ?? 0)
  const needed = new Map()
  for (const l of lines) if (l.spool_id) needed.set(l.spool_id, (needed.get(l.spool_id) ?? 0) + (parseNum(l.grams) ?? 0))
  const missingGrams = lines.some(l => l.spool_id && !(parseNum(l.grams) > 0))

  const submit = async (e) => {
    e.preventDefault()
    if (link.trim() && !/^https?:\/\//i.test(link.trim())) { setError('Le lien doit commencer par https://'); return }
    if (missingGrams) { setError('Indique les grammes utilisés pour chaque bobine choisie.'); return }
    setBusy(true); setError(null)
    const values = {
      title: title.trim(), printed_at: new Date(`${date}T${time || '12:00'}`).toISOString(),
      duration_minutes: Math.max(0, Math.round((parseNum(hours) ?? 0) * 60 + (parseNum(minutes) ?? 0))),
      failed, filaments: toFilaments(lines, spools), link: link.trim() || null, notes: notes.trim() || null,
      file_name: file?.fileName ?? base?.file_name ?? null,
    }
    if (photo !== undefined) values.photo = photo
    else if (copy) values.photo = initialPhoto ?? null
    const err = await onSave(values)
    if (err) { setError(err); setBusy(false) }
  }

  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SheetHeader title={job ? 'Impression' : copy ? 'Refaite' : 'Nouvelle impression'} subtitle={file?.fileName ?? base?.file_name} onClose={onClose} />

        {!job && !copy && (
          <>
            {/* pas de filtre `accept` : Android grise les .3mf, dont il ne connaît pas le type */}
            <input ref={picker} type="file" multiple hidden onChange={pickFiles} />
            <button type="button" onClick={() => picker.current.click()} disabled={busy} className="rounded-[20px] border border-dashed border-line-strong p-4 flex items-center gap-3 text-left disabled:opacity-50">
              <span className="w-10 h-10 shrink-0 rounded-full bg-soft flex items-center justify-center text-dark">
                <svg width="18" height="18" viewBox="0 0 24 24" {...ICON}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-dark">{busy ? 'Lecture…' : file ? 'Choisir un autre fichier' : 'Remplir depuis un fichier .3mf'}</span>
                <span className="block text-[12px] text-muted">Un ou plusieurs fichiers découpés dans Bambu Studio</span>
              </span>
            </button>
          </>
        )}
        {info && <p className="text-[13px] text-muted">{info}</p>}
        {file?.plates.length > 1 && (
          <div className="flex flex-col gap-1">
            <FieldLabel>Plateau imprimé</FieldLabel>
            <div className="flex gap-2 flex-wrap">
              {file.plates.map(p => (
                <button key={p.index} type="button" onClick={() => applyPlate(file, p)} aria-pressed={plate === p.index}
                  className={`h-10 min-w-[44px] px-3 rounded-full text-[13px] font-semibold ${plate === p.index ? 'bg-primary text-on-primary' : 'bg-soft text-muted'}`}>{p.index}</button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-end gap-3">
          <input ref={photoPicker} type="file" accept="image/*" hidden onChange={async e => {
            const f = e.target.files[0]; e.target.value = ''
            if (f) try { setPhoto(await thumbnail(f)) } catch { setError('Cette photo n’a pas pu être lue.') }
          }} />
          <button type="button" onClick={() => photoPicker.current.click()} aria-label="Changer la photo"><Thumb src={shownPhoto} size="w-[68px] h-[68px]" /></button>
          <div className="flex-1 min-w-0"><TextField label="Nom" required value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex. Support de casque" /></div>
        </div>

        <SegmentedControl label="Résultat" options={[{ value: false, label: 'Réussie' }, { value: true, label: 'Ratée' }]} value={failed} onChange={setFailed} />
        {failed && <p className="text-[12px] text-muted -mt-2">Corrige la durée et les grammes si elle s’est arrêtée avant la fin.</p>}

        <div className="grid grid-cols-2 gap-3">
          <DateField label="Date" value={date} onChange={e => setDate(e.target.value)} />
          <TextField label="Heure de fin" type="time" value={time} onChange={e => setTime(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3 [&_input]:min-w-0">
          <TextField label="Durée (heures)" inputMode="numeric" value={hours} onChange={e => setHours(e.target.value)} placeholder="0" />
          <TextField label="Minutes" inputMode="numeric" value={minutes} onChange={e => setMinutes(e.target.value)} placeholder="0" />
        </div>

        <div className="flex flex-col gap-2">
          <FieldLabel>Filament utilisé</FieldLabel>
          {lines.map((l, i) => {
            const spool = spools.find(s => s.id === l.spool_id)
            const over = spool && needed.get(spool.id) > available(spool)
            const color = spool?.color ?? l.origin?.color
            return (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0 h-12 rounded-[12px] bg-soft flex items-center gap-2 pl-3">
                    {color && <Dot color={color} size={16} />}
                    <SpoolSelect value={l.spool_id} onChange={id => setLine(i, { spool_id: id })} spools={spools} outside={l.origin ? `${l.origin.material} hors stock` : 'Hors stock'} />
                  </div>
                  <div className="w-[88px] shrink-0 h-12 rounded-[12px] bg-soft flex items-center px-3 gap-1">
                    <input inputMode="decimal" value={l.grams} onChange={e => setLine(i, { grams: e.target.value })} placeholder="0" aria-label="Grammes utilisés"
                      className="w-full min-w-0 bg-transparent text-right text-[14px] font-semibold text-dark outline-none placeholder:text-accent" />
                    <span className="text-[13px] text-muted">g</span>
                  </div>
                  {lines.length > 1 && (
                    <button type="button" onClick={() => setLines(ls => ls.filter((_, k) => k !== i))} className="w-9 h-9 shrink-0 rounded-full text-muted flex items-center justify-center" style={{ minWidth: 0, minHeight: 0 }} aria-label="Retirer ce filament">
                      <svg width="14" height="14" viewBox="0 0 24 24" {...ICON} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                  )}
                </div>
                {spool && (over
                  ? <p className="text-[12px] text-warn">Il ne reste que {fmtGrams(available(spool))} sur cette bobine.</p>
                  : <p className="text-[12px] text-muted">Il en restera {fmtGrams(available(spool) - needed.get(spool.id))}</p>)}
              </div>
            )
          })}
          <button type="button" onClick={() => setLines(ls => [...ls, { spool_id: '', grams: '' }])} className="h-10 rounded-full bg-soft text-dark text-[13px] font-semibold">Ajouter un filament</button>
        </div>

        <TextField label="Lien du modèle (facultatif)" type="url" value={link} onChange={e => setLink(e.target.value)} placeholder="https://makerworld.com/…" />
        {/^https?:\/\//i.test(job?.link ?? '') && <a href={job.link} target="_blank" rel="noopener noreferrer" className="text-[13px] text-dark underline -mt-2">Ouvrir le modèle</a>}
        <TextField label="Notes (facultatif)" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Réglages, défauts…" />

        <FormError>{error}</FormError>
        <SubmitButton disabled={busy || !title.trim() || !date}>{busy ? 'Un instant…' : 'Enregistrer'}</SubmitButton>
        {job && (
          <div className="flex gap-2">
            <button type="button" onClick={onCopy} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Je l’ai refaite</button>
            <DeleteButton onDelete={async () => { const err = await onDelete(); if (err) setError(err) }} />
          </div>
        )}
      </form>
    </BottomSheet>
  )
}

// Plusieurs fichiers d'un coup, pour reprendre l'historique
export function BulkSheet({ files, unread, spools, onClose, onSave }) {
  const rows = useMemo(() => files.flatMap((file, i) => file.plates.map(plate => ({ id: `${i}-${plate.index}`, file, plate }))), [files])
  const [off, setOff] = useState(() => new Set())
  const [stock, setStock] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const chosen = rows.filter(r => !off.has(r.id))
  const toggle = (id) => setOff(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })

  const save = async () => {
    setBusy(true); setError(null)
    const values = []
    for (const { file, plate } of chosen) {
      const lines = plate.filaments.map(f => (stock ? fromFile(f, spools) : { ...fromFile(f, []), spool_id: '' }))
      const photo = plate.image ? await thumbnail(plate.image).catch(() => null) : null
      values.push(plateJob(file, plate, toFilaments(lines, spools), photo, file.date))
    }
    const err = await onSave(values)
    if (err) { setError(err); setBusy(false) }
  }

  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title="Plusieurs impressions" subtitle="Datées du jour où chaque fichier a été enregistré. Tu peux corriger ensuite." onClose={onClose} />
      {unread > 0 && <p className="text-[13px] text-warn">{unread} fichier{unread > 1 ? 's' : ''} illisible{unread > 1 ? 's' : ''}, ignoré{unread > 1 ? 's' : ''}.</p>}
      <div className="rounded-[20px] bg-surface border border-line overflow-hidden">
        {rows.map(({ id, file, plate }) => (
          <label key={id} className="flex items-center gap-3 px-4 py-3 border-b border-line last:border-0">
            <input type="checkbox" checked={!off.has(id)} onChange={() => toggle(id)} className="w-5 h-5 shrink-0 accent-[rgb(var(--color-primary))]" />
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-semibold text-dark truncate">{plateJob(file, plate, [], null, file.date).title}</span>
              <span className="block text-[12px] text-muted">{fmtDate(file.date)} · {file.sliced ? `${fmtDuration(plate.minutes)} · ${fmtGrams(plate.filaments.reduce((a, f) => a + f.grams, 0))}` : 'non découpé, à compléter'}</span>
            </span>
          </label>
        ))}
      </div>
      <SegmentedControl label="Retirer ce filament du stock actuel ?" options={[{ value: false, label: 'Non, déjà ancien' }, { value: true, label: 'Oui' }]} value={stock} onChange={setStock} />
      <FormError>{error}</FormError>
      <SubmitButton onClick={save} disabled={busy || !chosen.length}>{busy ? 'Enregistrement…' : `Enregistrer ${chosen.length} impression${chosen.length > 1 ? 's' : ''}`}</SubmitButton>
    </BottomSheet>
  )
}
