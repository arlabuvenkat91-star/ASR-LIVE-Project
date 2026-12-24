self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification
  const data = notification.data || {}
  const action = event.action || ''
  notification.close()

  const allowedStatuses = new Set(['open', 'closed', 'temporary', 'emergency'])
  const chosenStatus = allowedStatuses.has(action) ? action : ''
  const params = new URLSearchParams()
  if (data.shopId) params.set('quick', data.shopId)
  if (chosenStatus) params.set('status', chosenStatus)
  const targetUrl = '/owner' + (params.toString() ? '?' + params.toString() : '')

  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of allClients) {
      if ('focus' in client) {
        try {
          await client.focus()
          if (chosenStatus && data.shopId) {
            client.postMessage({
              type: 'ASR_QUICK_STATUS',
              shopId: data.shopId,
              status: chosenStatus,
            })
            return
          }
          if ('navigate' in client) {
            await client.navigate(targetUrl)
            return
          }
        } catch {
          // Fall through to opening a new window
        }
      }
    }
    if (self.clients.openWindow) {
      await self.clients.openWindow(targetUrl)
    }
  })())
})
