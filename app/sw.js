// Keeps the app's own files so it opens quickly, without internet too. Notes are never stored here.
const CACHE = 'dingo-63';
const js = 'app bin config desk deskcolours desklink desktop device dictate drive editor files habits inside install keep lock mapeditor mascot mind nav ocr pages pdf photoeditor recorder remind scan settings shared starter store sync thoughts tools ui vault viewer welcome words zip';
/** Without these it can't open. */
const SHELL = ['./', 'style.css', 'manifest.webmanifest', 'favicon.ico', 'icon.svg', 'assets/icons.svg', 'assets/img/star.svg', 'assets/img/google.svg', 'assets/fonts/outfit.ttf', ...js.split(' ').map(n => `js/${n}.js`)];
/** Nice to have from the start. */
const MORE = [...'bricolage dm_serif dm_serif_italic doto fraunces jakarta jakarta_italic'.split(' ').map(n => `assets/fonts/${n}.ttf`), ...'sky_thoughts.png sky_today.png wallpaper_liquid_dark.jpg wallpaper_liquid_light.jpg app-48.png app-128.png app-192.png app-256.png app-512.png'.split(' ').map(n => 'assets/img/' + n),
  'assets/welcome.pdf', 'assets/welcome.wav', 'licences.html', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'vendor/pdf-lib.esm.min.js', 'vendor/jsQR.js', 'vendor/qrcode.mjs'];
const fresh = u => new Request(u, { cache: 'reload' });

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL.map(fresh));
  await Promise.allSettled(MORE.map(u => c.add(fresh(u))));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('dingo-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const id = e.notification.data?.id, page = e.notification.data?.page, [open] = await self.clients.matchAll({ type: 'window' });
    if (!open) return self.clients.openWindow(page ? './?page=' + encodeURIComponent(page) : './?note=' + encodeURIComponent(id));
    open.postMessage(page ? { page } : { open: id }); return open.focus();
  })());
});
// the newest from the web; what's kept here when there's no connection, or one too slow to wait for
let slowUntil = 0;
/** Something shared from another app: kept aside until the page that opens next takes it in. */
async function takeIn(req) {
  const form = await req.formData(), c = await caches.open('shared-dingo'), id = Date.now(), files = form.getAll('files').filter(f => f.size);
  await Promise.all(files.map((f, i) => c.put(`shared/${id}-${i}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream' } }))));
  await c.put(`shared/${id}`, new Response(JSON.stringify({ title: form.get('title') || '', text: form.get('text') || '', url: form.get('url') || '', files: files.map((f, i) => ({ name: f.name, at: `${id}-${i}` })) })));
  return Response.redirect('./', 303);
}
self.addEventListener('fetch', e => {
  if (e.request.method === 'POST' && new URL(e.request.url).pathname === new URL('share', self.registration.scope).pathname) return e.respondWith(takeIn(e.request).catch(() => Response.redirect('./', 303)));
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const held = await caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
    const web = fetch(e.request).then(async res => { if (res.ok) { const c = await caches.open(CACHE); await c.put(e.request, res.clone()); } return res; });
    if (!held) return web.catch(() => Response.error());
    web.catch(() => {});
    if (Date.now() < slowUntil) return held;
    let timer;
    const late = new Promise(r => { timer = setTimeout(() => { slowUntil = Date.now() + 15_000; r(held); }, 4000); });
    return Promise.race([web.then(r => (r.ok ? r : held)).catch(() => held), late]).finally(() => clearTimeout(timer));
  })());
});
