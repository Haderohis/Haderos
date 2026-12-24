import { useState, useEffect, useRef, useMemo } from 'react'
import Pill from '../components/Pill'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import BottomSheet from '../components/BottomSheet'
import { TextField, DateField, SubmitButton } from '../components/FormFields'
import AppHeader from '../components/AppHeader'
import { useTheme } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import {
  DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors,
} from '@dnd-kit/core'
import {
  SortableContext, useSortable, verticalListSortingStrategy, arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

const EMPTY_FORM = { label: '', group: '', dueDate: '', tags: [], jiraUrl: '' }
const TAG_TYPES = [
  { value: 'personne', color: 'bg-primary/10 text-primary border border-primary/15', icon: (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2"/>
      <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  )},
  { value: 'contexte', color: 'bg-primary/10 text-primary border border-primary/15', icon: (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2"/>
      <path d="M12 7v5l3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  )},
]
const tagColor = (type) => TAG_TYPES.find(t => t.value === type)?.color ?? TAG_TYPES[1].color
const tagIcon  = (type) => TAG_TYPES.find(t => t.value === type)?.icon  ?? null

const todayStr = () => toDateStr(new Date())

export default function Checklist() {
  const [tasks, setTasks]       = useState([])

  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm]         = useState(EMPTY_FORM)
  const [tagInput, setTagInput] = useState('')
  const [tagType, setTagType]   = useState('contexte')
  const [groupInput, setGroupInput] = useState('')
  const [groupOpen, setGroupOpen]   = useState(false)
  const [error, setError]   = useState('')
  const [saving, setSaving] = useState(false)
  const [figmaModal, setFigmaModal]     = useState(null)
  const [figmaUrl, setFigmaUrl]         = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState(null)

  // Mode Checklist/Worklist
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('ck_viewMode') || 'worklist')
  const [checklistItems, setChecklistItems] = useState([])
  const [showCkModal, setShowCkModal] = useState(false)
  const [ckForm, setCkForm] = useState({ group: '', sharedWith: [] })
  const [ckQuickAddGroup, setCkQuickAddGroup] = useState(null)
  const [ckQuickAddLabel, setCkQuickAddLabel] = useState('')
  const [ckDeleteGroup, setCkDeleteGroup] = useState(null)
  const [ckResetGroup, setCkResetGroup] = useState(null)
  const [ckHidePartnerGroup, setCkHidePartnerGroup] = useState(null)
  const [ckHiddenPartnerGroups, setCkHiddenPartnerGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ck_hidden_partner_groups') || '[]') } catch { return [] }
  })
  const [ckEditingId, setCkEditingId] = useState(null)
  const [ckEditLabel, setCkEditLabel] = useState('')
  const [ckToast, setCkToast] = useState(null)
  const ckToastRef = useRef(null)
  const [ckGroups, setCkGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ck_groups') || '[]') } catch { return [] }
  })
  // ckGroupShares : { groupName: [{ id, name }] }
  const [ckGroupShares, setCkGroupShares] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ck_group_shares') || '{}') } catch { return {} }
  })
  // ckSeparateChecks : { groupName: boolean }
  const [ckSeparateChecks, setCkSeparateChecks] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ck_separate_checks') || '{}') } catch { return {} }
  })
  const [ckManageShareGroup, setCkManageShareGroup] = useState(null)
  const [ckShareSearch, setCkShareSearch] = useState('')
  const [ckShareResults, setCkShareResults] = useState([])
  const [ckShareSearching, setCkShareSearching] = useState(false)
  const [ckManageSelected, setCkManageSelected] = useState([])
  const [partnerName, setPartnerName] = useState(null)

  // Jour courant
  const [currentDay, setCurrentDay] = useState(todayStr())
  const dayDateRef = useRef(null)

  // Filtres
  const [search, setSearch]               = useState('')
  const [filterTag, setFilterTag]         = useState(null)
  const [filterGroup, setFilterGroup]     = useState(null)
  const [showFilter, setShowFilter]       = useState(false)
  const [filterGroupInput, setFilterGroupInput] = useState('')
  const [filterTagInput, setFilterTagInput]     = useState('')

  const groupRef  = useRef(null)
  const filterRef = useRef(null)
  const dateRef   = useRef(null)
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const { theme } = useTheme()
  const isCottagecore = theme === 'cottagecore'


  useEffect(() => { if (!loading && !user) navigate('/login') }, [user, loading])

  useEffect(() => {
    if (!user) return
    supabase.from('tasks').select('id, user_id, label, group_name, done, position, tags, due_date, completed_at, jira_url, figma_url').eq('user_id', user.id)
      .order('position', { ascending: true })
      .then(({ data }) => { if (data) setTasks(data) })
  }, [user])

  useEffect(() => {
    localStorage.setItem('ck_viewMode', viewMode)
  }, [viewMode])

  useEffect(() => {
    if (!user || viewMode !== 'checklist') return
    supabase.from('checklist_items').select('*')
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (data) {
          setChecklistItems(data)
          const partnerGroupNames = new Set(data.filter(t => t.user_id !== user.id && t.group_name).map(t => t.group_name))
          const dbGroups = [...new Set(data.filter(t => t.user_id === user.id && t.group_name && !partnerGroupNames.has(t.group_name)).map(t => t.group_name))]
          const stored = JSON.parse(localStorage.getItem('ck_groups') || '[]')
          const merged = [...new Set([...stored, ...dbGroups])]
          setCkGroups(merged)
          localStorage.setItem('ck_groups', JSON.stringify(merged))
        }
      })
  }, [user, viewMode])

  useEffect(() => {
    if (!user) return
    supabase.from('collection_shares')
      .select('owner_id, shared_with_id')
      .or(`owner_id.eq.${user.id},shared_with_id.eq.${user.id}`)
      .eq('status', 'accepted')
      .limit(1)
      .single()
      .then(({ data: share }) => {
        if (!share) return
        const partnerId = share.owner_id === user.id ? share.shared_with_id : share.owner_id
        supabase.from('profiles').select('first_name, display_name').eq('id', partnerId).single()
          .then(({ data: p }) => { if (p) setPartnerName(p.first_name || p.display_name) })
      })
  }, [user])

  useEffect(() => {
    const handler = (e) => {
      if (groupRef.current && !groupRef.current.contains(e.target)) setGroupOpen(false)
      if (filterRef.current && !filterRef.current.contains(e.target)) setShowFilter(false)
      if (ckGroupRef.current && !ckGroupRef.current.contains(e.target)) setCkGroupOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // ── Recherche de profils pour le partage ──────────────────────
  useEffect(() => {
    if (!ckShareSearch.trim()) { setCkShareResults([]); return }
    const timer = setTimeout(async () => {
      setCkShareSearching(true)
      const { data } = await supabase.from('profiles')
        .select('id, first_name, last_name, display_name')
        .neq('id', user?.id)
        .or(`display_name.ilike.%${ckShareSearch}%,first_name.ilike.%${ckShareSearch}%,last_name.ilike.%${ckShareSearch}%`)
        .limit(5)
      setCkShareResults(data ?? [])
      setCkShareSearching(false)
    }, 300)
    return () => clearTimeout(timer)
  }, [ckShareSearch, user])

  // ── Logique jour ──────────────────────────────────────────────
  const isToday = currentDay === todayStr()

  const visibleTasks = useMemo(() => tasks.filter(task => {
    if (!task.done) return isToday
    const completedDay = task.completed_at ? toDateStr(task.completed_at) : todayStr()
    return completedDay === currentDay
  }), [tasks, isToday, currentDay])

  // Jours avec tâches terminées (pour navigation)
  const daysWithTasks = useMemo(() => [...new Set(
    tasks.filter(t => t.done && t.completed_at).map(t => toDateStr(t.completed_at))
  )].sort(), [tasks])

  const prevDay = () => {
    const d = new Date(currentDay + 'T12:00:00')
    d.setDate(d.getDate() - 1)
    setCurrentDay(toDateStr(d))
  }
  const nextDay = () => {
    if (isToday) return
    const d = new Date(currentDay + 'T12:00:00')
    d.setDate(d.getDate() + 1)
    const next = toDateStr(d)
    setCurrentDay(next > todayStr() ? todayStr() : next)
  }
  const hasPrev = true
  const hasNext = !isToday

  const formatDay = (str) => {
    const d = new Date(str + 'T12:00:00')
    if (str === todayStr()) return "Aujourd'hui"
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate()-1)
    if (str === toDateStr(yesterday)) return 'Hier'
    return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  }

  // ── Retard ──────────────────────────────────────────────────
  const todayDate = new Date(todayStr() + 'T00:00:00')
  const overdueTasks = isToday
    ? visibleTasks.filter(t => !t.done && t.due_date && new Date(t.due_date + 'T00:00:00') < todayDate)
    : []
  const overdueIds = new Set(overdueTasks.map(t => t.id))

  // ── Filtres/recherche ──────────────────────────────────────
  const allTags = useMemo(() => tasks.flatMap(t => t.tags ?? []).filter((t, i, arr) =>
    arr.findIndex(x => x.label === t.label && x.type === t.type) === i
  ), [tasks])
  const allGroups = useMemo(() => [...new Set(tasks.map(t => t.group_name).filter(Boolean))], [tasks])

  const applyFilters = (list) => list.filter(task => {
    if (search && !task.label.toLowerCase().includes(search.toLowerCase())) return false
    if (filterGroup && task.group_name !== filterGroup) return false
    if (filterTag && !(task.tags ?? []).some(t => t.label === filterTag.label && t.type === filterTag.type)) return false
    return true
  })

  // Quand une recherche est active, chercher dans toutes les tâches (pas seulement le jour courant)
  const regularTasks = useMemo(() => {
    const base = search ? tasks : visibleTasks.filter(t => !overdueIds.has(t.id))
    return applyFilters(base)
  }, [tasks, visibleTasks, overdueIds, search, filterGroup, filterTag]) // eslint-disable-line react-hooks/exhaustive-deps
  const filteredOverdue = useMemo(() => applyFilters(overdueTasks), [overdueTasks, search, filterGroup, filterTag]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Tags form ───────────────────────────────────────────────
  const tagSuggestions = tagInput.length > 0
    ? allTags.filter(t =>
        t.label.toLowerCase().startsWith(tagInput.toLowerCase()) &&
        !form.tags.some(ft => ft.label === t.label && ft.type === t.type)
      )
    : []
  const groupSuggestions = allGroups.filter(g => g.toLowerCase().includes(groupInput.toLowerCase()))

  const addTag = (label, type = tagType) => {
    const trimmed = label.trim()
    if (!trimmed || form.tags.some(t => t.label === trimmed && t.type === type)) return
    setForm(f => ({ ...f, tags: [...f.tags, { label: trimmed, type }] }))
    setTagInput('')
  }
  const removeTag = (index) => setForm(f => ({ ...f, tags: f.tags.filter((_, i) => i !== index) }))

  const openFigmaModal = (task) => {
    setFigmaModal(task)
    setFigmaUrl(task.figma_url ?? '')
  }
  const saveFigmaUrl = async () => {
    if (!figmaModal) return
    setSaving(true)
    await supabase.from('tasks').update({ figma_url: figmaUrl || null }).eq('id', figmaModal.id)
    setTasks(prev => prev.map(t => t.id === figmaModal.id ? { ...t, figma_url: figmaUrl || null } : t))
    setSaving(false)
    setFigmaModal(null)
  }

  // ── Modal ──────────────────────────────────────────────────
  const openModal = () => {
    setForm(EMPTY_FORM); setTagInput(''); setGroupInput(''); setError(''); setEditingId(null); setShowModal(true)
  }
  const openEdit = (task) => {
    setForm({ label: task.label, group: task.group_name ?? '', dueDate: task.due_date ?? '', tags: task.tags ?? [], jiraUrl: task.jira_url ?? '' })
    setGroupInput(task.group_name ?? ''); setTagInput(''); setError(''); setEditingId(task.id); setShowModal(true)
  }

  const addTask = async () => {
    if (!form.label.trim()) { setError('Le nom de la tâche est obligatoire.'); return }
    const finalTags = tagInput.trim() && !form.tags.some(t => t.label === tagInput.trim() && t.type === tagType)
      ? [...form.tags, { label: tagInput.trim(), type: tagType }]
      : form.tags
    setSaving(true)
    if (editingId) {
      const { data, error: err } = await supabase.from('tasks').update({
        label: form.label.trim(), group_name: form.group || null, due_date: form.dueDate || null, tags: finalTags, jira_url: form.jiraUrl || null,
      }).eq('id', editingId).select().single()
      setSaving(false)
      if (err) { setError('Erreur lors de la sauvegarde.'); return }
      setTasks(prev => prev.map(t => t.id === editingId ? data : t))
    } else {
      const { data, error: err } = await supabase.from('tasks').insert({
        user_id: user.id, label: form.label.trim(), group_name: form.group || null,
        due_date: form.dueDate || null, tags: finalTags, done: false, jira_url: form.jiraUrl || null,
      }).select().single()
      setSaving(false)
      if (err) { setError('Erreur lors de la sauvegarde.'); return }
      setTasks(prev => [data, ...prev])
    }
    setShowModal(false)
  }

  const toggleTask = async (id, done) => {
    const completed_at = !done ? new Date().toISOString() : null
    setTasks(prev => prev.map(t => t.id === id ? { ...t, done: !done, completed_at } : t))
    await supabase.from('tasks').update({ done: !done, completed_at }).eq('id', id)
  }

  const deleteTask = async (id) => {
    setTasks(prev => prev.filter(t => t.id !== id))
    await supabase.from('tasks').delete().eq('id', id)
  }

  // ── Checklist CRUD ──────────────────────────────────────────
  const ckAllGroups = [...new Set([...ckGroups, ...checklistItems.map(t => t.group_name).filter(Boolean)])]

  const saveCkGroups = (groups) => {
    setCkGroups(groups)
    localStorage.setItem('ck_groups', JSON.stringify(groups))
  }
  const saveGroupShare = (group, users) => {
    const next = { ...ckGroupShares, [group]: users }
    setCkGroupShares(next)
    localStorage.setItem('ck_group_shares', JSON.stringify(next))
  }
  const toggleSeparateChecks = (group) => {
    const next = { ...ckSeparateChecks, [group]: !ckSeparateChecks[group] }
    setCkSeparateChecks(next)
    localStorage.setItem('ck_separate_checks', JSON.stringify(next))
  }
  const hidePartnerGroup = (group) => {
    const next = [...ckHiddenPartnerGroups, group]
    setCkHiddenPartnerGroups(next)
    localStorage.setItem('ck_hidden_partner_groups', JSON.stringify(next))
    setCkHidePartnerGroup(null)
  }
  const addCkGroup = (name) => {
    if (name && !ckGroups.includes(name)) saveCkGroups([...ckGroups, name])
  }
  const groupSharedUsers = (group) => Array.isArray(ckGroupShares[group]) ? ckGroupShares[group] : []
  const groupIsSharedWith = (group) => groupSharedUsers(group).length > 0

  const applyGroupShare = async (group, users) => {
    saveGroupShare(group, users)
    const isShared = users.length > 0
    const groupItems = checklistItems.filter(t => t.group_name === group && t.user_id === user.id)
    if (groupItems.length > 0) {
      setChecklistItems(prev => prev.map(t =>
        t.group_name === group && t.user_id === user.id ? { ...t, is_shared: isShared } : t
      ))
      await supabase.from('checklist_items').update({ is_shared: isShared })
        .in('id', groupItems.map(t => t.id))
    }
  }

  const addCkItemInline = async (group) => {
    if (!ckQuickAddLabel.trim()) return
    const groupHasPartnerItems = checklistItems.some(t => t.group_name === group && t.user_id !== user?.id)
    const isShared = groupIsSharedWith(group) || groupHasPartnerItems
    const { data } = await supabase.from('checklist_items').insert({
      user_id: user.id, label: ckQuickAddLabel.trim(),
      group_name: group || null, done: false, is_shared: isShared, item_date: todayStr(),
    }).select().single()
    if (data) {
      setChecklistItems(prev => [...prev, data])
      if (!groupHasPartnerItems) addCkGroup(group)
    }
    setCkQuickAddLabel('')
  }
  const showCkToast = (msg) => {
    if (ckToastRef.current) clearTimeout(ckToastRef.current)
    setCkToast(msg)
    ckToastRef.current = setTimeout(() => setCkToast(null), 2000)
  }
  const toggleCkItem = async (id, done) => {
    setChecklistItems(prev => prev.map(t => t.id === id ? { ...t, done: !done } : t))
    showCkToast(!done ? 'Tâche cochée ✓' : 'Tâche décochée')
    await supabase.from('checklist_items').update({ done: !done }).eq('id', id)
  }
  const toggleCkItemShared = async (id, doneShared) => {
    setChecklistItems(prev => prev.map(t => t.id === id ? { ...t, done_shared: !doneShared } : t))
    showCkToast(!doneShared ? 'Tâche cochée ✓' : 'Tâche décochée')
    await supabase.from('checklist_items').update({ done_shared: !doneShared }).eq('id', id)
  }
  const toggleCkLinked = async (id, isLinked) => {
    setChecklistItems(prev => prev.map(t => t.id === id ? { ...t, is_linked: !isLinked } : t))
    await supabase.from('checklist_items').update({ is_linked: !isLinked }).eq('id', id)
  }
  const toggleCkItemLinked = async (id, done, doneShared) => {
    // Coche liée : met les deux à la même valeur (si l'un est décoché, on coche les deux)
    const newVal = !(done && doneShared)
    setChecklistItems(prev => prev.map(t => t.id === id ? { ...t, done: newVal, done_shared: newVal } : t))
    showCkToast(newVal ? 'Tâche cochée ✓' : 'Tâche décochée')
    await supabase.from('checklist_items').update({ done: newVal, done_shared: newVal }).eq('id', id)
  }
  const deleteCkItem = async (id) => {
    setChecklistItems(prev => prev.filter(t => t.id !== id))
    await supabase.from('checklist_items').delete().eq('id', id)
  }
  const saveCkItemLabel = async (id) => {
    const label = ckEditLabel.trim()
    if (label) {
      setChecklistItems(prev => prev.map(t => t.id === id ? { ...t, label } : t))
      showCkToast('Tâche modifiée')
      await supabase.from('checklist_items').update({ label }).eq('id', id)
    }
    setCkEditingId(null)
  }

  const renderCkGrouped = (items) => {
    const seed = Object.fromEntries(ckGroups.map(g => [g, []]))
    const grouped = items.reduce((acc, item) => {
      const key = item.group_name ?? ''
      if (!acc[key]) acc[key] = []
      acc[key].push(item)
      return acc
    }, seed)
    const keys = Object.keys(grouped)
      .filter(g => !ckHiddenPartnerGroups.includes(g) || ckGroups.includes(g))
      .sort((a, b) => { if (a === '') return -1; if (b === '') return 1; return a.localeCompare(b) })

    return keys.map((group, i) => {
      const groupIsShared = groupIsSharedWith(group)
      const isOwnGroup = ckGroups.includes(group)
      const hasPartnerItems = grouped[group].some(t => t.user_id !== user?.id)
      const isHideable = !isOwnGroup && hasPartnerItems
      return (
      <div key={`g-${group}`} className={`flex flex-col gap-2 ${i > 0 ? 'pt-3 border-t border-line' : 'mt-4'}`}>
        {group && (
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-primary uppercase tracking-wider truncate">{group}</p>
              {hasPartnerItems && partnerName && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-[#f59e0b]/15 text-[#d97706] shrink-0">{partnerName}</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isOwnGroup && (<>
                <button onClick={() => { setCkManageShareGroup(group); setCkManageSelected(groupSharedUsers(group)); setCkShareSearch(''); setCkShareResults([]) }}
                  style={{ minWidth: 0, minHeight: 0 }}
                  title="Gérer le partage"
                  className={`flex items-center gap-1 text-[11px] font-medium transition-colors ${groupIsShared ? 'text-primary' : 'text-muted/40 hover:text-muted'}`}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                    <circle cx="18" cy="5" r="3" stroke="currentColor" strokeWidth="2"/>
                    <circle cx="6" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                    <circle cx="18" cy="19" r="3" stroke="currentColor" strokeWidth="2"/>
                    <path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" stroke="currentColor" strokeWidth="2"/>
                  </svg>
                </button>
                <button onClick={() => setCkResetGroup(group)}
                  disabled={!grouped[group].some(t => t.done)}
                  style={{ minWidth: 0, minHeight: 0 }}
                  className="flex items-center gap-1 text-[11px] text-muted/40 hover:text-muted transition-colors disabled:opacity-30">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M3 3v5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </button>
                <button onClick={() => setCkDeleteGroup(group)}
                  style={{ minWidth: 0, minHeight: 0 }}
                  className="flex items-center gap-1 text-[11px] text-muted/60 hover:text-red-400 transition-colors">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Supprimer le groupe
                </button>
              </>)}
              {(groupIsShared || hasPartnerItems) && (
                <button onClick={() => toggleSeparateChecks(group)}
                  style={{ minWidth: 0, minHeight: 0 }}
                  title={ckSeparateChecks[group] ? 'Désactiver les coches séparées' : 'Activer les coches séparées'}
                  className={`flex items-center transition-colors ${ckSeparateChecks[group] ? 'text-primary' : 'text-muted/40 hover:text-muted'}`}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <rect x="3" y="4" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="2"/>
                    <path d="M7 8l1.5 1.5L11 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                    <rect x="13" y="4" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="2"/>
                    <rect x="3" y="14" width="8" height="6" rx="1.5" stroke="currentColor" strokeWidth="2" strokeDasharray="2 2"/>
                    <rect x="13" y="14" width="8" height="6" rx="1.5" stroke="currentColor" strokeWidth="2" strokeDasharray="2 2"/>
                  </svg>
                </button>
              )}
              {isHideable && (
                <button onClick={() => setCkHidePartnerGroup(group)}
                  style={{ minWidth: 0, minHeight: 0 }}
                  title="Ne plus voir ce groupe"
                  className="flex items-center text-muted/40 hover:text-red-400 transition-colors">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                    <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                    <circle cx="18" cy="5" r="3" stroke="currentColor" strokeWidth="1.8"/>
                    <circle cx="6" cy="12" r="3" stroke="currentColor" strokeWidth="1.8"/>
                    <circle cx="18" cy="19" r="3" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M8.59 13.51l3.5 2.04M15.41 6.51l-3.5 2.04" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                  </svg>
                </button>
              )}
            </div>
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {grouped[group].map((item, itemIdx) => {
            const isMyItem = item.user_id === user?.id
            const separateMode = ckSeparateChecks[group] && (groupIsShared || hasPartnerItems)
            const myDone = isMyItem ? item.done : item.done_shared
            const theirDone = isMyItem ? item.done_shared : item.done
            const itemVisuallyDone = separateMode && !item.is_linked ? myDone : item.done
            return (
            <li key={item.id} className={`border rounded-[14px] px-2.5 py-2 flex items-center gap-2 relative ${itemVisuallyDone ? 'bg-soft/60 border-line' : `bg-surface ${isCottagecore ? 'cc-border' : 'border-line'}`}`}>
              {isCottagecore && (() => {
                const base = parseInt(String(item.id).replace(/-/g,'').slice(-3,-1), 16)
                const d = (base + itemIdx * 3) % 8
                const s = { pointerEvents:'none', position:'absolute', zIndex:10 }
                if (d===0) return <><LeafSmall width={14} rotate={-20} style={{...s, right:4,    top:-8 }} /><Flower    width={13} rotate={30}  style={{...s, left:'55%', top:-5 }} /><LeafBig   width={15} rotate={15}  style={{...s, left:0,    bottom:-8}} /></>
                if (d===1) return <><Flower    width={14} rotate={-40} style={{...s, right:6,    bottom:-7}} /><Mushroom  width={16} rotate={15}  style={{...s, left:'30%', top:-8 }} /><LeafSmall width={12} rotate={60}  style={{...s, left:2,    top:-6 }} /></>
                if (d===2) return <><Mushroom  width={15} rotate={-20} style={{...s, right:2,    top:-8 }} /><LeafBig   width={14} rotate={50}  style={{...s, left:'60%', bottom:-7}} /><Flower    width={12} rotate={40}  style={{...s, left:4,    top:-6 }} /></>
                if (d===3) return <><LeafBig   width={16} rotate={-35} style={{...s, right:0,    bottom:-8}} /><Flower    width={13} rotate={-15} style={{...s, left:'35%', bottom:-6}} /><LeafSmall width={13} rotate={70}  style={{...s, left:2,    top:-7 }} /></>
                if (d===4) return <><Mushroom  width={14} rotate={25}  style={{...s, right:8,    top:-8 }} /><LeafSmall width={13} rotate={-55} style={{...s, left:'48%', bottom:-6}} /><Flower    width={14} rotate={-30} style={{...s, left:6,    bottom:-7}} /></>
                if (d===5) return <><LeafBig   width={13} rotate={40}  style={{...s, right:0,    top:-7 }} /><Flower    width={14} rotate={60}  style={{...s, left:'25%', top:-6 }} /><Mushroom  width={15} rotate={-5}  style={{...s, right:10,  bottom:-8}} /></>
                if (d===6) return <><LeafSmall width={15} rotate={80}  style={{...s, right:3,    bottom:-7}} /><LeafBig   width={14} rotate={-40} style={{...s, left:'50%', top:-8 }} /><Flower    width={12} rotate={10}  style={{...s, left:0,    top:-6 }} /></>
                return              <><Flower    width={15} rotate={-25} style={{...s, right:5,    top:-7 }} /><Mushroom  width={14} rotate={35}  style={{...s, left:'40%', bottom:-8}} /><LeafBig   width={13} rotate={-60} style={{...s, left:4,    bottom:-7}} /></>
              })()}
              {separateMode ? (
                <div className="flex items-end gap-[3px] shrink-0">
                  {item.is_linked ? (
                    <div className="flex flex-col items-center gap-[2px]">
                      <button onClick={() => toggleCkItemLinked(item.id, item.done, item.done_shared)}
                        style={{ minWidth: 0, minHeight: 0, width: 20, height: 20 }}
                        className={`rounded-full border-[1.5px] flex items-center justify-center ${item.done && item.done_shared ? 'border-primary bg-primary' : 'border-line-strong'}`}>
                        {item.done && item.done_shared && <svg width="8" height="8" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="rgb(var(--color-on-primary))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                      </button>
                      <span className="text-[8px] text-primary font-semibold leading-none">Lié</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col items-center gap-[2px]">
                        <button onClick={() => isMyItem ? toggleCkItem(item.id, item.done) : toggleCkItemShared(item.id, item.done_shared)}
                          style={{ minWidth: 0, minHeight: 0, width: 20, height: 20 }}
                          className={`rounded-full border-[1.5px] flex items-center justify-center ${myDone ? 'border-primary bg-primary' : 'border-line-strong'}`}>
                          {myDone && <svg width="8" height="8" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="rgb(var(--color-on-primary))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                        </button>
                        <span className="text-[8px] text-primary font-semibold leading-none">Moi</span>
                      </div>
                      <div className="flex flex-col items-center gap-[2px]">
                        <div style={{ width: 20, height: 20 }}
                          className={`rounded-full border-[1.5px] flex items-center justify-center ${theirDone ? 'border-[#d97706] bg-[#d97706]' : 'border-[#d97706]/50'}`}>
                          {theirDone && <svg width="8" height="8" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                        </div>
                        <span className="text-[8px] text-[#d97706] font-semibold leading-none truncate max-w-[28px]">
                          {isMyItem ? (groupSharedUsers(group)[0]?.name?.split(' ')[0] ?? partnerName?.split(' ')[0] ?? '…') : 'Eux'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <button onClick={() => isMyItem ? toggleCkItem(item.id, item.done) : toggleCkItemShared(item.id, item.done_shared)}
                  style={{ minWidth: 0, minHeight: 0, width: 24, height: 24 }}
                  className={`rounded-full border-[1.5px] flex items-center justify-center shrink-0 ${item.done ? 'border-primary bg-primary' : 'border-line-strong'}`}>
                  {item.done && <svg width="9" height="9" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="rgb(var(--color-on-primary))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                </button>
              )}
              {ckEditingId === item.id ? (
                <input autoFocus type="text" value={ckEditLabel}
                  onChange={e => setCkEditLabel(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') saveCkItemLabel(item.id); if (e.key === 'Escape') setCkEditingId(null) }}
                  onBlur={() => saveCkItemLabel(item.id)}
                  className="flex-1 bg-transparent text-[12px] font-semibold text-dark outline-none min-w-0"/>
              ) : (
                <span onClick={() => { if (!itemVisuallyDone) { setCkEditingId(item.id); setCkEditLabel(item.label) } }}
                  className={`flex-1 text-[12px] font-semibold leading-tight ${itemVisuallyDone ? 'line-through text-accent' : `text-dark ${isMyItem ? 'cursor-text' : ''}`}`}>
                  {item.label}
                </span>
              )}
              {separateMode && (
                <button onClick={() => toggleCkLinked(item.id, item.is_linked)}
                  title={item.is_linked ? 'Délier la coche' : 'Lier la coche (coche les deux)'}
                  className={`flex items-center justify-center w-6 h-6 shrink-0 transition-colors ${item.is_linked ? 'text-primary' : 'text-muted/30 hover:text-muted'}`}
                  style={{ minWidth: 0, minHeight: 0 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                    <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </button>
              )}
              {isMyItem && (
                <button onClick={() => deleteCkItem(item.id)}
                  style={{ minWidth: 0, minHeight: 0 }}
                  className="w-6 h-6 flex items-center justify-center shrink-0">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <path d="M18 6L6 18M6 6l12 12" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                </button>
              )}
            </li>
          )})}

          {/* Ajout à la volée */}
          {(ckQuickAddGroup === group ? (
            <li className="border border-dashed border-primary/30 rounded-[8px] px-2 py-[6px] flex items-center gap-2 bg-surface">
              <div style={{ width: 24, height: 24 }} className="shrink-0 rounded-[3px] border-2 border-primary/30"/>
              <input autoFocus type="text" value={ckQuickAddLabel}
                onChange={e => setCkQuickAddLabel(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') { addCkItemInline(group) }
                  if (e.key === 'Escape') { setCkQuickAddGroup(null); setCkQuickAddLabel('') }
                }}
                onBlur={() => { setCkQuickAddGroup(null); setCkQuickAddLabel('') }}
                placeholder="Nouvelle tâche..."
                className="flex-1 bg-transparent text-[12px] font-semibold text-dark outline-none placeholder:text-accent"/>
            </li>
          ) : (
            <li>
              <button onClick={() => { setCkQuickAddGroup(group); setCkQuickAddLabel('') }}
                style={{ minWidth: 0, minHeight: 0 }}
                className="flex items-center gap-1 text-[12px] text-primary/50 font-medium py-1 px-1 hover:text-primary transition-colors">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                Ajouter
              </button>
            </li>
          ))}
        </ul>
      </div>
    )})
  }

  // ── DnD ────────────────────────────────────────────────────
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor,   { activationConstraint: { delay: 200, tolerance: 5 } }),
  )
  const handleDragEnd = async ({ active, over }) => {
    if (!over || active.id === over.id) return
    const oldIndex = tasks.findIndex(t => t.id === active.id)
    const newIndex = tasks.findIndex(t => t.id === over.id)
    const reordered = arrayMove(tasks, oldIndex, newIndex)
    setTasks(reordered)
    await Promise.all(reordered.map((task, i) => supabase.from('tasks').update({ position: i }).eq('id', task.id)))
  }

  const formatDueDate = (dateStr) => {
    const d = dateStr.includes('T') ? new Date(dateStr) : new Date(dateStr + 'T12:00:00')
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  }

  // ── Composant tâche ─────────────────────────────────────────
  const TaskItem = ({ task, overdue: overdueProp = false, sortable = false }) => {
    const overdue = overdueProp || (!task.done && task.due_date && new Date(task.due_date + 'T00:00:00') < todayDate)
    const sortableProps = sortable ? useSortable({ id: task.id }) : null
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = sortableProps ?? {}
    const hasTags = (task.tags ?? []).length > 0
    return (
      <li
        ref={setNodeRef}
        style={sortable ? { transform: CSS.Transform.toString(transform), transition } : {}}
        className={`border rounded-[14px] px-2.5 py-2 flex items-center gap-2 relative
          ${task.done ? 'bg-soft/60 border-line' : `bg-surface ${isCottagecore ? 'cc-border' : 'border-line'}`}
          ${isDragging ? 'opacity-50 z-50' : ''}`}
      >
        {isCottagecore && (() => {
          const d = (String(task.id).split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % 4
          const s = { pointerEvents:'none', position:'absolute', zIndex:10 }
          if (d===0) return <><LeafSmall width={14} rotate={-20} style={{...s, right:2,    top:-7}} /><Flower    width={13} rotate={30}  style={{...s, left:'42%', top:-6}} /><LeafBig   width={14} rotate={15}  style={{...s, left:2,    top:-7}} /></>
          if (d===1) return <><Flower    width={13} rotate={25}  style={{...s, right:2,    top:-6}} /><Mushroom  width={15} rotate={-10} style={{...s, left:'40%', top:-7}} /><LeafSmall width={12} rotate={60}  style={{...s, left:2,    top:-6}} /></>
          if (d===2) return <><Mushroom  width={16} rotate={10}  style={{...s, right:2,    top:-7}} /><LeafSmall width={12} rotate={-50} style={{...s, left:'44%', top:-6}} /><Flower    width={13} rotate={40}  style={{...s, left:2,    top:-7}} /></>
          return              <><LeafBig   width={15} rotate={-35} style={{...s, right:2,    top:-7}} /><Flower    width={13} rotate={20}  style={{...s, left:'38%', top:-6}} /><LeafSmall width={12} rotate={70}  style={{...s, left:2,    top:-6}} /></>
        })()}
        {/* Drag handle */}
        {sortable && (
          <button {...attributes} {...listeners} className="w-4 h-4 flex items-center justify-center shrink-0 touch-none">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <circle cx="9" cy="5" r="1.5" fill="rgb(var(--color-accent))"/><circle cx="15" cy="5" r="1.5" fill="rgb(var(--color-accent))"/>
              <circle cx="9" cy="12" r="1.5" fill="rgb(var(--color-accent))"/><circle cx="15" cy="12" r="1.5" fill="rgb(var(--color-accent))"/>
              <circle cx="9" cy="19" r="1.5" fill="rgb(var(--color-accent))"/><circle cx="15" cy="19" r="1.5" fill="rgb(var(--color-accent))"/>
            </svg>
          </button>
        )}
        {/* Checkbox — toujours cliquable */}
        <button onClick={() => toggleTask(task.id, task.done)}
          style={{ minWidth: 0, minHeight: 0, width: 24, height: 24 }}
          className={`rounded-full border-[1.5px] flex items-center justify-center shrink-0 ${task.done ? 'border-primary bg-primary' : 'border-line-strong'}`}>
          {task.done && (
            <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
              <path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="rgb(var(--color-on-primary))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          )}
        </button>
        {/* Texte + tags (flex-1) — désactivé si terminé */}
        <div className={`flex flex-col gap-[3px] min-w-0 flex-1 cursor-pointer`}
          onClick={() => task.done ? openFigmaModal(task) : openEdit(task)}>
          <span className={`text-[12px] font-semibold leading-tight flex items-center gap-1 ${task.done ? 'line-through text-accent' : 'text-dark'}`}>
            {task.jira_url && (
              <a href={task.jira_url} target="_blank" rel="noopener noreferrer"
                onClick={e => e.stopPropagation()}
                className="shrink-0" style={{ minWidth: 0, minHeight: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" stroke={task.done ? 'rgb(var(--color-accent))' : 'rgb(var(--color-primary))'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" stroke={task.done ? 'rgb(var(--color-accent))' : 'rgb(var(--color-primary))'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </a>
            )}
            {task.figma_url && (
              <a href={task.figma_url} target="_blank" rel="noopener noreferrer"
                onClick={e => e.stopPropagation()}
                className="shrink-0" style={{ minWidth: 0, minHeight: 0 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path d="M5 5.5A3.5 3.5 0 018.5 2H12v7H8.5A3.5 3.5 0 015 5.5z" stroke={task.done ? 'rgb(var(--color-accent))' : '#a259ff'} strokeWidth="1.5"/>
                  <path d="M12 2h3.5a3.5 3.5 0 010 7H12V2z" stroke={task.done ? 'rgb(var(--color-accent))' : '#a259ff'} strokeWidth="1.5"/>
                  <path d="M12 12.5a3.5 3.5 0 117 0 3.5 3.5 0 01-7 0z" stroke={task.done ? 'rgb(var(--color-accent))' : '#a259ff'} strokeWidth="1.5"/>
                  <path d="M5 12.5A3.5 3.5 0 018.5 9H12v7H8.5A3.5 3.5 0 015 12.5z" stroke={task.done ? 'rgb(var(--color-accent))' : '#a259ff'} strokeWidth="1.5"/>
                  <path d="M5 19.5A3.5 3.5 0 018.5 16H12v3.5a3.5 3.5 0 01-7 0z" stroke={task.done ? 'rgb(var(--color-accent))' : '#a259ff'} strokeWidth="1.5"/>
                </svg>
              </a>
            )}
            {task.label}
          </span>
          {hasTags && (
            <div className="flex flex-wrap items-center gap-[3px]">
              {(task.tags ?? []).map((tag, i) => (
                <span key={i} className={`flex items-center gap-[4px] text-[8px] px-[4px] py-[1px] rounded-full ${task.done ? 'bg-muted/20 text-muted/70' : tagColor(tag.type)}`}>
                  {tagIcon(tag.type)}{tag.label}
                </span>
              ))}
            </div>
          )}
        </div>
        {/* Date */}
        {(task.due_date || (task.done && task.completed_at && search)) && (
          <div className="flex justify-center shrink-0">
            {task.done && task.completed_at && search ? (
              <div className="flex items-center gap-[6px]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="4" width="18" height="18" rx="2" stroke="rgb(var(--color-accent))" strokeWidth="2"/>
                  <path d="M16 2v4M8 2v4M3 10h18" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <span className="text-[12px] whitespace-nowrap text-accent">{formatDueDate(task.completed_at)}</span>
              </div>
            ) : overdue && !task.done ? (
              <div className="bg-red-500/15 border border-line rounded-full px-2 py-1 flex items-center gap-[6px]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="4" width="18" height="18" rx="2" stroke="#b91c1c" strokeWidth="2"/>
                  <path d="M16 2v4M8 2v4M3 10h18" stroke="#b91c1c" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <span className="text-[12px] text-[#b91c1c]">{formatDueDate(task.due_date)}</span>
              </div>
            ) : task.due_date ? (
              <div className="flex items-center gap-[6px]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="4" width="18" height="18" rx="2" stroke={task.done ? 'rgb(var(--color-accent))' : 'rgb(var(--color-muted))'} strokeWidth="2"/>
                  <path d="M16 2v4M8 2v4M3 10h18" stroke={task.done ? 'rgb(var(--color-accent))' : 'rgb(var(--color-muted))'} strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <span className={`text-[12px] whitespace-nowrap ${task.done ? 'text-accent' : 'text-dark'}`}>{formatDueDate(task.due_date)}</span>
              </div>
            ) : null}
          </div>
        )}
        {/* Supprimer — désactivé si terminé */}
        <button
          onClick={() => !task.done && setDeleteConfirm(task)}
          className={`w-6 h-6 flex items-center justify-center shrink-0 ${task.done ? 'pointer-events-none opacity-0' : ''}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M18 6L6 18M6 6l12 12" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>
      </li>
    )
  }

  const SortableTask = ({ task }) => <TaskItem task={task} sortable />

  // ── Rendu groupé ────────────────────────────────────────────
  const renderGrouped = (list) => {
    const grouped = list.reduce((acc, task) => {
      const key = task.group_name ?? ''
      if (!acc[key]) acc[key] = []
      acc[key].push(task)
      return acc
    }, {})
    const keys = Object.keys(grouped).sort((a, b) => {
      if (a === '') return 1; if (b === '') return -1; return a.localeCompare(b)
    })
    return keys.map((group, i) => {
      const isDoneGroup = grouped[group].every(t => t.done)
      return (
      <div key={group} className={`flex flex-col gap-2 ${i > 0 ? 'border-t border-line' : ''} ${isDoneGroup && i > 0 ? 'pt-6' : i > 0 ? 'pt-4' : 'mt-4'}`}>
        {group && <p className="text-[12px] font-semibold text-primary uppercase tracking-wider px-1">{group}</p>}
        <ul className="flex flex-col gap-2">
          {grouped[group].map(task => <SortableTask key={task.id} task={task} />)}
        </ul>
      </div>
    )})
  }

  const hasTasks = tasks.length > 0

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-base">

      {/* Blobs */}
      <div className="absolute -left-16 -top-4 w-72 h-72 rounded-full bg-[#c4b5fd] opacity-30 blur-3xl blob pointer-events-none"/>
      <div className="absolute left-32 top-14 w-64 h-64 rounded-full bg-[#a5f3fc] opacity-25 blur-3xl blob pointer-events-none"/>
      <div className="absolute -left-8 top-52 w-60 h-60 rounded-full bg-[#bbf7d0] opacity-20 blur-3xl blob pointer-events-none"/>
      <div className="absolute left-40 top-[461px] w-64 h-64 rounded-full bg-[#fed7aa] opacity-25 blur-3xl blob pointer-events-none"/>

      <AppHeader title="Checklist" />

      {/* Barre recherche + jour */}
      <div className="absolute top-[76px] left-0 right-0 z-10 bg-base/80 backdrop-blur-md border-b border-line">

        {/* Switch Checklist / Worklist */}
        <div className="px-4 pt-3">
          <div className="relative flex bg-soft rounded-full p-[3px] gap-[2px] h-9">
            <Pill className="inset-y-[3px] rounded-full bg-primary shadow-sm" />
            {[['checklist','Checklist'],['worklist','Worklist']].map(([mode, label]) => (
              <button key={mode} data-on={viewMode === mode} onClick={() => setViewMode(mode)}
                style={{ minWidth: 0, minHeight: 0 }}
                className={`relative flex-1 text-[12px] font-semibold rounded-full transition-colors ${viewMode === mode ? 'text-on-primary' : 'text-muted'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Barre recherche + filtres */}
        <div className="px-4 pt-3 flex gap-2">
          <div className="relative flex-1">
            <div className="bg-surface border border-line rounded-full h-[44px] pl-4 flex items-center px-3 gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="shrink-0">
                <circle cx="11" cy="11" r="8" stroke="rgb(var(--color-accent))" strokeWidth="2"/>
                <path d="M21 21l-4.35-4.35" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              <input type="text" value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') setSearch('') }}
                placeholder="Rechercher"
                className="bg-transparent text-[14px] font-semibold text-dark outline-none placeholder:text-accent flex-1"/>
              {search && <button onClick={() => setSearch('')} style={{ minWidth: 0, minHeight: 0 }} className="text-accent leading-none text-lg">&times;</button>}
            </div>
            {/* Autocomplete suggestions */}
            {search.length > 0 && (() => {
              const q = search.toLowerCase()
              const taskSuggestions = [...new Set(tasks.map(t => t.label).filter(l => l.toLowerCase().includes(q) && l.toLowerCase() !== q))]
              if (!taskSuggestions.length) return null
              return (
                <ul className="absolute left-0 right-0 top-[50px] bg-elevated backdrop-blur-md rounded-[10px] shadow-lg z-30 overflow-hidden border border-soft">
                  {taskSuggestions.slice(0, 5).map((label, i) => (
                    <li key={i}>
                      <button className="w-full text-left px-4 py-3 text-[13px] text-dark hover:bg-soft flex items-center gap-2"
                        style={{ minWidth: 0, minHeight: 0 }}
                        onClick={() => setSearch(label)}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0">
                          <circle cx="11" cy="11" r="8" stroke="rgb(var(--color-accent))" strokeWidth="2"/>
                          <path d="M21 21l-4.35-4.35" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round"/>
                        </svg>
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              )
            })()}
          </div>
          {/* Bouton filtre + dropdown */}
          <div className="relative shrink-0" ref={filterRef}>
            <button onClick={() => setShowFilter(f => !f)}
              style={{ minWidth: 0, minHeight: 0, width: 44, height: 44 }}
              className={`rounded-full border border-line flex items-center justify-center ${showFilter || filterTag || filterGroup ? 'bg-primary text-on-primary' : 'bg-surface text-muted'}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M4 6h16M7 12h10M10 18h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </button>
            {/* Dropdown filtres */}
            {showFilter && (
              <div className="absolute right-0 top-[50px] z-30 bg-elevated backdrop-blur-md border border-line rounded-[12px] shadow-lg p-3 flex flex-col gap-3 w-[220px]">

                {/* Filtre groupe */}
                <div className="flex flex-col gap-1">
                  <p className="text-[10px] font-semibold text-muted uppercase tracking-wider">Groupe</p>
                  <div className="relative">
                    <div className={`flex items-center gap-2 bg-soft rounded-[8px] px-3 h-9 ${filterGroup ? 'ring-2 ring-primary/40' : ''}`}>
                      {filterGroup && (
                        <span className="text-[12px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                          {filterGroup}
                          <button onClick={() => { setFilterGroup(null); setFilterGroupInput('') }} style={{ minWidth: 0, minHeight: 0 }} className="text-primary leading-none">&times;</button>
                        </span>
                      )}
                      {!filterGroup && (
                        <input type="text" value={filterGroupInput}
                          onChange={e => setFilterGroupInput(e.target.value)}
                          placeholder="Filtrer par groupe..."
                          className="bg-transparent text-[13px] text-dark outline-none placeholder:text-accent flex-1 w-full"/>
                      )}
                    </div>
                    {!filterGroup && filterGroupInput && (
                      <ul className="absolute left-0 right-0 top-[38px] bg-elevated rounded-[8px] shadow-lg z-10 overflow-hidden border border-soft">
                        {allGroups.filter(g => g.toLowerCase().includes(filterGroupInput.toLowerCase())).map(g => (
                          <li key={g}>
                            <button className="w-full text-left px-3 py-2 text-[13px] text-dark hover:bg-soft"
                              style={{ minWidth: 0, minHeight: 0 }}
                              onClick={() => { setFilterGroup(g); setFilterGroupInput('') }}>
                              {g}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Filtre tag */}
                <div className="flex flex-col gap-1">
                  <p className="text-[10px] font-semibold text-muted uppercase tracking-wider">Tag</p>
                  <div className="relative">
                    <div className={`flex items-center gap-2 bg-soft rounded-[8px] px-3 h-9 ${filterTag ? 'ring-2 ring-primary/40' : ''}`}>
                      {filterTag && (
                        <span className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full shrink-0 ${tagColor(filterTag.type)}`}>
                          {tagIcon(filterTag.type)}{filterTag.label}
                          <button onClick={() => { setFilterTag(null); setFilterTagInput('') }} style={{ minWidth: 0, minHeight: 0 }} className="leading-none">&times;</button>
                        </span>
                      )}
                      {!filterTag && (
                        <input type="text" value={filterTagInput}
                          onChange={e => setFilterTagInput(e.target.value)}
                          placeholder="Filtrer par tag..."
                          className="bg-transparent text-[13px] text-dark outline-none placeholder:text-accent flex-1 w-full"/>
                      )}
                    </div>
                    {!filterTag && filterTagInput && (
                      <ul className="absolute left-0 right-0 top-[38px] bg-elevated rounded-[8px] shadow-lg z-10 overflow-hidden border border-soft">
                        {allTags.filter(t => t.label.toLowerCase().includes(filterTagInput.toLowerCase())).map((tag, i) => (
                          <li key={i}>
                            <button className="w-full text-left px-3 py-2 text-[13px] hover:bg-soft flex items-center gap-2"
                              style={{ minWidth: 0, minHeight: 0 }}
                              onClick={() => { setFilterTag(tag); setFilterTagInput('') }}>
                              <span className={`flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full ${tagColor(tag.type)}`}>
                                {tagIcon(tag.type)}{tag.label}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>

        {/* Navigation jour — worklist uniquement */}
        <div className={`flex items-center justify-between px-4 mt-2 mb-2 h-11 ${viewMode === 'checklist' ? 'hidden' : ''}`}>
          <button onClick={prevDay} disabled={!hasPrev}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center ${!hasPrev ? 'opacity-20' : ''}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M15 18l-6-6 6-6" stroke="rgb(var(--color-primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
          <button className="flex items-center gap-1 text-[14px] font-semibold text-dark"
            onPointerDown={e => { e.preventDefault(); dayDateRef.current?.showPicker() }}>
            {formatDay(currentDay)}
            {!isToday && <span className="text-[11px] font-normal text-muted ml-1">← retour</span>}
          </button>
          <input ref={dayDateRef} type="date" value={currentDay}
            onChange={e => e.target.value && setCurrentDay(e.target.value)}
            className="sr-only"/>
          <button onClick={nextDay} disabled={!hasNext}
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center ${!hasNext ? 'opacity-20' : ''}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M9 18l6-6-6-6" stroke="rgb(var(--color-primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </div>

      {/* Contenu */}
      <main className={`absolute left-4 right-4 flex flex-col ${viewMode === 'checklist' ? 'top-[188px]' : 'top-[248px]'} ${isToday ? 'bottom-[76px]' : 'bottom-4'}`}>
        <div className="flex flex-col gap-3 overflow-y-auto flex-1">

          {/* ── Mode Checklist ── */}
          {viewMode === 'checklist' && (
            <>
              {checklistItems.length === 0 && ckGroups.length === 0 && (
                <div className={`bg-surface border rounded-[12px] h-16 flex flex-col items-center justify-center mt-4 ${isCottagecore ? 'cc-border' : 'border-accent/50'}`}>
                  <p className="text-[22px] tracking-tight font-semibold text-primary leading-tight">Aucun groupe</p>
                  <p className="text-[11px] text-accent">pour le moment</p>
                </div>
              )}
              {(() => {
                return <>
                  {renderCkGrouped(checklistItems)}
                  {ckHiddenPartnerGroups.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-line">
                      <p className="text-[11px] font-semibold text-muted/60 uppercase tracking-wider px-1 mb-2">
                        Groupes masqués ({ckHiddenPartnerGroups.length})
                      </p>
                      <div className="flex flex-col gap-1">
                        {ckHiddenPartnerGroups.map(g => (
                          <div key={g} className="flex items-center justify-between px-2 py-2 rounded-[8px] bg-soft/40 border border-line">
                            <span className="text-[12px] font-semibold text-muted/70">{g}</span>
                            <button onClick={() => {
                              const next = ckHiddenPartnerGroups.filter(x => x !== g)
                              setCkHiddenPartnerGroups(next)
                              localStorage.setItem('ck_hidden_partner_groups', JSON.stringify(next))
                            }} className="text-[11px] font-medium text-primary">
                              Réafficher
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              })()}
              <div className="pb-2"/>
            </>
          )}

          {/* ── Mode Worklist ── */}
          {viewMode === 'worklist' && (
            <>
              {!hasTasks && (
                <div className={`bg-surface border rounded-[12px] h-16 flex flex-col items-center justify-center mt-4 ${isCottagecore ? "cc-border" : "border-accent/50"}`}>
                  <p className="text-[22px] tracking-tight font-semibold text-primary leading-tight">Aucune tâche</p>
                  <p className="text-[11px] text-accent">pour le moment</p>
                </div>
              )}

              {hasTasks && (
                <>
                  {/* Stats */}
                  <div className="flex gap-2 pt-4 shrink-0">
                    <div className={`flex-1 bg-surface border rounded-[16px] flex items-center justify-center gap-2 py-2.5 ${isCottagecore ? "cc-border" : "border-line"}`}>
                      <span className="font-semibold text-dark text-[22px] tracking-tight leading-none">{visibleTasks.length}</span>
                      <span className="text-accent text-[11px]">Total</span>
                    </div>
                    <div className="flex-1 bg-surface border border-line rounded-[16px] flex items-center justify-center gap-2 py-2.5">
                      <span className="font-semibold text-[#22c55e] text-[22px] tracking-tight leading-none">{visibleTasks.filter(t => t.done).length}</span>
                      <span className="text-[#22c55e] text-[11px]">Faites</span>
                    </div>
                    <div className="flex-1 bg-surface border border-line rounded-[16px] flex items-center justify-center gap-2 py-2.5">
                      <span className="font-semibold text-[#ef4444] text-[22px] tracking-tight leading-none">{overdueTasks.length}</span>
                      <span className="text-[#ef4444] text-[11px]">En retard</span>
                    </div>
                  </div>

                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                      <div className="flex flex-col gap-4 pb-2">

                        {/* En retard */}
                        {filteredOverdue.length > 0 && (
                          <div className="flex flex-col gap-2 mt-4">
                            <p className="text-[12px] font-semibold text-red-500 uppercase tracking-wider px-1 flex items-center gap-1">
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2"/>
                                <path d="M12 7v5l3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                              </svg>
                              En retard
                            </p>
                            <ul className="flex flex-col gap-2">
                              {filteredOverdue.map(task => <TaskItem key={task.id} task={task} overdue />)}
                            </ul>
                            {regularTasks.length > 0 && <div className="h-px bg-[rgba(115,102,148,0.15)] mt-2"/>}
                          </div>
                        )}

                        {/* Tâches normales groupées */}
                        {regularTasks.length > 0 && renderGrouped(regularTasks)}

                        {/* Rien après filtre */}
                        {filteredOverdue.length === 0 && regularTasks.length === 0 && (
                          <div className={`bg-surface border rounded-[12px] h-16 flex items-center justify-center ${isCottagecore ? "cc-border" : "border-accent/50"}`}>
                            <p className="text-[14px] text-accent">Aucun résultat</p>
                          </div>
                        )}
                      </div>
                    </SortableContext>
                  </DndContext>
                </>
              )}
            </>
          )}
        </div>
      </main>

      {/* Bouton Nouvelle tâche (fixe en bas) */}
      {isToday && (
        <div className="fixed bottom-4 left-4 right-4 z-10 pc-action" style={{ height: 48 }}>
          <button onClick={viewMode === 'checklist' ? () => setShowCkModal(true) : openModal}
            className={`w-full h-full bg-primary rounded-full text-on-primary text-[14px] font-semibold${isCottagecore ? ' cc-border border-2' : ''}`}>
            Ajouter une tâche
          </button>
          {isCottagecore && <>
            <LeafBig   width={22} rotate={20}  style={{ position:'absolute', left:-7,    top:-9,    zIndex:11, pointerEvents:'none' }} />
            <LeafSmall width={12} rotate={-50} style={{ position:'absolute', left:16,    top:-7,    zIndex:11, pointerEvents:'none' }} />
            <Flower    width={16} rotate={-30} style={{ position:'absolute', left:'38%', top:-10,   zIndex:11, pointerEvents:'none' }} />
            <Mushroom  width={24} rotate={-10} style={{ position:'absolute', right:-6,   top:-12,   zIndex:11, pointerEvents:'none' }} />
            <LeafSmall width={13} rotate={60}  style={{ position:'absolute', left:'52%', bottom:-7, zIndex:11, pointerEvents:'none' }} />
            <Flower    width={14} rotate={35}  style={{ position:'absolute', right:18,   bottom:-6, zIndex:11, pointerEvents:'none' }} />
          </>}
        </div>
      )}

      {/* Modal confirmation suppression */}
      {deleteConfirm && (
        <BottomSheet onClose={() => setDeleteConfirm(null)}>
          <p className="text-[17px] tracking-tight font-semibold text-dark">Supprimer la tâche ?</p>
          <p className="text-[13px] text-muted -mt-2">« {deleteConfirm.label} »</p>
          <div className="flex gap-3">
            <button onClick={() => setDeleteConfirm(null)}
              className="flex-1 h-12 rounded-[12px] border border-muted/30 text-[14px] font-semibold text-muted">
              Annuler
            </button>
            <button onClick={async () => { await deleteTask(deleteConfirm.id); setDeleteConfirm(null) }}
              className="flex-1 h-12 rounded-full bg-red-500 text-[14px] font-semibold text-white">
              Supprimer
            </button>
          </div>
        </BottomSheet>
      )}

      {/* Modal Figma */}
      {figmaModal && (
        <BottomSheet onClose={() => setFigmaModal(null)}>
          <div className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M5 5.5A3.5 3.5 0 018.5 2H12v7H8.5A3.5 3.5 0 015 5.5z" stroke="#a259ff" strokeWidth="1.5"/>
              <path d="M12 2h3.5a3.5 3.5 0 010 7H12V2z" stroke="#a259ff" strokeWidth="1.5"/>
              <path d="M12 12.5a3.5 3.5 0 117 0 3.5 3.5 0 01-7 0z" stroke="#a259ff" strokeWidth="1.5"/>
              <path d="M5 12.5A3.5 3.5 0 018.5 9H12v7H8.5A3.5 3.5 0 015 12.5z" stroke="#a259ff" strokeWidth="1.5"/>
              <path d="M5 19.5A3.5 3.5 0 018.5 16H12v3.5a3.5 3.5 0 01-7 0z" stroke="#a259ff" strokeWidth="1.5"/>
            </svg>
            <p className="text-[17px] tracking-tight font-semibold text-dark">Lien Figma</p>
          </div>
          <p className="text-[13px] text-muted -mt-2">{figmaModal.label}</p>
          <div className="relative bg-soft rounded-[12px] h-12 flex items-center px-4 gap-2">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0">
              <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <input autoFocus type="url" value={figmaUrl}
              onChange={e => setFigmaUrl(e.target.value)}
              placeholder="https://figma.com/..."
              className="flex-1 bg-transparent text-[14px] text-dark outline-none placeholder:text-accent"/>
            {figmaUrl && <button onClick={() => setFigmaUrl('')} style={{ minWidth: 0, minHeight: 0 }} className="text-accent text-lg leading-none">&times;</button>}
          </div>
          <SubmitButton onClick={saveFigmaUrl} disabled={saving}>
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </SubmitButton>
        </BottomSheet>
      )}

      {/* Modal suppression groupe checklist */}
      {ckResetGroup !== null && (
        <BottomSheet onClose={() => setCkResetGroup(null)}>
          <p className="text-[17px] tracking-tight font-semibold text-dark">Réinitialiser le groupe ?</p>
          <p className="text-[13px] text-muted -mt-2">Toutes les tâches de « {ckResetGroup} » seront décochées.</p>
          <div className="flex gap-3">
            <button onClick={() => setCkResetGroup(null)}
              className="flex-1 h-12 rounded-[12px] border border-muted/30 text-[14px] font-semibold text-muted">
              Annuler
            </button>
            <button onClick={async () => {
                const ids = checklistItems.filter(t => t.group_name === ckResetGroup && t.user_id === user?.id).map(t => t.id)
                setChecklistItems(prev => prev.filter(t => !ids.includes(t.id)))
                await supabase.from('checklist_items').delete().in('id', ids)
                setCkResetGroup(null)
              }}
              className="flex-1 h-12 rounded-full bg-primary text-[14px] font-semibold text-on-primary">
              Réinitialiser
            </button>
          </div>
        </BottomSheet>
      )}

      {/* Modal masquer groupe partenaire */}
      {ckHidePartnerGroup !== null && (
        <BottomSheet onClose={() => setCkHidePartnerGroup(null)}>
          <p className="text-[17px] tracking-tight font-semibold text-dark">Ne plus voir ce groupe ?</p>
          <p className="text-[13px] text-muted -mt-2">Le groupe « {ckHidePartnerGroup} » ne t'apparaîtra plus. Il reste intact pour {partnerName ?? 'ton partenaire'}.</p>
          <div className="flex gap-3">
            <button onClick={() => setCkHidePartnerGroup(null)}
              className="flex-1 h-12 rounded-[12px] border border-muted/30 text-[14px] font-semibold text-muted">
              Annuler
            </button>
            <button onClick={() => hidePartnerGroup(ckHidePartnerGroup)}
              className="flex-1 h-12 rounded-full bg-primary text-[14px] font-semibold text-on-primary">
              Masquer
            </button>
          </div>
        </BottomSheet>
      )}

      {/* Toast checklist */}
      <div className={`fixed top-4 right-4 z-[100] transition-all duration-200 ${ckToast ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none'}`}>
        <div className="bg-primary backdrop-blur-sm text-on-primary text-[12px] font-medium px-3 py-2 rounded-[10px] shadow-lg">
          {ckToast}
        </div>
      </div>

      {ckDeleteGroup !== null && (
        <BottomSheet onClose={() => setCkDeleteGroup(null)}>
          <p className="text-[17px] tracking-tight font-semibold text-dark">Supprimer le groupe ?</p>
          <p className="text-[13px] text-muted -mt-2">Toutes les tâches de « {ckDeleteGroup} » seront supprimées.</p>
          <div className="flex gap-3">
            <button onClick={() => setCkDeleteGroup(null)}
              className="flex-1 h-12 rounded-[12px] border border-muted/30 text-[14px] font-semibold text-muted">
              Annuler
            </button>
            <button onClick={async () => {
                const ids = checklistItems.filter(t => t.group_name === ckDeleteGroup).map(t => t.id)
                setChecklistItems(prev => prev.filter(t => t.group_name !== ckDeleteGroup))
                saveCkGroups(ckGroups.filter(g => g !== ckDeleteGroup))
                const { [ckDeleteGroup]: _, ...restShares } = ckGroupShares
                setCkGroupShares(restShares); localStorage.setItem('ck_group_shares', JSON.stringify(restShares))
                await supabase.from('checklist_items').delete().in('id', ids)
                setCkDeleteGroup(null)
              }}
              className="flex-1 h-12 rounded-full bg-red-500 text-[14px] font-semibold text-white">
              Supprimer
            </button>
          </div>
        </BottomSheet>
      )}

      {/* Modal Checklist */}
      {showCkModal && (
        <BottomSheet onClose={() => { setShowCkModal(false); setCkForm({ group: '', sharedWith: [] }); setCkShareSearch(''); setCkShareResults([]) }}>
          <p className="text-[17px] tracking-tight font-semibold text-dark">Nouveau groupe</p>
          <TextField label="Nom du groupe" required autoFocus value={ckForm.group}
            onChange={e => setCkForm(f => ({ ...f, group: e.target.value }))}
            placeholder="Ex : Courses, Ménage..." />
          <div className="flex flex-col gap-2">
            <label className="text-[12px] font-medium text-muted">Partager avec</label>
            {ckForm.sharedWith.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {ckForm.sharedWith.map(u => (
                  <span key={u.id} className="flex items-center gap-1 px-2 py-1 rounded-full bg-soft text-[12px] font-medium text-primary">
                    {u.name}
                    <button style={{ minWidth:0, minHeight:0 }} onClick={() => setCkForm(f => ({ ...f, sharedWith: f.sharedWith.filter(x => x.id !== u.id) }))}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="relative">
              <input type="text" value={ckShareSearch}
                onChange={e => setCkShareSearch(e.target.value)}
                placeholder="Rechercher une personne..."
                className="bg-soft rounded-[12px] h-12 px-4 text-[14px] text-dark outline-none placeholder:text-accent w-full"/>
              {ckShareSearching && <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[11px] text-muted">...</span>}
              {ckShareResults.length > 0 && (
                <ul className="absolute left-0 right-0 top-[52px] bg-elevated rounded-[10px] shadow-lg z-10 overflow-hidden border border-soft">
                  {ckShareResults.filter(r => !ckForm.sharedWith.find(u => u.id === r.id)).map(r => {
                    const name = r.display_name || `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim()
                    return (
                      <li key={r.id}>
                        <button className="w-full text-left px-4 py-3 text-[13px] text-dark hover:bg-soft" style={{ minWidth:0, minHeight:0 }}
                          onClick={() => { setCkForm(f => ({ ...f, sharedWith: [...f.sharedWith, { id: r.id, name }] })); setCkShareSearch(''); setCkShareResults([]) }}>
                          {name}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
          <SubmitButton onClick={() => {
            const name = ckForm.group.trim()
            if (!name) return
            addCkGroup(name)
            saveGroupShare(name, ckForm.sharedWith)
            setShowCkModal(false)
            setCkForm({ group: '', sharedWith: [] }); setCkShareSearch(''); setCkShareResults([])
          }} disabled={!ckForm.group.trim()}>
            Créer
          </SubmitButton>
        </BottomSheet>
      )}

      {/* Modal gérer le partage d'un groupe */}
      {ckManageShareGroup !== null && (
        <BottomSheet onClose={() => { setCkManageShareGroup(null); setCkShareSearch(''); setCkShareResults([]) }}>
          <p className="text-[17px] tracking-tight font-semibold text-dark">Partager « {ckManageShareGroup} »</p>
          {ckManageSelected.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {ckManageSelected.map(u => (
                <span key={u.id} className="flex items-center gap-1 px-2 py-1 rounded-full bg-soft text-[12px] font-medium text-primary">
                  {u.name}
                  <button style={{ minWidth:0, minHeight:0 }} onClick={() => setCkManageSelected(prev => prev.filter(x => x.id !== u.id))}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="relative">
            <input type="text" value={ckShareSearch}
              onChange={e => setCkShareSearch(e.target.value)}
              placeholder="Rechercher une personne..."
              className="bg-soft rounded-[12px] h-12 px-4 text-[14px] text-dark outline-none placeholder:text-accent w-full"/>
            {ckShareSearching && <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[11px] text-muted">...</span>}
            {ckShareResults.length > 0 && (
              <ul className="absolute left-0 right-0 top-[52px] bg-elevated rounded-[10px] shadow-lg z-10 overflow-hidden border border-soft">
                {ckShareResults.filter(r => !ckManageSelected.find(u => u.id === r.id)).map(r => {
                  const name = r.display_name || `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim()
                  return (
                    <li key={r.id}>
                      <button className="w-full text-left px-4 py-3 text-[13px] text-dark hover:bg-soft" style={{ minWidth:0, minHeight:0 }}
                        onClick={() => { setCkManageSelected(prev => [...prev, { id: r.id, name }]); setCkShareSearch(''); setCkShareResults([]) }}>
                        {name}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          {ckManageSelected.length > 0 && (
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-soft">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-dark">Coches séparées</p>
                <p className="text-[11px] text-muted mt-0.5">Chacun a ses propres coches</p>
              </div>
              <div onClick={() => toggleSeparateChecks(ckManageShareGroup)}
                className={`relative w-11 h-6 rounded-full cursor-pointer transition-colors shrink-0 ${ckSeparateChecks[ckManageShareGroup] ? 'bg-aurora' : 'bg-accent/40'}`}>
                <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${ckSeparateChecks[ckManageShareGroup] ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </div>
            </div>
          )}
          <SubmitButton onClick={async () => {
            await applyGroupShare(ckManageShareGroup, ckManageSelected)
            setCkManageShareGroup(null); setCkShareSearch(''); setCkShareResults([])
          }}>
            Enregistrer
          </SubmitButton>
        </BottomSheet>
      )}

      {/* Modal */}
      {showModal && (
        <BottomSheet onClose={() => setShowModal(false)}>
          <p className="text-[17px] tracking-tight font-semibold text-dark">{editingId ? 'Modifier la tâche' : 'Nouvelle tâche'}</p>

          <TextField label="Nom" required autoFocus value={form.label} error={error}
            onChange={e => { setForm(f => ({ ...f, label: e.target.value })); setError('') }}
            placeholder="Nom de la tâche..." />

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-muted">Lien Jira</label>
            <div className="relative bg-soft rounded-[12px] h-12 flex items-center px-4 gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="shrink-0">
                <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <input type="url" value={form.jiraUrl}
                onChange={e => setForm(f => ({ ...f, jiraUrl: e.target.value }))}
                placeholder="https://..."
                className="flex-1 bg-transparent text-[14px] text-dark outline-none placeholder:text-accent"/>
            </div>
          </div>

          <div className="flex flex-col gap-1" ref={groupRef}>
            <label className="text-[12px] font-medium text-muted">Groupe</label>
            <div className="relative">
              <input type="text" value={groupInput}
                onChange={e => { setGroupInput(e.target.value); setForm(f => ({ ...f, group: e.target.value })); setGroupOpen(true) }}
                onFocus={() => setGroupOpen(true)}
                placeholder="Sélectionne ou crée un groupe..."
                className="bg-soft rounded-[12px] h-12 px-4 text-[14px] text-dark outline-none placeholder:text-accent w-full"/>
              {groupOpen && (groupSuggestions.length > 0 || (groupInput.trim() && !allGroups.includes(groupInput.trim()))) && (
                <ul className="absolute left-0 right-0 top-[52px] bg-elevated rounded-[10px] shadow-lg z-10 overflow-hidden border border-soft">
                  {groupSuggestions.map(g => (
                    <li key={g}>
                      <button className="w-full text-left px-4 py-3 text-[13px] text-dark hover:bg-soft"
                        onClick={() => { setForm(f => ({ ...f, group: g })); setGroupInput(g); setGroupOpen(false) }}>{g}</button>
                    </li>
                  ))}
                  {groupInput.trim() && !allGroups.includes(groupInput.trim()) && (
                    <li>
                      <button className="w-full text-left px-4 py-3 text-[13px] text-primary font-medium hover:bg-soft"
                        onClick={() => { setForm(f => ({ ...f, group: groupInput.trim() })); setGroupOpen(false) }}>
                        + Créer "{groupInput.trim()}"
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>

          <DateField label="Date d'échéance" value={form.dueDate}
            onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} />

          <div className="flex flex-col gap-2">
            <label className="text-[12px] font-medium text-muted">Tags</label>
            <div className="relative bg-soft rounded-[12px] min-h-12 px-3 py-2 flex flex-wrap gap-2 items-center">
              {form.tags.map((tag, i) => (
                <span key={i} className={`flex items-center gap-1 text-[12px] font-medium px-2 py-1 rounded-full shrink-0 ${tagColor(tag.type)}`}>
                  {tagIcon(tag.type)}{tag.label}
                  <button onPointerDown={e => { e.preventDefault(); removeTag(i) }} className="leading-none min-w-0 min-h-0 w-4 h-4">&times;</button>
                </span>
              ))}
              <input type="text" value={tagInput} onChange={e => setTagInput(e.target.value)}
                onKeyDown={e => {
                  if ((e.key === 'Enter' || e.key === ',') && tagInput.trim()) { e.preventDefault(); addTag(tagInput) }
                  if (e.key === 'Backspace' && !tagInput && form.tags.length > 0) removeTag(form.tags.length - 1)
                }}
                placeholder={form.tags.length === 0 ? 'Ajouter un tag...' : ''}
                className="bg-transparent text-[14px] text-dark outline-none placeholder:text-accent min-w-[80px] flex-1"/>
              <div className="flex gap-1 shrink-0">
                {TAG_TYPES.map(t => (
                  <button key={t.value} onPointerDown={e => { e.preventDefault(); setTagType(t.value) }}
                    className={`w-7 h-7 rounded-[6px] flex items-center justify-center transition-colors ${tagType === t.value ? t.color : 'bg-soft/60 text-muted'}`}
                    title={t.value}>{t.icon}</button>
                ))}
              </div>
              {tagSuggestions.length > 0 && (
                <ul className="absolute left-0 right-0 top-full mt-1 bg-elevated rounded-[10px] shadow-lg z-10 overflow-hidden border border-soft">
                  {tagSuggestions.map((s, i) => (
                    <li key={i}>
                      <button className="w-full text-left px-4 py-3 text-[13px] hover:bg-soft flex items-center gap-2"
                        onClick={() => addTag(s.label, s.type)}>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full ${tagColor(s.type)}`}>{s.type}</span>
                        {s.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-[11px] text-accent">Entrée ou virgule pour valider, Retour arrière pour supprimer</p>
          </div>

          <SubmitButton onClick={addTask} disabled={saving || !form.label.trim()}>
            {saving ? 'Enregistrement...' : editingId ? 'Modifier' : 'Ajouter'}
          </SubmitButton>
        </BottomSheet>
      )}

    </div>
  )
}
