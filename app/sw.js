// Keeps the app's own files so it opens quickly, without internet too. Notes are never stored here.
const CACHE = 'dingo-9';
const js = 'app bin config desk device drive editor files install lock mapeditor mascot mind nav pages pdf photoeditor recorder scan settings starter store sync thoughts tools ui viewer welcome words zip';
/** Without these it can't open. */
const SHELL = ['./', 'style.css', 'manifest.webmanifest', 'icon.svg', 'assets/icons.svg', 'assets/img/mark.svg', 'assets/img/google.svg', 'assets/fonts/outfit.ttf', ...js.split(' ').map(n => `js/${n}.js`)];
/** Nice to have from the start. */
const MORE = [...'bricolage dm_serif dm_serif_italic doto fraunces jakarta jakarta_italic'.split(' ').map(n => `assets/fonts/${n}.ttf`), ...'sky_thoughts.png sky_today.png wallpaper_liquid_dark.jpg wallpaper_liquid_light.jpg icon-192.png'.split(' ').map(n => 'assets/img/' + n),
  'assets/welcome.pdf', 'licences.html', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'vendor/pdf-lib.esm.min.js', 'vendor/jsQR.js', 'vendor/qrcode.mjs'];
const fresh = u => new Request(u, { cache: 'reload' });

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL.map(fresh));
  await Promise.allSettled(MORE.map(u => c.add(fresh(u))));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('dingo-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// the newest from the web; what's kept here when there's no connection, or one too slow to wait for
let slowUntil = 0;
self.addEventListener('fetch', e => {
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
