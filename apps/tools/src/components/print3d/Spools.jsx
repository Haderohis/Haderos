import { useMemo, useState } from 'react'
import BottomSheet from '../BottomSheet'
import { usePC } from '../../hooks/usePC'
import EmptyState from '../EmptyState'
import AnimatedNumber from '../AnimatedNumber'
import Pill from '../Pill'
import { AxisRow, TipRow } from '../ChartKit'
import { TextField, SegmentedControl, SubmitButton, FieldLabel } from '../FormFields'
import { DeleteButton, Dot, FormError, SectionTitle, SheetHeader, Spool } from './Parts'
import { COLORS, MATERIALS, consumption, groupSpools, fmtGrams, isLow, parseNum, spoolLabel } from '../../lib/print3d'

const RANGES = [['1m', '30 j'], ['6m', '6 mois'], ['1y', '1 an']]

function Consumption({ jobs }) {
  const [range, setRange] = useState('6m')
  const [by, setBy] = useState('colors')
  const [sel, setSel] = useState(null)
  const data = useMemo(() => consumption(jobs, range), [jobs, range])
  const max = Math.max(...data.buckets.map(b => b.grams), 1)
  const n = data.buckets.length
  const pct = (i) => ((i + 0.5) / n) * 100
  const rows = data[by]
  const every = range === '1m' ? 7 : 1
  return (
    <section className="rounded-[24px] bg-surface border border-line p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Consommation</p>
          <p className="text-[30px] font-semibold tracking-tight text-dark leading-tight"><AnimatedNumber value={data.total} format={fmtGrams} /></p>
        </div>
        <div className="relative flex p-1 rounded-full bg-soft shrink-0">
          <Pill className="inset-y-1 rounded-full bg-elevated border border-line-strong" />
          {RANGES.map(([id, label]) => (
            <button key={id} data-on={range === id} onClick={() => { setRange(id); setSel(null) }} style={{ minWidth: 0, minHeight: 0 }}
              className={`relative h-8 px-3 rounded-full text-[12px] font-semibold ${range === id ? 'text-dark' : 'text-muted'}`}>{label}</button>
          ))}
        </div>
      </div>
      {data.total > 0 ? (
        <>
          <TipRow tip={sel != null ? { pct: pct(sel), label: data.buckets[sel].label, value: fmtGrams(data.buckets[sel].grams) } : null} hint="Touche une barre pour le détail" />
          <div key={range} className="h-[120px] flex items-end border-b border-line">
            {data.buckets.map((b, i) => (
              <button key={b.key} type="button" onClick={() => setSel(sel === i ? null : i)} aria-label={`${b.label} : ${fmtGrams(b.grams)}`}
                className={`flex-1 h-full flex items-end justify-center ${n > 12 ? 'px-[1px]' : 'px-1'}`} style={{ minWidth: 0, minHeight: 0 }}>
                {b.grams > 0 && <span data-vbar className={`block w-full max-w-[24px] rounded-t-[4px] bg-primary transition-opacity ${sel != null && sel !== i ? 'opacity-35' : ''}`} style={{ height: `${Math.max(3, (b.grams / max) * 100)}%` }} />}
              </button>
            ))}
          </div>
          <AxisRow key={`axe-${range}`} minGap={7} labels={data.buckets.map((b, i) => ({ pct: pct(i), text: b.axis })).filter((_, i) => (n - 1 - i) % every === 0)} />
          <div className="relative flex p-1 rounded-full bg-soft mt-5 mb-4">
            <Pill className="inset-y-1 rounded-full bg-elevated border border-line-strong" />
            {[['colors', 'Par couleur'], ['materials', 'Par type']].map(([id, label]) => (
              <button key={id} data-on={by === id} onClick={() => setBy(id)} style={{ minWidth: 0, minHeight: 0 }}
                className={`relative flex-1 h-8 rounded-full text-[12px] font-semibold ${by === id ? 'text-dark' : 'text-muted'}`}>{label}</button>
            ))}
          </div>
          <div key={`${range}-${by}`} className="flex flex-col gap-3">
            {rows.map(r => (
              <div key={r.key}>
                <div className="flex items-center gap-2 text-[13px]">
                  {r.color && <Dot color={r.color} />}
                  <span className="text-dark font-medium truncate">{r.label}</span>
                  {r.sub && <span className="text-muted shrink-0">{r.sub}</span>}
                  <span className="ml-auto text-dark font-semibold shrink-0">{fmtGrams(r.grams)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-soft mt-1.5 overflow-hidden"><div className="bar-fill h-full rounded-full bg-primary" style={{ width: `${(r.grams / rows[0].grams) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </>
      ) : <p className="text-[13px] text-muted mt-3">Rien d’imprimé sur cette période.</p>}
    </section>
  )
}

function Ams({ slots, onOpen, onEmpty }) {
  return (
    <section className="rounded-[24px] bg-surface border border-line p-5">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted mb-3">Dans l’AMS 2</p>
      <div className="grid grid-cols-4 gap-2">
        {slots.map((s, i) => {
          const slot = i + 1
          return (
            <button key={slot} onClick={() => (s ? onOpen(s) : onEmpty(slot))} aria-label={s ? `Emplacement ${slot} : ${s.color_name}, ${spoolLabel(s)}, ${fmtGrams(s.left)}` : `Emplacement ${slot} vide`}
              className={`flex flex-col items-center gap-1.5 min-w-0 ${s ? '' : 'opacity-45'}`}>
              <Spool size={56} color={s?.color} ratio={s ? s.left / s.spool_grams : 0} />
              <span className="text-[12px] font-medium text-dark truncate max-w-full">{s ? s.color_name : 'Vide'}</span>
              {s && <span className="-mt-1 text-[11px] text-muted truncate max-w-full">{spoolLabel(s)}</span>}
              <span className={`text-[11px] ${s && isLow(s) ? 'text-warn font-medium' : 'text-muted'}`}>{s ? fmtGrams(s.left) : `N° ${slot}`}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

// Une bobine identique de 1 kg en plus, en une touche (demande utilisateur)
const MoreButton = ({ spool, onMore }) => (
  <button onClick={() => onMore(spool)} aria-label={`Ajouter 1 kg de ${spool.color_name} ${spoolLabel(spool)}`} style={{ minWidth: 0, minHeight: 0 }}
    className="h-9 px-3 mr-4 shrink-0 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark whitespace-nowrap">+ 1 kg</button>
)

export function SpoolsTab({ spools, jobs, onOpen, onAdd, onMore }) {
  const pc = usePC()
  // Une bobine est soit dans l'AMS, soit dans le stock, jamais dans les deux listes (demande utilisateur)
  const slots = [1, 2, 3, 4].map(slot => spools.find(s => s.ams_slot === slot && !s.finished))
  const others = spools.filter(s => !slots.includes(s))
  const stock = others.filter(s => s.left > 0)
  const done = others.filter(s => s.left <= 0)
  const low = groupSpools(stock).filter(list => list.every(isLow)).length // une bobine d'avance = rien à racheter
  const [open, setOpen] = useState(null) // groupe de bobines identiques déplié
  const groups = new Map()
  for (const s of stock) groups.set(s.material, [...(groups.get(s.material) ?? []), s])
  const row = (s) => (
    <div key={s.id} className="flex items-center border-b border-line last:border-0">
      <button onClick={() => onOpen(s)} className="flex-1 min-w-0 flex items-center gap-3 pl-4 pr-3 py-3 text-left">
        <Spool color={s.color} ratio={s.left / s.spool_grams} size={44} />
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-dark truncate">{s.color_name}</span>
          <span className="block text-[12px] text-muted truncate">{[spoolLabel(s), s.brand].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="text-right shrink-0">
          <span className="block text-[15px] font-semibold text-dark">{s.left > 0 ? fmtGrams(s.left) : 'Terminée'}</span>
          {isLow(s) && <span className="block text-[12px] text-warn font-medium">Bientôt vide</span>}
        </span>
      </button>
      <MoreButton spool={s} onMore={onMore} />
    </div>
  )
  // Bobines identiques : une seule ligne « ×2 », à déplier pour retrouver chacune (demande utilisateur)
  const line = (list) => {
    if (list.length === 1) return row(list[0])
    const [s] = list
    const id = list.map(x => x.id).sort()[0]
    const left = list.reduce((a, x) => a + x.left, 0)
    const brand = list.every(x => x.brand === s.brand) && s.brand
    return (
      <div key={id} className="border-b border-line last:border-0">
        <div className="flex items-center">
          <button onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id} className="flex-1 min-w-0 flex items-center gap-3 pl-4 pr-3 py-3 text-left">
            <Spool color={s.color} ratio={left / list.reduce((a, x) => a + Number(x.spool_grams), 0)} size={44} />
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-2 min-w-0">
                <span className="text-[15px] font-semibold text-dark truncate">{s.color_name}</span>
                <span aria-label={`${list.length} bobines`} className="shrink-0 px-2 py-0.5 rounded-full bg-soft border border-line-strong text-[12px] font-semibold text-dark leading-none">×{list.length}</span>
              </span>
              <span className="block text-[12px] text-muted truncate">{[spoolLabel(s), brand].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="text-right shrink-0">
              <span className="block text-[15px] font-semibold text-dark">{left > 0 ? fmtGrams(left) : 'Terminées'}</span>
              {left > 0 && list.every(isLow) && <span className="block text-[12px] text-warn font-medium">Bientôt vides</span>}
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 -ml-1 text-muted transition-transform ${open === id ? 'rotate-180' : ''}`}><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <MoreButton spool={s} onMore={onMore} />
        </div>
        {open === id && (
          <div className="mx-4 mb-3 rounded-[16px] bg-soft overflow-hidden">
            {list.map((x, i) => (
              <button key={x.id} onClick={() => onOpen(x)} className="w-full flex items-center justify-between gap-3 px-4 py-2.5 border-b border-line last:border-0 text-left text-[13px]">
                <span className="text-dark font-medium">Bobine {i + 1}</span>
                <span className={`font-semibold ${isLow(x) ? 'text-warn' : 'text-dark'}`}>{x.left > 0 ? fmtGrams(x.left) : 'Terminée'}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }
  const finished = done.length > 0 && <><SectionTitle>Terminées</SectionTitle><div className="rounded-[24px] bg-surface border border-line overflow-hidden">{groupSpools(done).map(line)}</div></>
  return (
    <div className="contents pc:grid pc:grid-cols-2 pc:gap-6 pc:items-start pc-grid pc:[grid-template-rows:auto_1fr]">
      {spools.length === 0 ? <EmptyState kicker="Filament" title="Aucune bobine" subtitle="Ajoute tes bobines : chaque impression retire ensuite ses grammes." /> : (
        <>
          <Ams slots={slots} onOpen={onOpen} onEmpty={slot => onAdd({ ams_slot: slot })} />
          <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0 pc:col-start-2 pc:row-start-1 pc:row-span-2">
          <SectionTitle right={low > 0 && <span className="text-[12px] text-warn font-medium">{low} bientôt vide{low > 1 ? 's' : ''}</span>}>
            Stock · {fmtGrams(stock.reduce((a, s) => a + s.left, 0))}
          </SectionTitle>
          {!stock.length && <p className="text-[13px] text-muted px-1">Aucune bobine en réserve.</p>}
          {[...groups].sort((a, b) => b[1].length - a[1].length).map(([material, list]) => (
            <div key={material} className="rounded-[24px] bg-surface border border-line overflow-hidden">
              <div className="flex justify-between px-4 pt-3 text-[12px] text-muted"><span className="font-semibold text-dark">{material}</span><span>{list.length} bobine{list.length > 1 ? 's' : ''} · {fmtGrams(list.reduce((a, s) => a + s.left, 0))}</span></div>
              {groupSpools(list).sort(([a], [b]) => a.color_name.localeCompare(b.color_name, 'fr')).map(line)}
            </div>
          ))}
          {pc && finished}
          </div>
        </>
      )}
      {jobs.length > 0 && <Consumption jobs={jobs} />}
      {!pc && finished}
    </div>
  )
}

/** `spool` : bobine à modifier ; `preset` : valeurs de départ d'une nouvelle. */
export function SpoolSheet({ spool, preset, onClose, onSave, onDelete, onMore }) {
  const base = spool ?? preset
  const [material, setMaterial] = useState(base?.material ?? 'PLA')
  const [finish, setFinish] = useState(base?.finish ?? '')
  const [brand, setBrand] = useState(base?.brand ?? 'Bambu Lab')
  const [name, setName] = useState(base?.color_name ?? '')
  const [color, setColor] = useState(base?.color ?? '#161616')
  const [weight, setWeight] = useState(String(base?.spool_grams ?? 1000))
  const [left, setLeft] = useState(spool ? String(spool.left).replace('.', ',') : '')
  const [count, setCount] = useState('1')
  const [slot, setSlot] = useState(base?.ams_slot ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    const full = parseNum(weight)
    const rest = left.trim() === '' ? full : parseNum(left)
    if (!(full > 0) || rest == null || rest < 0) { setError('Vérifie les poids : ils doivent être en grammes.'); return }
    setBusy(true); setError(null)
    const values = { material, finish: finish.trim() || null, brand: brand.trim() || null, color_name: name.trim(), color, spool_grams: full, ams_slot: rest > 0 ? slot : null }
    // Le reste se calcule (stock de départ − impressions) : corriger le reste, c'est recaler le départ
    if (!spool || rest !== spool.left) Object.assign(values, { start_grams: rest + (spool?.used ?? 0), finished: rest <= 0 })
    const err = await onSave(values, spool ? 1 : Math.min(20, Math.max(1, Math.round(parseNum(count) ?? 1))))
    if (err) { setError(err); setBusy(false) }
  }

  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SheetHeader title={spool ? spool.color_name : 'Nouvelle bobine'} subtitle={spool ? `${fmtGrams(spool.used)} utilisés depuis l’ajout` : null} onClose={onClose} />
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Type</FieldLabel>
          <div className="relative flex flex-wrap gap-2">
            <Pill axis="xy" className="rounded-full bg-primary" />
            {[...new Set([...MATERIALS, material])].map(m => (
              <button key={m} type="button" data-on={material === m} onClick={() => setMaterial(m)} style={{ minHeight: 0 }}
                className={`relative h-9 px-3.5 rounded-full border text-[13px] font-semibold ${material === m ? 'text-on-primary border-transparent' : 'bg-soft text-muted border-line'}`}>{m}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <FieldLabel>Couleur</FieldLabel>
          <div className="grid grid-cols-8 gap-2 justify-items-center">
            {COLORS.map(([label, c]) => (
              <button key={c} type="button" aria-label={label} aria-pressed={color === c} style={{ background: c, minWidth: 0, minHeight: 0 }}
                onClick={() => { if (!name.trim() || COLORS.some(([l]) => l === name)) setName(label); setColor(c) }}
                className={`w-9 h-9 rounded-full border border-line-strong ${color === c ? 'ring-2 ring-dark ring-offset-2 ring-offset-elevated' : ''}`} />
            ))}
          </div>
        </div>
        <div className="flex items-end gap-3">
          <label className="shrink-0 w-12 h-12 rounded-[12px] border border-line-strong overflow-hidden" style={{ background: color }}>
            <input type="color" value={color} onChange={e => setColor(e.target.value.toUpperCase())} className="w-full h-full opacity-0 cursor-pointer" aria-label="Couleur exacte" />
          </label>
          <div className="flex-1 min-w-0"><TextField label="Nom de la couleur" required value={name} onChange={e => setName(e.target.value)} placeholder="Ex. Noir charbon" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3 [&_input]:min-w-0">
          <TextField label="Marque" value={brand} onChange={e => setBrand(e.target.value)} placeholder="Bambu Lab" />
          <TextField label="Finition (facultatif)" value={finish} onChange={e => setFinish(e.target.value)} placeholder="Basic, Matte…" />
          <TextField label="Bobine pleine (g)" inputMode="numeric" value={weight} onChange={e => setWeight(e.target.value)} />
          <TextField label="Il reste (g)" inputMode="decimal" value={left} onChange={e => setLeft(e.target.value)} placeholder={weight || '1000'} />
        </div>
        {!spool && <TextField label="Nombre de bobines identiques" inputMode="numeric" value={count} onChange={e => setCount(e.target.value)} />}
        <SegmentedControl label="Emplacement dans l’AMS 2" value={slot} onChange={setSlot} options={[{ value: null, label: 'Aucun' }, ...[1, 2, 3, 4].map(n => ({ value: n, label: String(n) }))]} />
        <FormError>{error}</FormError>
        <SubmitButton disabled={busy || !name.trim()}>{busy ? 'Enregistrement…' : spool ? 'Enregistrer' : 'Ajouter'}</SubmitButton>
        {spool && (
          <div className="flex gap-2">
            <button type="button" onClick={onMore} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Ajouter 1 kg</button>
            <DeleteButton onDelete={async () => { const err = await onDelete(); if (err) setError(err) }} />
          </div>
        )}
      </form>
    </BottomSheet>
  )
}
