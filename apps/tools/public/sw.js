// Service worker de HadeTools (PWA).
// - Navigations : réseau d'abord, repli sur la page en cache hors ligne.
// - Fichiers de build (/assets/, hashés) et icônes : cache d'abord.
// - Rien d'autre n'est mis en cache (Supabase, API externes passent direct).
// - Gère aussi les notifications push et le clic dessus.

const CACHE = 'hadetools-v3'
const SCOPE = new URL(self.registration.scope).pathname // '/tools/' en prod, '/' en dev
const SHELL = SCOPE + 'index.html'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll([SHELL])).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((cache) => cache.put(SHELL, copy))
          }
          return res
        })
        .catch(() => caches.match(SHELL))
    )
    return
  }

  if (url.pathname.startsWith(SCOPE + 'assets/') || url.pathname.startsWith(SCOPE + 'icons/')) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return res
      }))
    )
  }
})

// Notifications push : payload JSON { title, body, url, tag }
self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { body: event.data?.text() } }
  event.waitUntil(
    self.registration.showNotification(data.title || 'HadeTools', {
      body: data.body || '',
      icon: SCOPE + 'icons/icon-192-v2.png',
      badge: SCOPE + 'icons/icon-192-v2.png',
      tag: data.tag,
      data: { url: data.url || SCOPE },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || SCOPE, self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.location.origin + SCOPE))
      if (open) { open.navigate(target).catch(() => {}); return open.focus() }
      return self.clients.openWindow(target)
    })
  )
})
