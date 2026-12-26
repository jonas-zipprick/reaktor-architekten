// Räumt den früheren Service Worker ab, der das Spiel aus seinem Cache statt aus dem Netz öffnete.
// Die Datei muss unter /sw.js bleiben: Nur hier fragen Geräte nach, auf denen der alte noch läuft.
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const offene = await self.clients.matchAll({ type: 'window' })
      for (const name of await caches.keys()) await caches.delete(name)
      await self.registration.unregister()
      // Nicht abwarten: Das Neuladen kann erst nach diesem Ereignis fertig werden.
      for (const seite of offene) seite.navigate(seite.url).catch(() => {})
    })(),
  )
})
