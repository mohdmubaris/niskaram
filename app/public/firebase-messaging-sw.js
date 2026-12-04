/* SalahMate web push: shows family notifications (reminders, answers, unlock requests)
   on the website and the installed web app (including the iPhone home-screen app). */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let msg = {}
  try { msg = event.data ? event.data.json() : {} } catch { msg = {} }
  const n = msg.notification || {}
  const d = msg.data || {}
  const title = n.title || d.title || 'SalahMate'
  const scope = self.registration.scope
  event.waitUntil(self.registration.showNotification(title, {
    body: n.body || d.body || '',
    icon: n.icon || scope + 'icon-512.png',
    badge: scope + 'icon-512.png',
    tag: n.tag || (d.kind ? `${d.kind}-${d.id}` : undefined),
    data: { link: (msg.fcmOptions && msg.fcmOptions.link) || scope, kind: d.kind },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const scope = self.registration.scope
  const target = scope + (event.notification.data && event.notification.data.kind ? '#/family' : '')
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of all) {
      if (c.url.startsWith(scope)) { await c.focus(); if ('navigate' in c) c.navigate(target).catch(() => {}); return }
    }
    await self.clients.openWindow(target)
  })())
})
