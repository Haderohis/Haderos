import { useState, useEffect, useMemo, useCallback } from 'react'
import ContentSwap from '../components/ContentSwap'
import Pill from '../components/Pill'
import TopTabs from '../components/TopTabs'
import EmptyState from '../components/EmptyState'
import { usePC } from '../hooks/usePC'
import AppHeader from '../components/AppHeader'
import BottomSheet from '../components/BottomSheet'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { toDateStr } from '../lib/date'
import { scrollToTop } from '../lib/scroll'
import { teinte } from '../lib/palette'

// ─── Constantes & helpers ────────────────────────────────────────────────────

const TABS = [
  { key: 'frigo', label: 'Frigo' },
  { key: 'courses', label: 'Courses' },
  { key: 'repas', label: 'Repas' },
]

const UNITS = ['pcs', 'g', 'kg', 'ml', 'L']

const MEAL_TYPES = [
  { key: 'petit_dej', label: 'Petit-déj' },
  { key: 'dejeuner', label: 'Déjeuner' },
  { key: 'diner', label: 'Dîner' },
  { key: 'collation', label: 'Collation' },
]

const CORAL = teinte('#FF5A5F')
const SOON_DAYS = 3

const norm = s => (s ?? '').trim().toLowerCase()

function fmtQty(q) {
  const n = Number(q) || 0
  return (Math.round(n * 100) / 100).toLocaleString('fr-FR')
}

function qtyLabel(q, unit) {
  if (q == null || q === '') return ''
  return `${fmtQty(q)} ${unit || 'pcs'}`
}

