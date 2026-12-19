import { supabase } from './supabase'

// Onglet Photos : passerelle PHP vers le Nextcloud de l'utilisateur (server/api/nextcloud.php).
// Les identifiants Nextcloud restent sur le serveur ; l'app n'envoie que le jeton de session Supabase.
const API = import.meta.env.VITE_NEXTCLOUD_API || '/api/nextcloud.php'

export class NcError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status }
}

async function call(action, { method = 'GET', query = {}, body, type } = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new NcError('auth', 401)
  const qs = new URLSearchParams({ a: action, ...query }).toString()
  let res
  try {
    res = await fetch(`${API}?${qs}`, {
      method,
      headers: { Authorization: `Bearer ${session.access_token}`, ...(type ? { 'Content-Type': type } : {}) },
      body,
    })
  } catch { throw new NcError('network', 0) }
  const json = (res.headers.get('content-type') ?? '').includes('json') ? await res.json().catch(() => null) : null
  if (!json) throw new NcError('server', res.status) // pas de PHP (dev local) ou erreur serveur
  if (!res.ok) throw new NcError(json.error ?? 'server', res.status)
  return json
}

// Les liens renvoyés sont relatifs à l'API : on les rend absolus
const abs = (u) => (u ? new URL(u, new URL(API, location.href)).href : null)

export const ncStatus = () => call('status')
export const ncSetup = (url, user, password) => call('setup', { method: 'POST', body: JSON.stringify({ url, user, password }), type: 'application/json' })
export const ncReset = () => call('reset', { method: 'POST' })

export async function ncList(path) {
  const d = await call('list', { query: path ? { path } : {} })
  return {
    path: d.path,
    root: d.root,
    items: d.items.map(it => ({ ...it, thumb: abs(it.thumb), full: abs(it.full), file: abs(it.file) })),
  }
}

export const ncUpload = (path, file) =>
  call('upload', { method: 'POST', query: { path, name: file.name || 'photo.jpg' }, body: file, type: file.type || 'application/octet-stream' })

export const ncDelete = (path) => call('delete', { method: 'POST', body: JSON.stringify({ path }), type: 'application/json' })
export const ncQuota = () => call('quota')
export const ncShare = (path, withIds) => call('share', { method: 'POST', body: JSON.stringify({ path, with: withIds }), type: 'application/json' })
export async function ncShared() {
  const d = await call('shared')
  return d.items.map(it => ({ ...it, thumb: abs(it.thumb), full: abs(it.full), file: abs(it.file) }))
}
