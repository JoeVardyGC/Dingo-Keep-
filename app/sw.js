// Keeps the app's own files so it opens quickly and can be installed. Notes are never stored here.
const CACHE = 'dingo-3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('dingo-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) { const c = await caches.open(CACHE); await c.put(e.request, res.clone()); }
      return res;
    } catch { return (await caches.match(e.request)) || Response.error(); }
  })());
});