function parseNum(v) {
  if (v === '' || v == null) return null
  const n = parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

function stepFor(unit) {
  if (unit === 'g' || unit === 'ml') return 50
  if (unit === 'kg' || unit === 'L') return 0.1
  return 1
}

function round2(n) {
  return Math.round(n * 100) / 100
}

function daysUntil(dateStr) {
  if (!dateStr) return null
  const today = new Date(toDateStr(new Date()) + 'T00:00:00')
  const d = new Date(dateStr + 'T00:00:00')
  return Math.round((d - today) / 86400000)
}

function expiryText(dateStr) {
  const n = daysUntil(dateStr)
  if (n == null) return null
  if (n < 0) return n === -1 ? 'Périmé hier' : `Périmé depuis ${-n} j`
  if (n === 0) return "Périme aujourd'hui"
  if (n === 1) return 'Périme demain'
  if (n <= SOON_DAYS) return `Périme dans ${n} j`
  return `Jusqu'au ${new Date(dateStr + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`
}

function dayTitle(dateStr) {
  const n = daysUntil(dateStr)
  if (n === 0) return "Aujourd'hui"
  if (n === -1) return 'Hier'
  if (n === 1) return 'Demain'
  const s = new Date(dateStr + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function isMissingTable(error) {
  if (!error) return false
  return error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? '')
}

// ─── Petits composants ──────────────────────────────────────────────────────

function Segmented({ value, onChange, options }) {
  return (
    <div className="relative flex p-1 rounded-full bg-surface border border-line">
      <Pill className="inset-y-1 rounded-full bg-primary" />
      {options.map(o => (
        <button
          key={o.key}
          data-on={value === o.key}
          onClick={() => onChange(o.key)}
          className={`relative flex-1 rounded-full h-8 text-[12px] font-semibold transition-colors ${value === o.key ? 'text-on-primary' : 'text-muted'}`}
          style={{ minWidth: 0, minHeight: 0 }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function UnitChips({ value, onChange }) {
  return (
    <div className="relative flex gap-1.5">
      <Pill axis="xy" className="rounded-full bg-primary" />
      {UNITS.map(u => (
        <button
          key={u}
          type="button"
          data-on={value === u}
          onClick={() => onChange(u)}
          className={`relative h-8 px-3 rounded-full text-[12px] font-semibold border ${value === u ? 'text-on-primary border-transparent' : 'bg-soft text-muted border-line'}`}
          style={{ minWidth: 0, minHeight: 0 }}
        >
          {u}
        </button>
      ))}
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}

const inputCls = 'h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark placeholder:text-muted/60 outline-none focus:border-line-strong'

function SectionTitle({ children, right }) {
  return (
    <div className="pc-full flex items-center justify-between px-1 pt-1">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{children}</p>
      {right}
    </div>
  )
}

function Avatar({ name, tone }) {
  const letter = (name ?? '?').trim().charAt(0).toUpperCase() || '?'
  return (
    <div
      className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[15px] font-semibold border border-line bg-soft text-dark"
      style={tone ? { color: tone, borderColor: tone + '66' } : undefined}
    >
      {letter}
    </div>
  )
}

const ICON = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }

function CartIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...ICON}>
      <circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" />
      <path d="M2.5 3.5h2.6l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.4a1.6 1.6 0 0 0 1.6-1.2l1.6-6.8H6.2" />
    </svg>
  )
}

function CheckIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...ICON} strokeWidth={2.6}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  )
}

function BottomButton({ children, onClick, disabled }) {
  return (
    <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto pc-action">
      <button
        onClick={onClick}
        disabled={disabled}
        className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold disabled:opacity-40"
      >
        {children}
      </button>
    </div>
  )
}

function SheetHeader({ title, subtitle, onClose }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-[20px] font-semibold tracking-tight text-dark">{title}</p>
        {subtitle && <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>}
      </div>
      <button onClick={onClose} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted" style={{ minWidth: 0, minHeight: 0 }} aria-label="Fermer">
        <svg width="16" height="16" viewBox="0 0 24 24" {...ICON} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )
}

// ─── Frigo ──────────────────────────────────────────────────────────────────

function PantryRow({ item, onOpen, onToList, onList }) {
  const n = daysUntil(item.expires_on)
  const expired = n != null && n < 0
  const soon = n != null && n >= 0 && n <= SOON_DAYS
  const empty = Number(item.quantity) <= 0
  const exp = expiryText(item.expires_on)
  return (
    <div className="flex items-center gap-3 px-4 py-3 border-b border-line last:border-0">
      <button onClick={onOpen} className="flex items-center gap-3 flex-1 min-w-0 text-left" style={{ minHeight: 0 }}>
        <Avatar name={item.name} tone={expired ? CORAL : undefined} />
        <div className="min-w-0 flex-1">
          <p className={`text-[15px] font-semibold truncate ${empty ? 'text-muted' : 'text-dark'}`}>{item.name}</p>
          <p className="text-[12px] text-muted truncate">
            <span className="text-dark/80 font-medium">{empty ? 'Épuisé' : qtyLabel(item.quantity, item.unit)}</span>
            {exp && !empty && (
              <>
                <span className="mx-1.5 opacity-50">·</span>
                <span className={soon ? 'text-aurora font-medium' : ''} style={expired ? { color: CORAL, fontWeight: 500 } : undefined}>{exp}</span>
              </>
            )}
          </p>
        </div>
      </button>
      <button
        onClick={onToList}
        disabled={onList}
        className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center border ${onList ? 'bg-primary/15 border-transparent text-primary' : 'bg-soft border-line text-muted'}`}
        style={{ minWidth: 0, minHeight: 0 }}
        aria-label={onList ? 'Déjà dans la liste de courses' : 'Ajouter à la liste de courses'}
        title={onList ? 'Déjà dans la liste' : 'Ajouter aux courses'}
      >
        {onList ? <CheckIcon size={16} /> : <CartIcon />}
      </button>
    </div>
  )
}

function FridgeTab({ pantry, shopping, onOpen, onToList }) {
  const pc = usePC()
  const onListIds = useMemo(() => {
    const ids = new Set()
    const names = new Set()
    shopping.forEach(s => { if (s.pantry_item_id) ids.add(s.pantry_item_id); names.add(norm(s.name)) })
    return { ids, names }
  }, [shopping])
  const isOnList = it => onListIds.ids.has(it.id) || onListIds.names.has(norm(it.name))

  const inStock = pantry.filter(p => Number(p.quantity) > 0)
  const urgent = inStock
    .filter(p => { const n = daysUntil(p.expires_on); return n != null && n <= SOON_DAYS })
    .sort((a, b) => a.expires_on.localeCompare(b.expires_on))
  const urgentIds = new Set(urgent.map(p => p.id))
  const rest = inStock.filter(p => !urgentIds.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const empty = pantry.filter(p => Number(p.quantity) <= 0).sort((a, b) => a.name.localeCompare(b.name, 'fr'))

  if (pantry.length === 0) {
    return <EmptyState kicker="Frigo" title="Frigo vide" subtitle="Ajoute ce que tu as sous la main, ou valide une liste de courses pour le remplir." />
  }

  const list = items => (
    <div className="rounded-[24px] bg-surface border border-line overflow-hidden">
      {items.map(it => (
        <PantryRow key={it.id} item={it} onOpen={() => onOpen(it)} onToList={() => onToList(it)} onList={isOnList(it)} />
      ))}
    </div>
  )

  const empties = empty.length > 0 && (<><SectionTitle>Épuisés</SectionTitle>{list(empty)}</>)

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2 pc:gap-4">
        {[
          { label: 'En stock', value: inStock.length },
          { label: 'À consommer', value: urgent.length, accent: urgent.length > 0 },
          { label: 'Épuisés', value: empty.length },
        ].map(s => (
          <div key={s.label} className="rounded-[20px] bg-surface border border-line px-3 py-3">
            <p className={`text-[22px] font-semibold tracking-tight leading-none ${s.accent ? 'text-aurora w-fit' : 'text-dark'}`}>{s.value}</p>
            <p className="text-[11px] text-muted mt-1.5">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="contents pc:grid pc:grid-cols-2 pc:gap-4 pc:items-start pc-grid">
        {(urgent.length > 0 || empty.length > 0) && (
          <div className="contents pc:flex pc:flex-col pc:gap-3 pc:min-w-0">
            {urgent.length > 0 && (<><SectionTitle>À consommer vite</SectionTitle>{list(urgent)}</>)}
            {pc && empties}
          </div>
        )}
        {rest.length > 0 && (
          <div className="contents pc:flex pc:flex-col pc:gap-3 pc:min-w-0"><SectionTitle>Dans le frigo</SectionTitle>{list(rest)}</div>
        )}
      </div>
      {!pc && empties}
    </div>
  )
}

function PantrySheet({ item, onClose, onSave, onDelete, onToList, onList }) {
  const isNew = !item?.id
  const [name, setName] = useState(item?.name ?? '')
  const [qty, setQty] = useState(item?.quantity != null ? String(item.quantity).replace('.', ',') : '1')
  const [unit, setUnit] = useState(item?.unit ?? 'pcs')
  const [exp, setExp] = useState(item?.expires_on ?? '')
  const [saving, setSaving] = useState(false)

  const submit = async e => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    await onSave({ name: name.trim(), quantity: Math.max(0, parseNum(qty) ?? 0), unit, expires_on: exp || null })
    setSaving(false)
  }

  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SheetHeader title={isNew ? 'Ajouter au frigo' : item.name} subtitle={isNew ? null : 'Modifier le stock'} onClose={onClose} />
        <Field label="Produit">
          <input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Ex. Yaourts, Poulet, Lait…" autoFocus={isNew} />
        </Field>
        <Field label="Quantité">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setQty(q => String(Math.max(0, round2((parseNum(q) ?? 0) - stepFor(unit)))).replace('.', ','))} className="w-11 h-11 shrink-0 rounded-[14px] bg-soft border border-line text-dark text-[20px]">−</button>
            <input className={inputCls + ' text-center font-semibold'} inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} />
            <button type="button" onClick={() => setQty(q => String(round2((parseNum(q) ?? 0) + stepFor(unit))).replace('.', ','))} className="w-11 h-11 shrink-0 rounded-[14px] bg-soft border border-line text-dark text-[20px]">+</button>
          </div>
        </Field>
        <UnitChips value={unit} onChange={setUnit} />
        <Field label="Date de péremption (facultatif)">
          <input type="date" className={inputCls + ' field-picker'} value={exp} onChange={e => setExp(e.target.value)} />
        </Field>
        <button type="submit" disabled={saving || !name.trim()} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
          {saving ? 'Enregistrement…' : isNew ? 'Ajouter' : 'Enregistrer'}
        </button>
        {!isNew && (
          <div className="flex gap-2">
            <button type="button" onClick={onToList} disabled={onList} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
              {onList ? <CheckIcon /> : <CartIcon size={16} />}
              {onList ? 'Dans la liste' : 'Ajouter aux courses'}
            </button>
            <button type="button" onClick={onDelete} className="h-11 px-5 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>
              Supprimer
            </button>
          </div>
        )}
      </form>
    </BottomSheet>
  )
}

// ─── Courses ────────────────────────────────────────────────────────────────

function ShoppingTab({ shopping, pantry, onAdd, onToggle, onRemove }) {
  const [name, setName] = useState('')
  const pantryByName = useMemo(() => new Map(pantry.map(p => [norm(p.name), p])), [pantry])
  const suggestions = useMemo(() => {
    const q = norm(name)
    if (!q) return []
    const listed = new Set(shopping.map(s => norm(s.name)))
    return pantry.filter(p => norm(p.name).includes(q) && !listed.has(norm(p.name)) && norm(p.name) !== q).slice(0, 4)
  }, [name, pantry, shopping])

  const submit = e => {
    e.preventDefault()
    if (!name.trim()) return
    onAdd(name.trim())
    setName('')
  }

  const todo = shopping.filter(s => !s.checked)
  const done = shopping.filter(s => s.checked)

  const row = s => {
    const stock = s.pantry_item_id ? pantry.find(p => p.id === s.pantry_item_id) : pantryByName.get(norm(s.name))
    return (
      <div key={s.id} className="flex items-center gap-3 px-4 py-3 border-b border-line last:border-0">
        <button
          onClick={() => onToggle(s)}
          className={`w-7 h-7 shrink-0 rounded-full border-2 flex items-center justify-center ${s.checked ? 'bg-primary border-transparent text-on-primary' : 'border-line-strong text-transparent'}`}
          style={{ minWidth: 0, minHeight: 0 }}
          aria-label={s.checked ? 'Décocher' : 'Cocher'}
        >
          <CheckIcon />
        </button>
        <button onClick={() => onToggle(s)} className="flex-1 min-w-0 text-left" style={{ minHeight: 0 }}>
          <p className={`text-[15px] font-semibold truncate ${s.checked ? 'text-muted line-through' : 'text-dark'}`}>{s.name}</p>
          <p className="text-[12px] text-muted truncate">
            {s.quantity != null ? qtyLabel(s.quantity, s.unit) : stock ? (Number(stock.quantity) > 0 ? `Reste ${qtyLabel(stock.quantity, stock.unit)}` : 'Épuisé') : 'Nouveau produit'}
          </p>
        </button>
        <button onClick={() => onRemove(s)} className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-muted" style={{ minWidth: 0, minHeight: 0 }} aria-label="Retirer de la liste">
          <svg width="14" height="14" viewBox="0 0 24 24" {...ICON} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={submit} className="relative">
        <div className="flex items-center gap-2 rounded-full bg-surface border border-line pl-4 pr-1.5 h-12">
          <CartIcon size={18} />
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Ajouter à la liste…"
            className="flex-1 min-w-0 bg-transparent text-[15px] text-dark placeholder:text-muted/60 outline-none"
          />
          <button type="submit" disabled={!name.trim()} className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center disabled:opacity-30" style={{ minWidth: 0, minHeight: 0 }} aria-label="Ajouter">
            <svg width="16" height="16" viewBox="0 0 24 24" {...ICON} strokeWidth={2.4}><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        {suggestions.length > 0 && (
          <div className="flex gap-1.5 flex-wrap mt-2 px-1">
            {suggestions.map(p => (
              <button key={p.id} type="button" onClick={() => { onAdd(p.name, p); setName('') }} className="h-8 px-3 rounded-full bg-soft border border-line text-[12px] text-dark" style={{ minWidth: 0, minHeight: 0 }}>
                {p.name}
              </button>
            ))}
          </div>
        )}
      </form>

      {shopping.length === 0 && (
        <EmptyState kicker="Courses" title="Liste vide" subtitle="Ajoute un produit ici, ou touche le caddie d'un produit du frigo quand il en manque." />
      )}

      <div className="contents pc:grid pc:grid-cols-2 pc:gap-4 pc:items-start pc-grid">
      {todo.length > 0 && (
        <div className="contents pc:flex pc:flex-col pc:gap-3 pc:min-w-0">
          <SectionTitle>À acheter · {todo.length}</SectionTitle>
          <div className="rounded-[24px] bg-surface border border-line overflow-hidden">{todo.map(row)}</div>
        </div>
      )}
      {done.length > 0 && (
        <div className="contents pc:flex pc:flex-col pc:gap-3 pc:min-w-0">
          <SectionTitle>Dans le panier · {done.length}</SectionTitle>
          <div className="rounded-[24px] bg-surface border border-line overflow-hidden">{done.map(row)}</div>
        </div>
      )}
      </div>
    </div>
  )
}

function ValidateSheet({ items, pantry, onClose, onConfirm }) {
  const [rows, setRows] = useState(() => items.map(s => {
    const stock = s.pantry_item_id ? pantry.find(p => p.id === s.pantry_item_id) : pantry.find(p => norm(p.name) === norm(s.name))
    return {
      id: s.id,
      name: s.name,
      pantry_item_id: stock?.id ?? null,
      qty: s.quantity != null ? String(s.quantity).replace('.', ',') : '1',
      unit: stock?.unit ?? s.unit ?? 'pcs',
      exp: '',
    }
  }))
  const [saving, setSaving] = useState(false)
  const set = (i, patch) => setRows(r => r.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const confirm = async () => {
    setSaving(true)
    await onConfirm(rows.map(r => ({ ...r, quantity: Math.max(0, parseNum(r.qty) ?? 0), expires_on: r.exp || null })))
    setSaving(false)
  }

  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title="Valider les courses" subtitle="Quantités achetées et dates de péremption, puis tout part au frigo." onClose={onClose} />
      <div className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <div key={r.id} className="rounded-[20px] bg-surface border border-line p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-dark truncate">{r.name}</p>
              {r.pantry_item_id && <span className="text-[11px] text-muted shrink-0">déjà au frigo</span>}
            </div>
            <div className="flex gap-2">
              <input
                inputMode="decimal"
                value={r.qty}
                onChange={e => set(i, { qty: e.target.value })}
                className="h-10 w-20 shrink-0 rounded-[12px] bg-soft border border-line px-2 text-center text-[15px] font-semibold text-dark outline-none"
                aria-label={`Quantité de ${r.name}`}
              />
              <select
                value={r.unit}
                onChange={e => set(i, { unit: e.target.value })}
                className="h-10 w-[84px] shrink-0 rounded-[12px] bg-soft border border-line pl-3 text-[14px] text-dark outline-none field-picker field-picker-sm"
                aria-label={`Unité de ${r.name}`}
              >
                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
              <input
                type="date"
                value={r.exp}
                onChange={e => set(i, { exp: e.target.value })}
                className="h-10 flex-1 min-w-0 rounded-[12px] bg-soft border border-line pl-3 text-[14px] text-dark outline-none field-picker field-picker-sm"
                aria-label={`Péremption de ${r.name}`}
              />
            </div>
          </div>
        ))}
      </div>
      <button onClick={confirm} disabled={saving} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Rangement…' : `Ranger ${rows.length} produit${rows.length > 1 ? 's' : ''} au frigo`}
      </button>
    </BottomSheet>
  )
}

// ─── Repas ──────────────────────────────────────────────────────────────────

// Repères de portions par repas (anciennement le « i » de la page Sport)
const PORTIONS = [
  { label: 'Riz (cru)', qty: '80–90 g', kind: 'Féculents' },
  { label: 'Pâtes (crues)', qty: '80–90 g', kind: 'Féculents' },
  { label: 'Quinoa (cru)', qty: '70–80 g', kind: 'Féculents' },
  { label: 'Poulet', qty: '150–180 g', kind: 'Protéines' },
  { label: 'Viande hachée', qty: '150–170 g', kind: 'Protéines' },
  { label: 'Poisson blanc', qty: '150–180 g', kind: 'Protéines' },
]

function PortionsCard() {
  const [open, setOpen] = useState(() => localStorage.getItem('kitchen_portions_open') === '1')
  const toggle = () => setOpen(o => { localStorage.setItem('kitchen_portions_open', o ? '0' : '1'); return !o })
  return (
    <div className="rounded-[24px] bg-surface border border-line overflow-hidden">
      <button onClick={toggle} className="w-full flex items-center gap-3 p-4 text-left">
        <span className="w-10 h-10 shrink-0 rounded-full bg-soft flex items-center justify-center">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-dark))" strokeWidth="1.8" strokeLinecap="round"><path d="M4 11h16a8 8 0 01-16 0zM12 4v3M8 5.5l1 2M16 5.5l-1 2" /></svg>
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold tracking-tight text-dark">Portions par repas</span>
          <span className="block text-[12px] text-muted">Repères féculents et protéines</span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="rgb(var(--color-muted))" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z" /></svg>
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-2 px-4 pb-4">
          {PORTIONS.map(p => (
            <div key={p.label} className="rounded-[16px] bg-soft px-3 py-2.5">
              <p className="text-[11px] text-muted">{p.kind}</p>
              <p className="text-[13px] font-medium text-dark leading-tight">{p.label}</p>
              <p className="text-[15px] font-semibold text-aurora">{p.qty}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function MealsTab({ meals, onOpen }) {
  if (meals.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <PortionsCard />
        <EmptyState kicker="Repas" title="Aucun repas" subtitle="Compose un repas avec ce qu'il y a dans le frigo : les quantités utilisées sont retirées du stock." />
      </div>
    )
  }
  const groups = []
  meals.forEach(m => {
    const g = groups[groups.length - 1]
    if (g && g.date === m.meal_date) g.items.push(m)
    else groups.push({ date: m.meal_date, items: [m] })
  })
  const typeOrder = Object.fromEntries(MEAL_TYPES.map((t, i) => [t.key, i]))
  return (
    <div className="flex flex-col gap-3">
      <PortionsCard />
      {groups.map(g => (
        <div key={g.date} className="flex flex-col gap-2 pc:grid pc:grid-cols-2 xl:grid-cols-3 pc:gap-3 pc:items-start">
          <SectionTitle>{dayTitle(g.date)}</SectionTitle>
          {[...g.items].sort((a, b) => (typeOrder[a.meal_type] ?? 9) - (typeOrder[b.meal_type] ?? 9)).map(m => (
            <button key={m.id} onClick={() => onOpen(m)} className="text-left rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[16px] font-semibold text-dark truncate">{m.name}</p>
                <span className="shrink-0 h-6 px-2.5 rounded-full bg-soft border border-line text-[11px] font-medium text-muted flex items-center">
                  {MEAL_TYPES.find(t => t.key === m.meal_type)?.label ?? m.meal_type}
                </span>
              </div>
              {(m.ingredients ?? []).length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {m.ingredients.map((ing, i) => (
                    <span key={i} className="h-7 px-2.5 rounded-full bg-elevated border border-line text-[12px] text-dark flex items-center gap-1">
                      {ing.name}
                      <span className="text-muted">{qtyLabel(ing.quantity, ing.unit)}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-muted">Sans ingrédient du frigo</p>
              )}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

function MealSheet({ pantry, onClose, onSave }) {
  const hour = new Date().getHours()
  const [name, setName] = useState('')
  const [date, setDate] = useState(toDateStr(new Date()))
  const [type, setType] = useState(hour < 11 ? 'petit_dej' : hour < 16 ? 'dejeuner' : hour < 18 ? 'collation' : 'diner')
  const [picked, setPicked] = useState({}) // pantry_item_id -> quantity (number)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const available = pantry
    .filter(p => Number(p.quantity) > 0)
    .sort((a, b) => {
      const da = daysUntil(a.expires_on) ?? 999
      const db = daysUntil(b.expires_on) ?? 999
      return da - db || a.name.localeCompare(b.name, 'fr')
    })
  const shown = available.filter(p => !search || norm(p.name).includes(norm(search)))
  const count = Object.values(picked).filter(q => q > 0).length

  const setQty = (p, q) => {
    const max = Number(p.quantity)
    const v = round2(Math.min(max, Math.max(0, q)))
    setPicked(prev => {
      const next = { ...prev }
      if (v > 0) next[p.id] = v
      else delete next[p.id]
      return next
    })
  }

  const submit = async () => {
    if (!name.trim()) return
    setSaving(true)
    const ingredients = available
      .filter(p => picked[p.id] > 0)
      .map(p => ({ pantry_item_id: p.id, name: p.name, quantity: picked[p.id], unit: p.unit }))
    await onSave({ name: name.trim(), meal_date: date, meal_type: type, ingredients })
    setSaving(false)
  }

  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title="Nouveau repas" subtitle="Les quantités choisies sont retirées du frigo." onClose={onClose} />
      <Field label="Nom du repas">
        <input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Ex. Pâtes carbo, Salade…" />
      </Field>
      <div className="flex gap-2">
        <input type="date" className={inputCls + ' flex-1 min-w-0 field-picker'} value={date} onChange={e => setDate(e.target.value)} aria-label="Date du repas" />
      </div>
      <Segmented value={type} onChange={setType} options={MEAL_TYPES} />

      <div className="flex items-center justify-between pt-1">
        <p className="text-[12px] font-medium text-muted">Ingrédients du frigo{count ? ` · ${count}` : ''}</p>
      </div>
      {available.length === 0 ? (
        <EmptyState size="sm" kicker="Frigo" title="Frigo vide" subtitle="Tu peux quand même enregistrer le repas." />
      ) : (
        <>
          {available.length > 6 && (
            <input className={inputCls} value={search} onChange={e => setSearch(e.target.value)} placeholder="Chercher un produit…" />
          )}
          <div className="rounded-[20px] bg-surface border border-line overflow-hidden shrink-0">
            {shown.map(p => {
              const q = picked[p.id] ?? 0
              const step = stepFor(p.unit)
              const max = Number(p.quantity)
              const on = q > 0
              return (
                <div key={p.id} className="flex items-center gap-3 px-3 py-2.5 border-b border-line last:border-0">
                  <div className="flex-1 min-w-0">
                    <p className={`text-[14px] font-semibold truncate ${on ? 'text-dark' : 'text-dark/80'}`}>{p.name}</p>
                    <p className="text-[11px] text-muted">
                      {on ? `Reste ${qtyLabel(round2(max - q), p.unit)}` : `${qtyLabel(max, p.unit)} dispo`}
                    </p>
                  </div>
                  {on ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => setQty(p, q - step)} className="w-8 h-8 rounded-full bg-soft border border-line text-dark text-[16px]" style={{ minWidth: 0, minHeight: 0 }} aria-label={`Moins de ${p.name}`}>−</button>
                      <input
                        inputMode="decimal"
                        value={String(q).replace('.', ',')}
                        onChange={e => setQty(p, parseNum(e.target.value) ?? 0)}
                        className="w-14 h-8 rounded-[10px] bg-soft border border-line text-center text-[13px] font-semibold text-dark outline-none"
                        aria-label={`Quantité de ${p.name}`}
                      />
                      <span className="text-[11px] text-muted w-6">{p.unit}</span>
                      <button onClick={() => setQty(p, q + step)} disabled={q >= max} className="w-8 h-8 rounded-full bg-soft border border-line text-dark text-[16px] disabled:opacity-30" style={{ minWidth: 0, minHeight: 0 }} aria-label={`Plus de ${p.name}`}>+</button>
                    </div>
                  ) : (
                    <button onClick={() => setQty(p, Math.min(max, step))} className="h-8 px-3 shrink-0 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark" style={{ minWidth: 0, minHeight: 0 }}>
                      Utiliser
                    </button>
                  )}
                </div>
              )
            })}
            {shown.length === 0 && <p className="text-[13px] text-muted p-3">Aucun produit trouvé.</p>}
          </div>
        </>
      )}
      <button onClick={submit} disabled={saving || !name.trim()} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Enregistrement…' : 'Enregistrer le repas'}
      </button>
    </BottomSheet>
  )
}

function MealDetailSheet({ meal, onClose, onDelete }) {
  const [busy, setBusy] = useState(false)
  const run = async restore => { setBusy(true); await onDelete(meal, restore); setBusy(false) }
  const hasIng = (meal.ingredients ?? []).length > 0
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader
        title={meal.name}
        subtitle={`${MEAL_TYPES.find(t => t.key === meal.meal_type)?.label ?? ''} · ${dayTitle(meal.meal_date)}`}
        onClose={onClose}
      />
      {hasIng ? (
        <div className="rounded-[20px] bg-surface border border-line overflow-hidden">
          {meal.ingredients.map((ing, i) => (
            <div key={i} className="flex items-center justify-between px-4 py-3 border-b border-line last:border-0">
              <span className="text-[14px] text-dark">{ing.name}</span>
              <span className="text-[13px] text-muted">{qtyLabel(ing.quantity, ing.unit)}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState size="sm" kicker="Ingrédients" title="Aucun ingrédient" subtitle="Ce repas n'utilise rien du frigo." />
      )}
      {hasIng && (
        <button onClick={() => run(true)} disabled={busy} className="h-12 rounded-full bg-soft border border-line text-dark text-[14px] font-semibold disabled:opacity-40">
          Supprimer et remettre au frigo
        </button>
      )}
      <button onClick={() => run(false)} disabled={busy} className="h-11 rounded-full border text-[13px] font-semibold disabled:opacity-40" style={{ color: CORAL, borderColor: CORAL + '55' }}>
        {hasIng ? 'Supprimer sans toucher au frigo' : 'Supprimer le repas'}
      </button>
    </BottomSheet>
  )
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function Kitchen() {
  const { user } = useAuth()
  const [tab, setTab] = useState(() => localStorage.getItem('kitchen_tab') || 'frigo')
  const [pantry, setPantry] = useRemembered('kitchen.pantry', [])
  const [shopping, setShopping] = useRemembered('kitchen.shopping', [])
  const [meals, setMeals] = useRemembered('kitchen.meals', [])
  const [loading, setLoading] = useState(!pantry.length && !shopping.length && !meals.length)
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState(null)
  const [sheet, setSheet] = useState(null) // { kind: 'pantry'|'validate'|'meal'|'meal-detail', data }

  useEffect(() => { localStorage.setItem('kitchen_tab', tab); scrollToTop() }, [tab])

  const load = useCallback(async () => {
    if (!user) return
    const since = new Date()
    since.setDate(since.getDate() - 30)
    const [p, s, m] = await Promise.all([
      supabase.from('pantry_items').select('*').eq('user_id', user.id).order('name'),
      supabase.from('shopping_items').select('*').eq('user_id', user.id).order('created_at'),
      supabase.from('meals').select('*').eq('user_id', user.id).gte('meal_date', toDateStr(since)).order('meal_date', { ascending: false }).order('created_at', { ascending: false }),
    ])
    if ([p, s, m].some(r => isMissingTable(r.error))) {
      setMissing(true)
    } else {
      setMissing(false)
      const err = p.error || s.error || m.error
      setError(err ? err.message : null)
      setPantry(p.data ?? [])
      setShopping(s.data ?? [])
      setMeals(m.data ?? [])
    }
    setLoading(false)
  }, [user])

  useEffect(() => { load() }, [load])

  const report = res => { if (res?.error) setError(res.error.message); return res }

  // ── Frigo
  const savePantry = async (item, values) => {
    if (item?.id) {
      report(await supabase.from('pantry_items').update({ ...values, updated_at: new Date().toISOString() }).eq('id', item.id))
    } else {
      const existing = pantry.find(p => norm(p.name) === norm(values.name) && p.unit === values.unit)
      if (existing) {
        const exp = [existing.expires_on, values.expires_on].filter(Boolean).sort()[0] ?? null
        report(await supabase.from('pantry_items').update({
          quantity: round2(Number(existing.quantity) + values.quantity),
          expires_on: Number(existing.quantity) > 0 ? exp : values.expires_on,
          updated_at: new Date().toISOString(),
        }).eq('id', existing.id))
      } else {
        report(await supabase.from('pantry_items').insert({ ...values, user_id: user.id }))
      }
    }
    setSheet(null)
    load()
  }

  const deletePantry = async item => {
    report(await supabase.from('pantry_items').delete().eq('id', item.id))
    setSheet(null)
    load()
  }

  const isOnList = item => shopping.some(s => s.pantry_item_id === item.id || norm(s.name) === norm(item.name))

  const addToList = async (name, pantryItem) => {
    if (shopping.some(s => norm(s.name) === norm(name))) return
    report(await supabase.from('shopping_items').insert({
      user_id: user.id,
      name,
      unit: pantryItem?.unit ?? 'pcs',
      pantry_item_id: pantryItem?.id ?? null,
    }))
    load()
  }

  // ── Courses
  const toggleShopping = async s => {
    setShopping(list => list.map(x => (x.id === s.id ? { ...x, checked: !x.checked } : x)))
    report(await supabase.from('shopping_items').update({ checked: !s.checked }).eq('id', s.id))
  }

  const removeShopping = async s => {
    setShopping(list => list.filter(x => x.id !== s.id))
    report(await supabase.from('shopping_items').delete().eq('id', s.id))
  }

  const validateShopping = async rows => {
    const now = new Date().toISOString()
    for (const r of rows) {
      const stock = r.pantry_item_id
        ? pantry.find(p => p.id === r.pantry_item_id)
        : pantry.find(p => norm(p.name) === norm(r.name) && p.unit === r.unit)
      if (stock && stock.unit === r.unit) {
        const had = Number(stock.quantity) > 0
        const exp = had ? ([stock.expires_on, r.expires_on].filter(Boolean).sort()[0] ?? null) : r.expires_on
        report(await supabase.from('pantry_items').update({
          quantity: round2((had ? Number(stock.quantity) : 0) + r.quantity),
          expires_on: exp,
          updated_at: now,
        }).eq('id', stock.id))
      } else if (stock) {
        // Unité changée : on remplace le stock par ce qui vient d'être acheté.
        report(await supabase.from('pantry_items').update({
          quantity: r.quantity, unit: r.unit, expires_on: r.expires_on, updated_at: now,
        }).eq('id', stock.id))
      } else {
        report(await supabase.from('pantry_items').insert({
          user_id: user.id, name: r.name, quantity: r.quantity, unit: r.unit, expires_on: r.expires_on,
        }))
      }
    }
    report(await supabase.from('shopping_items').delete().in('id', rows.map(r => r.id)))
    setSheet(null)
    setTab('frigo')
    load()
  }

  // ── Repas
  const saveMeal = async values => {
    const res = report(await supabase.from('meals').insert({ ...values, user_id: user.id }))
    if (res.error) return
    const now = new Date().toISOString()
    const listed = new Set(shopping.flatMap(s => [s.pantry_item_id, norm(s.name)]))
    for (const ing of values.ingredients) {
      const stock = pantry.find(p => p.id === ing.pantry_item_id)
      if (!stock) continue
      const left = Math.max(0, round2(Number(stock.quantity) - ing.quantity))
      report(await supabase.from('pantry_items').update({ quantity: left, updated_at: now }).eq('id', stock.id))
      if (left <= 0 && !listed.has(stock.id) && !listed.has(norm(stock.name))) {
        report(await supabase.from('shopping_items').insert({ user_id: user.id, name: stock.name, unit: stock.unit, pantry_item_id: stock.id }))
      }
    }
    setSheet(null)
    load()
  }

  const deleteMeal = async (meal, restore) => {
    if (restore) {
      const now = new Date().toISOString()
      for (const ing of meal.ingredients ?? []) {
        const stock = pantry.find(p => p.id === ing.pantry_item_id) ?? pantry.find(p => norm(p.name) === norm(ing.name) && p.unit === ing.unit)
        if (stock) {
          report(await supabase.from('pantry_items').update({ quantity: round2(Number(stock.quantity) + Number(ing.quantity)), updated_at: now }).eq('id', stock.id))
        } else {
          report(await supabase.from('pantry_items').insert({ user_id: user.id, name: ing.name, quantity: ing.quantity, unit: ing.unit }))
        }
      }
    }
    report(await supabase.from('meals').delete().eq('id', meal.id))
    setSheet(null)
    load()
  }

  const checkedItems = shopping.filter(s => s.checked)
  const toBuy = shopping.filter(s => !s.checked).length
  const tabs = TABS.map(t => [t.key, t.key === 'courses' && toBuy ? <>{t.label}<span className="ml-1 opacity-70">{toBuy}</span></> : t.label])

  return (
    <div className="min-h-dvh bg-base">
      <AppHeader title="Cuisine" />

      <main className="relative pt-[92px] pb-28 px-4 pc:px-8 pc:pb-10">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page">
          <TopTabs label="Vue" value={tab} onChange={setTab} options={tabs} />

          {error && (
            <div className="rounded-[16px] border px-4 py-3 text-[13px]" style={{ color: CORAL, borderColor: CORAL + '55' }}>
              {error}
            </div>
          )}

          <ContentSwap id={tab} className="flex flex-col gap-4">
          {missing ? (
            <EmptyState
              kicker="Configuration"
              title="Tables à créer"
              subtitle="Lance le script supabase/kitchen_migration.sql dans Supabase (SQL Editor) pour activer le frigo, les courses et les repas."
            />
          ) : loading ? (
            <div className="h-[160px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : tab === 'frigo' ? (
            <FridgeTab
              pantry={pantry}
              shopping={shopping}
              onOpen={it => setSheet({ kind: 'pantry', data: it })}
              onToList={it => addToList(it.name, it)}
            />
          ) : tab === 'courses' ? (
            <ShoppingTab shopping={shopping} pantry={pantry} onAdd={addToList} onToggle={toggleShopping} onRemove={removeShopping} />
          ) : (
            <MealsTab meals={meals} onOpen={m => setSheet({ kind: 'meal-detail', data: m })} />
          )}
          </ContentSwap>
        </div>
      </main>

      {!missing && !loading && tab === 'frigo' && (
        <BottomButton onClick={() => setSheet({ kind: 'pantry', data: null })}>Ajouter au frigo</BottomButton>
      )}
      {!missing && !loading && tab === 'courses' && shopping.length > 0 && (
        <BottomButton onClick={() => setSheet({ kind: 'validate' })} disabled={checkedItems.length === 0}>
          {checkedItems.length ? `Valider les courses (${checkedItems.length})` : 'Coche ce que tu as acheté'}
        </BottomButton>
      )}
      {!missing && !loading && tab === 'repas' && (
        <BottomButton onClick={() => setSheet({ kind: 'meal' })}>Ajouter un repas</BottomButton>
      )}

      {sheet?.kind === 'pantry' && (
        <PantrySheet
          item={sheet.data}
          onClose={() => setSheet(null)}
          onSave={values => savePantry(sheet.data, values)}
          onDelete={() => deletePantry(sheet.data)}
          onToList={() => addToList(sheet.data.name, sheet.data)}
          onList={sheet.data ? isOnList(sheet.data) : false}
        />
      )}
      {sheet?.kind === 'validate' && (
        <ValidateSheet items={checkedItems} pantry={pantry} onClose={() => setSheet(null)} onConfirm={validateShopping} />
      )}
      {sheet?.kind === 'meal' && (
        <MealSheet pantry={pantry} onClose={() => setSheet(null)} onSave={saveMeal} />
      )}
      {sheet?.kind === 'meal-detail' && (
        <MealDetailSheet meal={sheet.data} onClose={() => setSheet(null)} onDelete={deleteMeal} />
      )}
    </div>
  )
}
